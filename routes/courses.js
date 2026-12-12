const express = require("express");
const { body, validationResult } = require("express-validator");
const { requireLogin } = require("../lib/auth");
const courses = require("../lib/courses");
const assignments = require("../lib/assignments");
const grades = require("../lib/grades");

const router = express.Router();
router.use("/courses", requireLogin);

const DEFAULT_COLOR = "#0d6efd";

const courseRules = [
    body("code").trim().isLength({ min: 1, max: 20 }).withMessage("Enter a course code (up to 20 characters), e.g. CS 408."),
    body("name").trim().isLength({ min: 1, max: 100 }).withMessage("Enter the course name (up to 100 characters)."),
    body("instructor").trim().isLength({ max: 100 }).withMessage("Instructor can be up to 100 characters."),
    body("term").trim().isLength({ min: 1, max: 30 }).withMessage("Enter a term (up to 30 characters), e.g. Fall 2026."),
    body("color").trim().matches(/^#[0-9a-fA-F]{6}$/).withMessage("Pick a color."),
    body("target_grade").trim().isFloat({ min: 0, max: 100 }).withMessage("Target grade must be a number from 0 to 100."),
];


// One form row comes in as a string, more than one as an array
function asList(value) {
    if (value === undefined) {
        return [];
    }
    return [].concat(value);
}


// Category rows from the form (blank rows are skipped)
function readCategories(reqBody) {
    const ids = asList(reqBody.category_id);
    const names = asList(reqBody.category_name);
    const weights = asList(reqBody.category_weight);
    const rows = [];

    for (let i = 0; i < names.length; i++) {
        const row = {
            id: ids[i] ? Number(ids[i]) : null,
            name: String(names[i] ?? "").trim(),
            weight: String(weights[i] ?? "").trim(),
        };
        if (row.id || row.name || row.weight) {
            rows.push(row);
        }
    }
    return rows;
}


// Checks the category rows, existing is the course's current categories when editing
function validateCategories(rows, existing = []) {
    const errors = [];
    const rowErrors = [];
    const existingIds = new Set();
    for (const cat of existing) {
        existingIds.add(cat.id);
    }

    if (rows.length === 0) {
        errors.push("Add at least one grading category.");
    }

    const seen = new Set();
    let hasRowError = false;
    let total = 0;

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowError = {};

        if (!row.name) {
            rowError.name = "Enter a name.";
        } else if (row.name.length > 50) {
            rowError.name = "Up to 50 characters.";
        } else if (seen.has(row.name.toLowerCase())) {
            rowError.name = "Each category needs a different name.";
        }
        seen.add(row.name.toLowerCase());

        const weight = Number(row.weight);
        if (row.weight === "" || !Number.isFinite(weight) || weight <= 0 || weight > 100) {
            rowError.weight = "Enter a weight above 0 and up to 100.";
        } else {
            row.weight = weight;
            total += weight;
        }

        if (row.id && !existingIds.has(row.id)) {
            rowError.name = "This category does not belong to this course.";
            row.id = null;
        }

        if (rowError.name || rowError.weight) {
            hasRowError = true;
        }
        rowErrors.push(rowError);
    }

    if (hasRowError) {
        errors.push("Fix the highlighted categories.");
    } else if (rows.length > 0) {
        total = Math.round(total * 100) / 100;
        if (Math.abs(total - 100) > 0.001) {
            errors.push(`Category weights must total 100% (they add up to ${total}%).`);
        }
    }

    // Can't remove a category that still has assignments
    const kept = new Set();
    for (const row of rows) {
        if (row.id) {
            kept.add(row.id);
        }
    }
    for (const cat of existing) {
        if (!kept.has(cat.id) && cat.assignment_count > 0) {
            const n = cat.assignment_count;
            errors.push(`"${cat.name}" can't be removed while ${n} assignment${n === 1 ? "" : "s"} use${n === 1 ? "s" : ""} it.`);
        }
    }

    return { rows, rowErrors, errors };
}


// Cutoffs for A down to D- (F is everything below)
function minsOf(scale) {
    const mins = [];
    for (let i = 0; i < scale.length - 1; i++) {
        mins.push(scale[i].min);
    }
    return mins;
}


const DEFAULT_MINS = minsOf(grades.DEFAULT_SCALE);


// Letter cutoffs from the form, json is null when they match the default scale
function readScale(reqBody) {
    const raw = asList(reqBody.scale_min);
    if (raw.length === 0) {
        return { json: null, error: null };
    }

    const mins = [];
    let isDefault = true;
    for (let i = 0; i < raw.length; i++) {
        const value = String(raw[i]).trim();
        const min = value === "" ? NaN : Number(value);
        mins.push(min);
        if (min !== DEFAULT_MINS[i]) {
            isDefault = false;
        }
    }

    const error = grades.checkScale(mins);
    if (error) {
        return { json: null, error };
    }
    return { json: isDefault ? null : JSON.stringify(mins), error: null };
}


function renderForm(res, { status = 200, course = null, values, categories, errors = {}, categoryErrors = [], rowErrors = [], scaleError = null }) {
    res.status(status).render("courses/form", {
        title: course ? `Edit ${course.code}` : "Add Course",
        course,
        values,
        categories,
        errors,
        categoryErrors,
        rowErrors,
        scaleError,
        scaleLetters: grades.SCALE_LETTERS,
        scaleMins: values.scale_min ? asList(values.scale_min) : DEFAULT_MINS,
    });
}


function notFound(res) {
    res.status(404).render("error", {
        title: "Course not found",
        status: 404,
        message: "That course doesn't exist, or it isn't yours.",
    });
}


// Loads the course in the url, 404 if it isn't this user's
function loadCourse(req, res, next) {
    const course = courses.getCourse(req.user.id, Number(req.params.id));
    if (!course) {
        return notFound(res);
    }
    req.course = course;
    next();
}


// Course list
router.get("/courses", (req, res) => {
    const terms = courses.listTerms(req.user.id);
    const term = terms.includes(req.query.term) ? req.query.term : null;

    const list = [];
    for (const course of courses.listCourses(req.user.id, term)) {
        list.push({ ...course, grade: courses.gradeSummary(req.user.id, course) });
    }

    res.render("courses/index", {
        title: "My Courses",
        terms,
        term,
        courses: list,
    });
});


router.get("/courses/new", (req, res) => {
    renderForm(res, {
        values: { color: DEFAULT_COLOR, target_grade: 90, term: courses.listTerms(req.user.id)[0] || "" },
        categories: [{ id: null, name: "", weight: "" }],
    });
});


router.post("/courses", courseRules, (req, res) => {
    const errors = validationResult(req).mapped();
    const { rows, rowErrors, errors: categoryErrors } = validateCategories(readCategories(req.body));
    const scale = readScale(req.body);

    if (Object.keys(errors).length || categoryErrors.length || scale.error) {
        return renderForm(res, { status: 400, values: req.body, categories: rows, errors, categoryErrors, rowErrors, scaleError: scale.error });
    }

    const id = courses.saveCourse(req.user.id, { ...req.body, letter_scale: scale.json }, rows);
    req.session.flash = { type: "success", message: `Added ${req.body.code}.` };
    res.redirect(`/courses/${id}`);
});


// Course detail, assignments grouped by category
router.get("/courses/:id(\\d+)", loadCourse, (req, res) => {
    const courseAssignments = assignments.listForCourse(req.user.id, req.course.id);
    const grade = courses.gradeSummary(req.user.id, req.course);

    const categories = [];
    for (const cat of grade.categories) {
        const inCategory = [];
        for (const a of courseAssignments) {
            if (a.category_id === cat.id) {
                inCategory.push(a);
            }
        }
        categories.push({ ...cat, assignments: inCategory });
    }

    res.render("courses/show", {
        title: req.course.code,
        course: req.course,
        grade,
        categories,
    });
});


router.get("/courses/:id(\\d+)/edit", loadCourse, (req, res) => {
    renderForm(res, {
        course: req.course,
        values: { ...req.course, scale_min: minsOf(grades.parseScale(req.course.letter_scale)) },
        categories: courses.getCategories(req.course.id),
    });
});


router.post("/courses/:id(\\d+)", loadCourse, courseRules, (req, res) => {
    const errors = validationResult(req).mapped();
    const existing = courses.getCategories(req.course.id);
    const { rows, rowErrors, errors: categoryErrors } = validateCategories(readCategories(req.body), existing);
    const scale = readScale(req.body);

    if (Object.keys(errors).length || categoryErrors.length || scale.error) {
        // Keep the assignment counts so in-use rows stay locked,
        // and put back any in-use category the user tried to remove
        const counts = new Map();
        for (const cat of existing) {
            counts.set(cat.id, cat.assignment_count);
        }

        const categories = [];
        const kept = new Set();
        for (const row of rows) {
            categories.push({ ...row, assignment_count: counts.get(row.id) || 0 });
            kept.add(row.id);
        }
        for (const cat of existing) {
            if (cat.assignment_count > 0 && !kept.has(cat.id)) {
                categories.push(cat);
                rowErrors.push({});
            }
        }
        return renderForm(res, { status: 400, course: req.course, values: req.body, categories, errors, categoryErrors, rowErrors, scaleError: scale.error });
    }

    courses.saveCourse(req.user.id, { ...req.body, letter_scale: scale.json }, rows, req.course.id);
    req.session.flash = { type: "success", message: `Saved ${req.body.code}.` };
    res.redirect(`/courses/${req.course.id}`);
});


// Grade calculator
// Target and what-if scores come in the query string so nothing gets saved
router.get("/courses/:id(\\d+)/calculator", loadCourse, (req, res) => {
    const errors = {};
    let target = req.course.target_grade;
    const rawTarget = req.query.target === undefined ? "" : String(req.query.target).trim();

    if (rawTarget !== "") {
        const n = Number(rawTarget);
        if (Number.isFinite(n) && n >= 0 && n <= 100) {
            target = n;
        } else {
            errors.target = "Target grade must be a number from 0 to 100.";
        }
    }

    const courseAssignments = assignments.listForCourse(req.user.id, req.course.id);
    const categories = courses.getCategories(req.course.id);

    const categoryNames = new Map();
    const calcCategories = [];
    for (const cat of categories) {
        categoryNames.set(cat.id, cat.name);
        calcCategories.push({ id: cat.id, name: cat.name, weight: cat.weight });
    }

    const ungraded = [];
    const calcAssignments = [];
    for (const a of courseAssignments) {
        calcAssignments.push({
            id: a.id,
            category_id: a.category_id,
            points_possible: a.points_possible,
            points_earned: a.points_earned,
        });
        if (!grades.isGraded(a)) {
            ungraded.push({ ...a, categoryName: categoryNames.get(a.category_id) });
        }
    }

    const whatIf = {};
    const whatIfValues = {};
    for (const a of ungraded) {
        const raw = req.query[`whatif_${a.id}`];
        if (raw === undefined || String(raw).trim() === "") {
            continue;
        }
        whatIfValues[a.id] = String(raw).trim();
        const n = Number(raw);
        if (Number.isFinite(n) && n >= 0) {
            whatIf[a.id] = n;
        } else {
            errors[`whatif_${a.id}`] = "Enter 0 or more points.";
        }
    }

    res.status(Object.keys(errors).length ? 400 : 200).render("courses/calculator", {
        title: `${req.course.code} Grade Calculator`,
        course: req.course,
        target,
        targetValue: rawTarget === "" ? req.course.target_grade : rawTarget,
        errors,
        current: courses.gradeSummary(req.user.id, req.course, { target }),
        whatIfGrade: courses.gradeSummary(req.user.id, req.course, { target, whatIf }),
        ungraded,
        whatIfValues,
        // Used by public/js/calculator.js to redo the math in the browser
        calcData: {
            categories: calcCategories,
            assignments: calcAssignments,
            scale: grades.parseScale(req.course.letter_scale),
        },
    });
});


router.post("/courses/:id(\\d+)/delete", loadCourse, (req, res) => {
    courses.deleteCourse(req.user.id, req.course.id);
    req.session.flash = { type: "success", message: `Deleted ${req.course.code} and everything in it.` };
    res.redirect("/courses");
});


module.exports = router;
