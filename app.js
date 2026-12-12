const crypto = require("crypto");
const path = require("path");
const express = require("express");
const session = require("express-session");
const pages = require("./lib/pages");
const { getDb } = require("./lib/db");
const { migrate } = require("./db/migrate");
const SqliteSessionStore = require("./lib/session-store");
const { loadUser, flash } = require("./lib/auth");
const authRouter = require("./routes/auth");
const coursesRouter = require("./routes/courses");
const assignmentsRouter = require("./routes/assignments");
const { STATUSES, isOverdue } = require("./lib/assignments");
const { formatDue } = require("./lib/dates");
const pagesRouter = require("./routes/pages");

const db = getDb();
migrate(db); // update the tables before taking requests

const app = express();

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "pug");
app.set("trust proxy", 1); // behind nginx on EC2
app.disable("x-powered-by");

// Available in every template
app.locals.appName = "Grade Tracker";
app.locals.author = "Ado Maksic";
app.locals.course = "CS 408 Full Stack Web Development";
app.locals.githubUrl = "https://github.com/adnanmaksic/cs408-final-project";
app.locals.pages = pages;
app.locals.assignmentStatuses = STATUSES;
app.locals.isOverdue = isOverdue;
app.locals.formatDue = formatDue;
app.locals.grades = require("./lib/grades");
app.locals.courseStyle = require("./lib/colors").courseStyle;

let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
    // Ok for running locally, on EC2 scripts/configure.sh puts one in .env
    sessionSecret = crypto.randomBytes(32).toString("hex");
    if (process.env.NODE_ENV !== "test") {
        console.warn("SESSION_SECRET is not set; using a random one (logins reset when the app restarts).");
    }
}


app.use(express.static(path.join(__dirname, "public")));
// Grade calculator uses the same grade math in the browser
app.get("/js/grades.js", (req, res) => res.sendFile(path.join(__dirname, "lib", "grades.js")));
app.use(express.urlencoded({ extended: false }));
app.use(session({
    name: "gt.sid",
    secret: sessionSecret,
    store: new SqliteSessionStore(db),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 },
}));
app.use(loadUser);
app.use(flash);

app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    next();
});


// Deploy scripts use this to check the server is up
app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok", uptime: process.uptime() });
});


app.use("/", authRouter);
app.use("/", coursesRouter);
app.use("/", assignmentsRouter);
app.use("/", pagesRouter);

// 404 page
app.use((req, res) => {
    res.status(404).render("error", {
        title: "Page not found",
        status: 404,
        message: "We couldn't find the page you were looking for. It may have moved, or the link may be wrong.",
    });
});


// Error page, 4xx errors from Express keep their status and everything else is a 500
// The details only go to the server log
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    let status = 500;
    if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
        status = err.status;
    }

    if (status === 500) {
        console.error(err);
        res.status(500).render("error", {
            title: "Something went wrong",
            status,
            message: "That's our fault, not yours. Please try again in a moment.",
        });
    } else {
        res.status(status).render("error", {
            title: "Bad request",
            status,
            message: "We couldn't understand that request. Check the address or form and try again.",
        });
    }
});


module.exports = app;
