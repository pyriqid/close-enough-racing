(() => {
  'use strict';
  const ui = window.closeEnoughUI;
  let started = false;
  const startError = 'The game files could not load. Check your connection and try again.';
  window.playCloseEnough = async () => {
    if (started) return;
    started = true;
    if (location.protocol === 'file:') throw new Error('Open the game on its website to play in a browser.');
    if (!window.WebAssembly || !window.WebGL2RenderingContext) {
      throw new Error('This game needs WebGL 2 and WebAssembly. Try a recent desktop browser with hardware acceleration enabled.');
    }
    const canvas = document.getElementById('unity-canvas');
    const prefix = 'Build/Player';
    // Limit the WebGL drawing buffer without changing the CSS size or touch area.
    const mode = document.getElementById('graphics').value;
    const width = canvas.clientWidth || 1280;
    const display = window.devicePixelRatio || 1;
    const pixelRatio = mode === 'sharp' ? Math.min(display, 1.5)
      : mode === 'fast' ? Math.min(display, 0.75, 1280 / width)
      : Math.min(display, 1, 1600 / width);
    const config = {
      fullscreenElementID: 'player',
      dataUrl: prefix + '.data.unityweb?v=cycles1',
      frameworkUrl: prefix + '.framework.js.unityweb?v=cycles1',
      codeUrl: prefix + '.wasm.unityweb?v=cycles1',
      streamingAssetsUrl: 'StreamingAssets',
      companyName: 'Close Enough',
      productName: 'Close Enough',
      productVersion: '0.1.0',
      devicePixelRatio: pixelRatio,
      showBanner(message, type) {
        if (type === 'error') {
          console.error(message);
          ui.error(startError);
        } else console.warn(message);
      },
      errorHandler(message, file, line) {
        console.error(message, file, line);
        ui.error('The game stopped. Try closing other tabs and restarting the race.');
        return true;
      }
    };
    ui.progress(0, 'Loading the game');
    await new Promise((resolve, reject) => {
      const loader = document.createElement('script');
      loader.onload = resolve;
      loader.onerror = () => reject(new Error(startError));
      loader.src = prefix + '.loader.js?v=cycles1';
      document.head.append(loader);
    });
    try {
      await window.createUnityInstance(canvas, config, value => {
        ui.progress(Math.min(.99, value), value >= .9 ? 'Starting the engine' : 'Loading the game');
      });
      ui.ready();
    } catch (err) {
      console.error(err);
      if (/webgl|graphics context/i.test(String(err))) throw new Error('WebGL is unavailable. Try a recent desktop browser with hardware acceleration enabled.');
      throw new Error(startError);
    }
  };
})();
