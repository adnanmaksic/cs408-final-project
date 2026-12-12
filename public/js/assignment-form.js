// Only shows the categories for the course that's picked
(function () {
    const course = document.getElementById("course_id");
    const category = document.getElementById("category_id");
    if (!course || !category) {
        return;
    }

    function syncCategories() {
        const available = [];
        for (const option of category.options) {
            if (!option.value) {
                continue;
            }
            const matches = option.dataset.course === course.value;
            option.hidden = !matches;
            option.disabled = !matches;
            if (matches) {
                available.push(option);
            }
        }

        const selected = category.selectedOptions[0];
        if (selected && selected.disabled) {
            category.value = "";
        }
        // Pick it for you if there's only one
        if (!category.value && available.length === 1) {
            category.value = available[0].value;
        }
    }

    course.addEventListener("change", syncCategories);
    syncCategories();
})();
