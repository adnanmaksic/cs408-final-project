// Due dates are saved like "2026-11-20T23:59" (same as a datetime-local input)
// so there's no timezone converting

const WALL_CLOCK = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;


function pad(n) {
    return String(n).padStart(2, "0");
}


// Date in the server's timezone as "2026-11-20T23:59"
function toWallClock(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
        + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}


// False for dates that don't exist like February 31
function isValidDue(value) {
    if (typeof value !== "string" || !WALL_CLOCK.test(value)) {
        return false;
    }
    const date = new Date(`${value}Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 16) === value;
}


// "2026-11-20T23:59" -> "Fri, Nov 20, 11:59 PM"
function formatDue(value) {
    return new Date(`${value.slice(0, 16)}Z`).toLocaleString("en-US", {
        timeZone: "UTC",
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}


module.exports = { toWallClock, isValidDue, formatDue };
