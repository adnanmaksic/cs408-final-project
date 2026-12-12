// Grade math, used by the server and by the grade calculator in the browser
// categories: [{ id, name, weight }] (weights add up to 100)
// assignments: [{ id, category_id, points_possible, points_earned }] (points_earned is null until graded)
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.Grades = factory();
    }
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    // Default scale, each letter starts at min
    const DEFAULT_SCALE = Object.freeze([
        { letter: "A", min: 93 },
        { letter: "A-", min: 90 },
        { letter: "B+", min: 87 },
        { letter: "B", min: 83 },
        { letter: "B-", min: 80 },
        { letter: "C+", min: 77 },
        { letter: "C", min: 73 },
        { letter: "C-", min: 70 },
        { letter: "D+", min: 67 },
        { letter: "D", min: 63 },
        { letter: "D-", min: 60 },
        { letter: "F", min: 0 },
    ]);

    // Letters a course can change (F is always everything below D-)
    const SCALE_LETTERS = [];
    for (let i = 0; i < DEFAULT_SCALE.length - 1; i++) {
        SCALE_LETTERS.push(DEFAULT_SCALE[i].letter);
    }

    const EPSILON = 1e-9;


    function round(n, places = 2) {
        const f = 10 ** places;
        return Math.round((n + Number.EPSILON) * f) / f;
    }


    // "83.75%", or a dash when there's no grade yet
    function formatPercent(n) {
        if (n === null || n === undefined || !Number.isFinite(n)) {
            return "—";
        }
        return `${round(n)}%`;
    }


    function isGraded(a) {
        return a.points_earned !== null && a.points_earned !== undefined && a.points_earned !== "";
    }


    // Puts what-if scores on ungraded assignments (real grades are never replaced)
    // whatIf is { assignmentId: pointsEarned }
    function applyWhatIf(assignments, whatIf = {}) {
        const result = [];
        for (const a of assignments) {
            const value = whatIf[a.id];
            const n = Number(value);
            if (isGraded(a) || value === undefined || value === null || value === "" || !Number.isFinite(n) || n < 0) {
                result.push(a);
            } else {
                result.push({ ...a, points_earned: n, whatIf: true });
            }
        }
        return result;
    }


    // Totals for each category
    // percent is earned / possible on graded work, null if nothing is graded
    function categoryGrades(categories, assignments) {
        const result = [];
        for (const cat of categories) {
            let earned = 0;
            let possible = 0;
            let remaining = 0;
            let graded = 0;
            let ungraded = 0;

            for (const a of assignments) {
                if (a.category_id !== cat.id) {
                    continue;
                }
                if (isGraded(a)) {
                    earned += Number(a.points_earned);
                    possible += Number(a.points_possible);
                    graded++;
                } else {
                    remaining += Number(a.points_possible);
                    ungraded++;
                }
            }

            result.push({
                ...cat,
                earned,
                possible,
                remaining,
                graded,
                ungraded,
                percent: possible > 0 ? (earned / possible) * 100 : null,
            });
        }
        return result;
    }


    // Current grade from the categories that have grades so far
    function currentGrade(categories, assignments) {
        const cats = categoryGrades(categories, assignments);
        let weighted = 0;
        let weight = 0;

        for (const c of cats) {
            if (c.percent === null) {
                continue;
            }
            weighted += c.weight * c.percent;
            weight += c.weight;
        }

        return { percent: weight > 0 ? weighted / weight : null, gradedWeight: weight, categories: cats };
    }


    // Average needed on the remaining work to finish at target
    // Remaining work is every ungraded assignment plus any category with nothing in it yet
    // Scoring x% on all of it gives a final grade of base + slope * x
    function neededScore(categories, assignments, target) {
        const cats = categoryGrades(categories, assignments);
        let totalWeight = 0;
        for (const c of cats) {
            totalWeight += c.weight;
        }
        if (!(totalWeight > 0) || !Number.isFinite(target)) {
            return { status: "unknown", needed: null, min: null, max: null, remainingWeight: 0 };
        }

        let base = 0;
        let slope = 0;
        for (const c of cats) {
            const share = c.weight / totalWeight;
            const total = c.possible + c.remaining;
            if (total > 0) {
                base += share * (c.earned / total) * 100;
                slope += share * (c.remaining / total);
            } else {
                slope += share;
            }
        }

        const min = base;
        const max = base + slope * 100;
        const remainingWeight = slope * 100;
        if (slope <= EPSILON) {
            return { status: "complete", needed: null, min, max, remainingWeight: 0 };
        }

        const needed = (target - base) / slope;
        let status = "reachable";
        if (needed > 100 + EPSILON) {
            status = "unreachable";
        } else if (needed <= EPSILON) {
            status = "secured";
        }
        return { status, needed, min, max, remainingWeight };
    }


    // Letter for a percent, rounded to 2 decimals first so "93%" on screen is always an A
    function letterGrade(percent, scale = DEFAULT_SCALE) {
        if (percent === null || percent === undefined || !Number.isFinite(percent)) {
            return null;
        }
        const p = round(percent);
        const sorted = [...scale].sort((a, b) => b.min - a.min);

        for (const step of sorted) {
            if (p >= step.min) {
                return step.letter;
            }
        }
        if (sorted.length > 0) {
            return sorted[sorted.length - 1].letter;
        }
        return null;
    }


    // Checks the cutoffs for A down to D-, returns an error message or null
    function checkScale(mins) {
        if (!Array.isArray(mins) || mins.length !== SCALE_LETTERS.length) {
            return `Enter a cutoff for each letter from ${SCALE_LETTERS[0]} to ${SCALE_LETTERS[SCALE_LETTERS.length - 1]}.`;
        }
        for (let i = 0; i < mins.length; i++) {
            const n = mins[i];
            if (!Number.isFinite(n) || n <= 0 || n > 100) {
                return `The ${SCALE_LETTERS[i]} cutoff must be a number above 0 and up to 100.`;
            }
            if (i > 0 && n >= mins[i - 1]) {
                return `The ${SCALE_LETTERS[i]} cutoff must be lower than the ${SCALE_LETTERS[i - 1]} cutoff.`;
            }
        }
        return null;
    }


    // Full scale from the A to D- cutoffs (F is 0)
    function buildScale(mins) {
        const scale = [];
        for (let i = 0; i < SCALE_LETTERS.length; i++) {
            scale.push({ letter: SCALE_LETTERS[i], min: mins[i] });
        }
        scale.push({ letter: "F", min: 0 });
        return scale;
    }


    // Course's saved scale (JSON list of cutoffs), or the default
    function parseScale(stored) {
        if (!stored) {
            return DEFAULT_SCALE;
        }
        try {
            const mins = JSON.parse(stored);
            if (checkScale(mins)) {
                return DEFAULT_SCALE;
            }
            return buildScale(mins);
        } catch (err) {
            return DEFAULT_SCALE;
        }
    }


    // Sentence for a neededScore() result
    function describeNeeded(result, target) {
        const goal = formatPercent(target);
        switch (result.status) {
            case "reachable":
                return `You need an average of ${formatPercent(result.needed)} on the remaining work to reach ${goal}.`;
            case "secured":
                return `You'll reach ${goal} even with 0% on the remaining work.`;
            case "unreachable":
                return `${goal} is out of reach: even 100% on the remaining work ends at ${formatPercent(result.max)}.`;
            case "complete":
                return `Everything is graded. Your final grade is ${formatPercent(result.min)}.`;
            default:
                return "Add grading categories to work out the score you need.";
        }
    }


    // Everything a page needs about one course's grade
    function summarize({ categories, assignments, target, scale = DEFAULT_SCALE, whatIf = {} }) {
        const scored = applyWhatIf(assignments, whatIf);
        const current = currentGrade(categories, scored);
        const needed = neededScore(categories, scored, target);

        let whatIfCount = 0;
        for (const a of scored) {
            if (a.whatIf) {
                whatIfCount++;
            }
        }

        return {
            percent: current.percent,
            letter: letterGrade(current.percent, scale),
            gradedWeight: current.gradedWeight,
            categories: current.categories,
            needed,
            neededText: describeNeeded(needed, target),
            whatIfCount,
        };
    }


    return {
        DEFAULT_SCALE,
        SCALE_LETTERS,
        round,
        formatPercent,
        isGraded,
        applyWhatIf,
        categoryGrades,
        currentGrade,
        neededScore,
        letterGrade,
        checkScale,
        buildScale,
        parseScale,
        describeNeeded,
        summarize,
    };
});
