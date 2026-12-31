"use strict";
for (const control of document.querySelectorAll("[data-open]")) {
  const panel = document.getElementById(control.dataset.open);
  control.setAttribute("aria-haspopup", "dialog");
  control.setAttribute("aria-controls", panel.id);
  control.addEventListener("click", () => panel.showModal());
  panel.addEventListener("click", e => {
    const r = panel.getBoundingClientRect();
    if (e.target === panel && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) panel.close();
  });
}
const copy = document.getElementById("copy");
copy.addEventListener("click", async () => {
  const note = document.getElementById("phone-note");
  const field = document.getElementById("fallback");
  const url = new URL("./",location.href);
  if (url.protocol === "file:" || ["localhost","127.0.0.1","[::1]"].includes(url.hostname)) {
    note.textContent = "This test link works only on this computer.";
    return;
  }
  field.hidden = true;
  try {
    await navigator.clipboard.writeText(url.href);
    note.textContent = "Link copied. Open it in a desktop browser.";
  } catch {
    field.value = url.href;
    field.hidden = false;
    field.focus();
    field.select();
    note.textContent = "Copy this link to play on desktop.";
  }
});

for (const id of ["mac-download","mac-alternate"]) {
  document.getElementById(id).addEventListener("click", () => {
    const note = document.getElementById("mac-status");
    note.hidden = false;
    note.textContent = "Check your downloads for Crumbdown-Mac.zip. If it doesn’t start, try the other link.";
  });
}
