(() => {
  let installPrompt = null;

  function updateInstallButtons(visible) {
    document.querySelectorAll('[data-pwa-install]').forEach(button => {
      button.hidden = !visible;
    });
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

  window.PWA = { install };

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(error => {
        console.error('Motion Effect service worker registration failed.', error);
      });
    });
  }
})();
