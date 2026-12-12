// Fills in the delete popups from the data-* attributes on the button that was clicked
(function () {
    const courseModal = document.getElementById("deleteCourseModal");
    if (courseModal) {
        courseModal.addEventListener("show.bs.modal", (event) => {
            const button = event.relatedTarget;
            const categories = Number(button.dataset.courseCategories || 0);
            const assignments = Number(button.dataset.courseAssignments || 0);

            courseModal.querySelector('[data-field="name"]').textContent = button.dataset.courseName;
            courseModal.querySelector('[data-field="form"]').action = button.dataset.courseAction;
            courseModal.querySelector('[data-field="details"]').textContent =
                `This also deletes its ${categories} ${categories === 1 ? "grading category" : "grading categories"} ` +
                `and ${assignments} ${assignments === 1 ? "assignment" : "assignments"}. This can't be undone.`;
        });
    }

    const assignmentModal = document.getElementById("deleteAssignmentModal");
    if (assignmentModal) {
        assignmentModal.addEventListener("show.bs.modal", (event) => {
            const button = event.relatedTarget;
            assignmentModal.querySelector('[data-field="name"]').textContent = button.dataset.deleteName;
            assignmentModal.querySelector('[data-field="form"]').action = button.dataset.deleteAction;
            // Search results and the dashboard come back to the same page
            assignmentModal.querySelector('[data-field="return"]').value = button.dataset.returnTo || "";
        });
    }
})();
