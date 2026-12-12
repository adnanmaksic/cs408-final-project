// Error pages, course badge colors, and accessibility checks on every page
const request = require("supertest");
const app = require("../app");
const courses = require("../lib/courses");
const { getDb } = require("../lib/db");
const { readableText, contrastRatio, courseStyle } = require("../lib/colors");

const PASSWORD = "correct-horse-battery";

let agent;
let courseId;
let assignmentId;

beforeAll(async () => {
    agent = request.agent(app);
    await agent.post("/register").type("form").send({
        display_name: "Pat", email: "pat@example.com", password: PASSWORD, confirm_password: PASSWORD,
    });
    await agent.get("/dashboard"); // use up the welcome message
    const res = await agent.post("/courses").type("form").send({
        code: "ART 105", name: "Drawing", instructor: "", term: "Fall 2026", color: "#ffc107", target_grade: "90",
        category_id: ["", ""], category_name: ["Sketches", "Portfolio"], category_weight: ["40", "60"],
    });
    courseId = Number(res.headers.location.split("/").pop());
    await agent.get(res.headers.location);
    const categoryId = getDb().prepare("SELECT id FROM categories WHERE course_id = ? ORDER BY id").pluck().get(courseId);
    await agent.post("/assignments").type("form").send({
        title: "Still life", description: "", course_id: String(courseId), category_id: String(categoryId),
        due_date: "2030-01-10T23:59", points_possible: "20", points_earned: "", status: "not_started",
    });
    assignmentId = getDb().prepare("SELECT id FROM assignments ORDER BY id DESC LIMIT 1").pluck().get();
    await agent.get(`/courses/${courseId}`); // use up the flash message
});

describe("error pages", () => {
    test("an unknown page is a friendly 404", async () => {
        const res = await request(app).get("/no/such/page");
        expect(res.status).toBe(404);
        expect(res.text).toContain('<h1 class="h3">Page not found</h1>');
        expect(res.text).toContain("Back to home");
    });

    test("logged-in visitors get links back into the app", async () => {
        const res = await agent.get("/no/such/page");
        expect(res.status).toBe(404);
        expect(res.text).toContain("Go to your dashboard");
        expect(res.text).toContain("Search assignments");
    });

    test("another user's record is a 404, not a hint that it exists", async () => {
        const other = request.agent(app);
        await other.post("/register").type("form").send({
            display_name: "Sam", email: "sam@example.com", password: PASSWORD, confirm_password: PASSWORD,
        });
        const res = await other.get(`/courses/${courseId}`);
        expect(res.status).toBe(404);
        expect(res.text).not.toContain("Drawing");
    });

    test("a server error is a 500 page that hides the details", async () => {
        const spy = jest.spyOn(courses, "listCourses").mockImplementation(() => {
            throw new Error("database exploded: secret details");
        });
        const quiet = jest.spyOn(console, "error").mockImplementation(() => {});
        try {
            const res = await agent.get("/courses");
            expect(res.status).toBe(500);
            expect(res.text).toContain("Something went wrong");
            expect(res.text).toContain("Try again");
            expect(res.text).not.toContain("secret details");
            expect(res.text).not.toMatch(/at .*\.js:\d+/); // no stack trace
            expect(quiet).toHaveBeenCalled(); // the details go to the server log
        } finally {
            spy.mockRestore();
            quiet.mockRestore();
        }
    });

    test("a request Express rejects keeps its 4xx status", async () => {
        // Forms over 100 KB get a 413 from express.urlencoded
        const res = await request(app).post("/login").type("form").send(`email=${"x".repeat(200 * 1024)}`);
        expect(res.status).toBe(413);
        expect(res.text).toContain("Bad request");
        expect(res.text).not.toContain("Something went wrong");
    });
});

describe("course badge colors", () => {
    test("light colors get dark text and dark colors get white text", () => {
        expect(readableText("#ffc107")).toBe("#212529"); // yellow
        expect(readableText("#ffffff")).toBe("#212529");
        expect(readableText("#0d6efd")).toBe("#ffffff"); // blue
        expect(readableText("#000000")).toBe("#ffffff");
        expect(readableText("not a color")).toBe("#ffffff");
    });

    test.each(["#ffc107", "#0dcaf0", "#198754", "#6610f2", "#dc3545", "#fd7e14", "#20c997", "#adb5bd"])(
        "text on %s meets WCAG AA for bold badge text (3:1)",
        (color) => {
            expect(contrastRatio(color, readableText(color))).toBeGreaterThanOrEqual(3);
        },
    );

    test("the badge style sets both colors, and falls back for bad input", () => {
        expect(courseStyle("#ffc107")).toBe("--course-color: #ffc107; --course-text: #212529");
        expect(courseStyle("red; display:none")).toBe("--course-color: #0d6efd; --course-text: #ffffff");
    });

    test("a yellow course shows dark badge text", async () => {
        const res = await agent.get("/courses");
        expect(res.text).toContain("--course-color: #ffc107; --course-text: #212529");
    });
});

// Accessibility checks for screen reader and keyboard users

const attr = (tag, name) => {
    const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
    return m ? m[1] : null;
};

function accessibilityProblems(html) {
    const problems = [];
    const body = html.replace(/<template[\s\S]*?<\/template>/g, ""); // inert copies

    if (!/<html lang="en">/.test(html)) problems.push("missing <html lang>");
    if (!/<title>[^<]+<\/title>/.test(html)) problems.push("missing <title>");
    if (!/<main\b[^>]*\sid="main"/.test(html)) problems.push('missing <main id="main">');
    if (!/href="#main"[^>]*>Skip to content/.test(html)) problems.push("missing skip link");
    const h1s = body.match(/<h1[\s>]/g) || [];
    if (h1s.length !== 1) problems.push(`expected one <h1>, found ${h1s.length}`);

    // Every field needs a label, aria-label or aria-labelledby
    const labelled = new Set([...body.matchAll(/<label[^>]*\sfor="([^"]+)"/g)].map((m) => m[1]));
    for (const [tag] of body.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
        if (attr(tag, "type") === "hidden") continue;
        const id = attr(tag, "id");
        if (!(id && labelled.has(id)) && !attr(tag, "aria-label") && !attr(tag, "aria-labelledby")) {
            problems.push(`unlabelled field: ${tag.slice(0, 80)}`);
        }
    }

    // Buttons and links need text or an aria-label (an icon isn't enough)
    for (const [whole, tag, open, inner] of body.matchAll(/<(button|a)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
        const text = inner.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
        if (!text && !attr(` ${open}`, "aria-label")) problems.push(`unnamed ${tag}: ${whole.slice(0, 80)}`);
    }

    // Images need alt text and ids can't repeat
    for (const [tag] of body.matchAll(/<img\b[^>]*>/g)) if (!/\salt="/.test(tag)) problems.push(`img without alt: ${tag}`);
    const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupes.length) problems.push(`duplicate ids: ${[...new Set(dupes)].join(", ")}`);

    // Headings can't skip a level like h2 to h4 (popups are skipped)
    const outsideModals = body.replace(/<div class="modal[\s\S]*?<\/form>\s*<\/div>\s*<\/div>\s*<\/div>\s*<\/div>/g, "");
    const levels = [];
    for (const m of outsideModals.matchAll(/<h([1-6])[\s>]/g)) {
        levels.push(Number(m[1]));
    }
    for (let i = 1; i < levels.length; i++) {
        if (levels[i] > levels[i - 1] + 1) {
            problems.push(`heading skips from h${levels[i - 1]} to h${levels[i]}`);
        }
    }

    return problems;
}

describe("accessibility basics", () => {
    const publicPages = ["/", "/about", "/login", "/register", "/no/such/page"];
    const privatePages = () => [
        "/dashboard", "/courses", `/courses/${courseId}`, "/courses/new", `/courses/${courseId}/edit`,
        `/courses/${courseId}/calculator`, "/assignments/new", `/assignments/${assignmentId}/edit`,
        "/assignments/search", "/assignments/search/results?q=life",
    ];

    test.each(publicPages)("%s", async (path) => {
        const res = await request(app).get(path);
        expect(accessibilityProblems(res.text)).toEqual([]);
    });

    test("every logged-in page", async () => {
        for (const path of privatePages()) {
            const res = await agent.get(path);
            expect(res.status).toBe(200);
            expect({ path, problems: accessibilityProblems(res.text) }).toEqual({ path, problems: [] });
        }
    });

    test("form errors are tied to their fields", async () => {
        const res = await agent.post("/courses").type("form").send({ code: "", name: "", term: "", color: "#000000", target_grade: "200" });
        expect(res.status).toBe(400);
        expect(res.text).toMatch(/id="code"[^>]*aria-describedby="code-error"/);
        expect(res.text).toContain('id="code-error"');
        expect(res.text).toMatch(/class="[^"]*is-invalid/);
    });

    test("the checker itself catches problems", () => {
        const bad = '<html lang="en"><title>x</title><main id="main"><a href="#main">Skip to content</a>'
            + '<h1>A</h1><h3>B</h3><input name="q"><button><i class="bi"></i></button><img src="x.png"></main>';
        const problems = accessibilityProblems(bad);
        expect(problems).toEqual(expect.arrayContaining([
            expect.stringMatching(/^unlabelled field/),
            expect.stringMatching(/^unnamed button/),
            expect.stringMatching(/^img without alt/),
            "heading skips from h1 to h3",
        ]));
    });
});
