(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const status = $('releaseStatus');
  const summary = $('releaseSummary');
  const version = $('releaseVersion');
  const date = $('releaseDate');
  const download = $('apkDownload');
  const install = $('installPwa');
  const installHelp = $('installHelp');

  const setStatus = (message, error = false) => {
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', error);
  };

  function isOfficialApkUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' &&
        url.hostname === 'github.com' &&
        url.pathname.startsWith('/motion-effect/Motion-effect-android/releases/download/') &&
        url.pathname.toLowerCase().endsWith('.apk');
    } catch {
      return false;
    }
  }

  function formatDate(value) {
    if (!value) return 'Belum dirilis';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'Belum dirilis';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric'
    }).format(parsed);
  }

  function showWebFallback() {
    if (summary) summary.textContent = 'APK Android belum tersedia. Kamu tetap bisa mulai menggunakan Web Studio.';
    if (download) {
      download.removeAttribute('download');
      download.href = './app.html';
      download.textContent = 'Open Web Studio ↗';
    }
  }

  async function loadAndroidRelease() {
    try {
      const response = await fetch('./latest.json', {
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Release metadata unavailable');

      const release = await response.json();
      if (version) version.textContent = 'Versi: ' + (release.version || 'belum tersedia');
      if (date) date.textContent = 'Update: ' + formatDate(release.publishedAt);

      if (release.available === true && isOfficialApkUrl(release.apkUrl)) {
        if (summary) summary.textContent = 'Versi Android terbaru siap diunduh dan dipasang.';
        if (download) {
          download.href = release.apkUrl;
          download.textContent = '↓ Download APK';
          download.setAttribute('download', release.apkName || 'Motion-Effect.apk');
          download.setAttribute('rel', 'noopener noreferrer');
        }
        const size = release.apkSize
          ? (release.apkSize / 1048576).toFixed(1) + ' MB'
          : 'Ukuran file tidak diketahui';
        setStatus((release.apkName || 'Motion Effect APK') + ' · ' + size);
      } else {
        showWebFallback();
        setStatus('APK Android belum dipublikasikan. Link download akan aktif setelah rilis tersedia.');
      }
    } catch (error) {
      console.warn('Motion Effect Android release check failed:', error);
      if (version) version.textContent = 'Versi: tidak tersedia';
      if (date) date.textContent = 'Update: —';
      showWebFallback();
      setStatus('Gagal memeriksa versi Android. Web Studio tetap bisa digunakan.', true);
    }
  }

  if (install) {
    install.addEventListener('click', async () => {
      if (window.PWA && typeof window.PWA.install === 'function') {
        const installed = await window.PWA.install();
        if (installHelp) {
          installHelp.textContent = installed
            ? 'Permintaan pemasangan diterima. Ikuti petunjuk browser.'
            : 'Buka menu browser lalu pilih Install app atau Tambahkan ke layar utama.';
        }
      } else if (installHelp) {
        installHelp.textContent = 'Buka menu browser lalu pilih Install app atau Tambahkan ke layar utama.';
      }
    });
  }

  loadAndroidRelease();
})();