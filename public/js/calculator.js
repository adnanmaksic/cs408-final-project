// Updates the grade calculator as you type, uses the same lib/grades.js as the server
// Without JavaScript the Calculate button does the same thing
(function () {
    const form = document.getElementById("calculator");
    const dataEl = document.getElementById("calcData");
    if (!form || !dataEl || !window.Grades) {
        return;
    }

    const G = window.Grades;
    const data = JSON.parse(dataEl.textContent);
    const target = document.getElementById("target");
    const percentEl = document.getElementById("whatIfPercent");
    const letterEl = document.getElementById("whatIfLetter");
    const noteEl = document.getElementById("whatIfNote");
    const neededEl = document.getElementById("neededText");
    const box = form.querySelector(".needed-box");
    const STATUSES = ["reachable", "secured", "unreachable", "complete", "unknown"];

    function update() {
        const whatIf = {};
        for (const input of form.querySelectorAll(".what-if")) {
            const text = input.value.trim();
            const n = parseFloat(input.value);
            const valid = text === "" || (Number.isFinite(n) && n >= 0);
            input.classList.toggle("is-invalid", !valid);
            if (text !== "" && valid) {
                whatIf[input.dataset.assignmentId] = n;
            }
        }

        const t = parseFloat(target.value);
        const targetOk = Number.isFinite(t) && t >= 0 && t <= 100;
        target.classList.toggle("is-invalid", target.value.trim() !== "" && !targetOk);
        if (!targetOk) {
            return;
        }

        const result = G.summarize({
            categories: data.categories,
            assignments: data.assignments,
            target: t,
            scale: data.scale,
            whatIf,
        });

        const used = result.whatIfCount > 0;
        if (used) {
            percentEl.textContent = G.formatPercent(result.percent);
            noteEl.textContent = `Using ${result.whatIfCount} what-if score${result.whatIfCount === 1 ? "" : "s"}.`;
        } else {
            percentEl.textContent = "—";
            noteEl.textContent = "Type scores below to try them out.";
        }
        letterEl.textContent = result.letter || "";
        letterEl.classList.toggle("d-none", !used || !result.letter);
        neededEl.textContent = result.neededText;

        for (const s of STATUSES) {
            box.classList.remove(`needed-${s}`);
        }
        box.classList.add(`needed-${result.needed.status}`);
    }

    form.addEventListener("input", update);
})();
