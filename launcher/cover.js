"use strict";
const panels = document.querySelectorAll("dialog");
for (const panel of panels) {
  panel.addEventListener("click", e => {
    const r = panel.getBoundingClientRect();
    if (e.target === panel && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) panel.close();
  });
}
for (const button of document.querySelectorAll("[data-open]")) {
  const panel=document.getElementById(button.dataset.open);
  button.setAttribute("aria-haspopup","dialog");
  button.setAttribute("aria-controls",panel.id);
  button.addEventListener("click",()=>panel.showModal());
}
const share=document.getElementById("share"), field=document.getElementById("fallback"), feedback=document.getElementById("copied");
field.value="https://pyriqid.github.io/close-enough-racing/?v=grid";
const showShare=() => {
  feedback.textContent="";
  share.showModal();
};
document.getElementById("copy").addEventListener("click",async()=>{
  if(navigator.share && matchMedia("(pointer:coarse)").matches){
    try {await navigator.share({title:"Crumbdown",url:field.value});return}
    catch(error){if(error.name==="AbortError")return}
  }
  showShare();
});
field.addEventListener("click",()=>field.select());
document.getElementById("copy-field").addEventListener("click",async()=>{
  try { await navigator.clipboard.writeText(field.value);feedback.textContent="Link copied."; }
  catch { field.focus();field.select();feedback.textContent="Select Copy to save the link."; }
});
for (const [key,os] of [["mac","Mac"],["win","Windows"]]) {
  const note = document.getElementById(key+"-status");
  const link = document.getElementById(key+"-download");
  const confirm = () => {
    note.hidden = false;
    note.textContent = "Check your downloads for Crumbdown-"+os+".zip.";
  };
  link.addEventListener("click",confirm);
  if (key==="mac") document.getElementById("mac-alternate").addEventListener("click",confirm);
  link.closest("dialog").addEventListener("close",()=>{note.hidden=true;});
}
