// Development only. Loaded by preview-ui.mjs or the browser QA script, never public/.
(() => {
  let overlay;
  const toggle = () => {
    if (overlay) { overlay.remove();overlay=null;return; }
    overlay=document.createElement('div');
    overlay.id='pmc-grid-overlay';overlay.setAttribute('aria-hidden','true');overlay.inert=true;
    overlay.style.cssText='position:fixed;inset:0 var(--grid-margin);z-index:9999;pointer-events:none;display:grid;grid-template-columns:repeat(var(--grid-columns),minmax(0,1fr));gap:var(--grid-gap)';
    const count=Number(window.getComputedStyle(document.documentElement).getPropertyValue('--grid-columns'));
    for(let i=0;i<count;i++){const column=document.createElement('div');column.style.cssText='background:rgba(4,120,87,.09);border-inline:1px solid rgba(4,120,87,.45)';overlay.append(column)}
    document.body.append(overlay);
  };
  window.addEventListener('keydown',event=>{
    if(event.key.toLowerCase()!=='g'||event.altKey||event.ctrlKey||event.metaKey||event.repeat||event.target.closest?.('input,textarea,select,button,[contenteditable]:not([contenteditable="false"])'))return;
    toggle();
  });
  window.addEventListener('resize',()=>{if(overlay){overlay.remove();overlay=null;toggle()}});
})();
