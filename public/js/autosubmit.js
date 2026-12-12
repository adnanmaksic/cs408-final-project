// Submits the form when a [data-autosubmit] dropdown changes
for (const select of document.querySelectorAll("[data-autosubmit]")) {
    select.addEventListener("change", () => select.form.submit());
}
