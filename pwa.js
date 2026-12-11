(() => {
  let installPrompt = null;
  let waitingWorker = null;

  function updateInstallButtons(visible) {
    document.querySelectorAll('[data-pwa-install]').forEach(button => {
      button.hidden = !visible;
    });
  }

  function updateButtons(visible) {
    document.querySelectorAll('[data-pwa-update]').forEach(button => {
      button.hidden = !visible;
    });
  }

  async function update() {
    if (!waitingWorker) return false;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    waitingWorker = null;
    updateButtons(false);
    return true;
  }

  async function install() {
    if (!installPrompt) return false;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    updateInstallButtons(false);
    return choice.outcome === 'accepted';
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    updateInstallButtons(true);
  });

  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    updateInstallButtons(false);
  });

  window.PWA = { install, update };

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js')
        .then(registration => {
          const trackWaiting = worker => {
            waitingWorker = worker;
            updateButtons(true);
          };

          if (registration.waiting) trackWaiting(registration.waiting);
          registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            if (!worker) return;
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                trackWaiting(worker);
              }
            });
          });
        })
        .catch(error => {
          console.error('Motion Effect service worker registration failed.', error);
        });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });
    });
  }
})();
