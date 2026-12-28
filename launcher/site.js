(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const player = get('player');
  const loading = get('loading');
  const canvas = get('unity-canvas');
  const fullscreen = get('fullscreen');
  const loadingText = get('load-title').textContent;
  const play = get('play');
  const graphics = get('graphics');
  try {
    const saved = localStorage.getItem('close-enough-graphics');
    if (['balanced', 'fast', 'sharp'].includes(saved)) graphics.value = saved;
  } catch { /* Browsers may disable storage. */ }
  graphics.onchange = () => {
    try { localStorage.setItem('close-enough-graphics', graphics.value); } catch {}
  };

  // Leave the actual transfer to the browser. A link does not report completion.
  const macStatus = get('mac-status');
  let downloadReset;
  function showDownload(event) {
    const primary = event.currentTarget.id === 'mac-download';
    get('mac-title').textContent = primary ? 'Download requested' : 'Download for Mac';
    macStatus.textContent = primary
      ? 'Check your browser’s downloads for Close-Enough-Mac.zip. It may take a moment. If nothing appears, try GitHub below.'
      : 'Check your downloads for Close-Enough-Mac.zip. If GitHub is blocked, use Download for Mac above.';
    clearTimeout(downloadReset);
    downloadReset = setTimeout(() => {
      get('mac-title').textContent = 'Download for Mac';
    }, 30000);
  }
  get('mac-download').addEventListener('click', showDownload);
  get('mac-alternate').addEventListener('click', showDownload);
  const instructions = get('instructions');
  const pages = instructions.querySelectorAll('.guide-pages button');
  function showGuidePage(selected) {
    for (const button of pages) {
      button.setAttribute('aria-pressed', String(button === selected));
      get(button.getAttribute('aria-controls')).hidden = button !== selected;
    }
    instructions.scrollTop = 0;
  }
  for (const button of pages) button.onclick = () => showGuidePage(button);
  get('guide').onclick = () => {
    showGuidePage(pages[0]);
    instructions.showModal();
  };
  instructions.onclick = event => {
    if (event.target !== instructions) return;
    const rect = instructions.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) instructions.close();
  };

  const ui = window.closeEnoughUI = {
    show() {
      get('launch').hidden = true;
      player.hidden = false;
      loading.hidden = false;
      get('error').hidden = get('retry').hidden = true;
      get('progress').hidden = get('percent').hidden = false;
      canvas.tabIndex = -1;
      ui.progress(0, loadingText);
      get('back').focus();
    },
    progress(value, label) {
      if (get('error').hidden === false) return;
      const portion = Math.max(0, Math.min(1, Number(value) || 0));
      get('progress').value = portion;
      get('percent').textContent = Math.floor(portion * 100) + '%';
      if (label) get('load-title').textContent = label;
    },
    ready() {
      loading.hidden = true;
      canvas.tabIndex = 0;
      canvas.focus();
    },
    error(message) {
      loading.hidden = false;
      get('progress').hidden = get('percent').hidden = true;
      get('load-title').textContent = 'The game couldn’t start';
      get('error').textContent = message?.message || message || 'Check your connection and try again.';
      get('error').hidden = get('retry').hidden = false;
      get('retry').focus();
    },
    hide() {
      if (document.fullscreenElement === player) document.exitFullscreen().catch(() => {});
      player.hidden = true;
      get('launch').hidden = false;
      play.focus({preventScroll:true});
    }
  };

  play.onclick = async () => {
    if (!player.hidden) return;
    ui.show();
    try {
      if (typeof window.playCloseEnough !== 'function') {
        throw new Error('The game loader is unavailable. Check your connection and try again.');
      }
      await window.playCloseEnough();
    } catch (error) {
      ui.error(error);
    }
  };
  get('back').onclick = async () => {
    if (typeof window.stopCloseEnough !== 'function') return location.reload();
    try {
      await window.stopCloseEnough();
      ui.hide();
    } catch {
      location.reload();
    }
  };
  get('retry').onclick = () => {
    history.replaceState(history.state, '', '#retry');
    location.reload();
  };
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await player.requestFullscreen();
      if (loading.hidden) canvas.focus();
    } catch {
      fullscreen.textContent = 'Fullscreen unavailable';
    }
  };
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
  });
  if (location.hash === '#retry') {
    history.replaceState(history.state, '', location.pathname + location.search);
    window.addEventListener('DOMContentLoaded', () => play.click(), {once:true});
  }
})();
