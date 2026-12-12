const { getDb } = require("./db");


// Puts the logged in user on req.user and res.locals.currentUser
function loadUser(req, res, next) {
    res.locals.currentUser = null;
    const userId = req.session.userId;

    if (userId) {
        const user = getDb()
            .prepare("SELECT id, email, display_name FROM users WHERE id = ?")
            .get(userId);
        if (user) {
            req.user = user;
            res.locals.currentUser = user;
        } else {
            delete req.session.userId; // account was deleted
        }
    }
    next();
}


// Only allows paths on this site like "/courses", not "//evil.com"
function safeRedirectPath(value, fallback = "/dashboard") {
    if (typeof value === "string" && /^\/(?![/\\])/.test(value)) {
        return value;
    }
    return fallback;
}


// Sends logged out users to the login page and back here after
function requireLogin(req, res, next) {
    if (req.user) {
        return next();
    }
    req.session.flash = { type: "warning", message: "Please log in to see that page." };
    res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
}


// Logged in users skip the login and register pages
function redirectIfLoggedIn(req, res, next) {
    if (req.user) {
        return res.redirect("/dashboard");
    }
    next();
}


// Message shown once on the next page
function flash(req, res, next) {
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
    next();
}


module.exports = { loadUser, requireLogin, redirectIfLoggedIn, flash, safeRedirectPath };
