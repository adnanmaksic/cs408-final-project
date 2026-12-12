const { getDb } = require("./db");
const { toWallClock } = require("./dates");

// Every query checks user_id, same as lib/courses.js

const STATUSES = {
    not_started: { label: "Not started", badge: "text-bg-secondary" },
    in_progress: { label: "In progress", badge: "text-bg-primary" },
    submitted: { label: "Submitted", badge: "text-bg-info" },
    graded: { label: "Graded", badge: "text-bg-success" },
};


function isOverdue(assignment) {
    const open = assignment.status === "not_started" || assignment.status === "in_progress";
    return open && assignment.due_date < toWallClock();
}


function getAssignment(userId, assignmentId) {
    return getDb()
        .prepare("SELECT * FROM assignments WHERE id = ? AND user_id = ?")
        .get(assignmentId, userId);
}


function listForCourse(userId, courseId) {
    return getDb()
        .prepare("SELECT * FROM assignments WHERE user_id = ? AND course_id = ? ORDER BY due_date, id")
        .all(userId, courseId);
}


// Form fields to row values, entering a score marks it graded
function toRow(a) {
    let earned = null;
    if (a.points_earned !== "" && a.points_earned != null) {
        earned = Number(a.points_earned);
    }
    return [
        Number(a.course_id),
        Number(a.category_id),
        a.title,
        a.description || null,
        a.due_date,
        Number(a.points_possible),
        earned,
        earned === null ? a.status : "graded",
    ];
}


function createAssignment(userId, assignment) {
    return Number(getDb().prepare(`INSERT INTO assignments
        (course_id, category_id, title, description, due_date, points_possible, points_earned, status, user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...toRow(assignment), userId).lastInsertRowid);
}


function updateAssignment(userId, assignmentId, assignment) {
    return getDb().prepare(`UPDATE assignments
        SET course_id = ?, category_id = ?, title = ?, description = ?, due_date = ?,
                points_possible = ?, points_earned = ?, status = ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ? AND user_id = ?`).run(...toRow(assignment), assignmentId, userId).changes > 0;
}


// Returns false if it was already submitted or graded
function markSubmitted(userId, assignmentId) {
    return getDb().prepare(`UPDATE assignments
        SET status = 'submitted', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ? AND user_id = ? AND status IN ('not_started', 'in_progress')`)
        .run(assignmentId, userId).changes > 0;
}


function deleteAssignment(userId, assignmentId) {
    return getDb().prepare("DELETE FROM assignments WHERE id = ? AND user_id = ?")
        .run(assignmentId, userId).changes > 0;
}


// Columns for lists that mix assignments from different courses
const WITH_COURSE = `SELECT a.*, c.code AS course_code, c.name AS course_name, c.color AS course_color,
        cat.name AS category_name
    FROM assignments a
    JOIN courses c ON c.id = a.course_id AND c.user_id = a.user_id
    JOIN categories cat ON cat.id = a.category_id`;

const OPEN = "a.status IN ('not_started', 'in_progress')";

const SEARCH_LIMIT = 200;


// Assignment search, only adds the filters that are set
// filters: { courseId, categoryId, status, dueFrom, dueTo, keyword }
// dueFrom and dueTo are YYYY-MM-DD and include the whole day
function searchAssignments(userId, filters = {}) {
    const where = ["a.user_id = ?"];
    const params = [userId];

    if (filters.courseId) {
        where.push("a.course_id = ?");
        params.push(filters.courseId);
    }
    if (filters.categoryId) {
        where.push("a.category_id = ?");
        params.push(filters.categoryId);
    }
    if (filters.status) {
        where.push("a.status = ?");
        params.push(filters.status);
    }
    if (filters.dueFrom) {
        where.push("a.due_date >= ?");
        params.push(`${filters.dueFrom}T00:00`);
    }
    if (filters.dueTo) {
        where.push("a.due_date <= ?");
        params.push(`${filters.dueTo}T23:59`);
    }
    if (filters.keyword) {
        // Escape % and _ so "100%" only matches "100%"
        const like = `%${filters.keyword.replace(/[\\%_]/g, "\\$&")}%`;
        where.push("(a.title LIKE ? ESCAPE '\\' OR a.description LIKE ? ESCAPE '\\')");
        params.push(like, like);
    }

    return getDb()
        .prepare(`${WITH_COURSE} WHERE ${where.join(" AND ")} ORDER BY a.due_date, a.id LIMIT ?`)
        .all(...params, SEARCH_LIMIT + 1);
}


// Unfinished work due between from and until, soonest first
function listDueBetween(userId, from, until) {
    return getDb()
        .prepare(`${WITH_COURSE} WHERE a.user_id = ? AND ${OPEN} AND a.due_date >= ? AND a.due_date <= ?
            ORDER BY a.due_date, a.id`)
        .all(userId, from, until);
}


// Unfinished work that's past due, oldest first
function listOverdue(userId, now) {
    return getDb()
        .prepare(`${WITH_COURSE} WHERE a.user_id = ? AND ${OPEN} AND a.due_date < ? ORDER BY a.due_date, a.id`)
        .all(userId, now);
}


module.exports = {
    STATUSES,
    SEARCH_LIMIT,
    isOverdue,
    getAssignment,
    listForCourse,
    searchAssignments,
    listDueBetween,
    listOverdue,
    createAssignment,
    updateAssignment,
    markSubmitted,
    deleteAssignment,
};
