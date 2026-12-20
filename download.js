(() => {
  'use strict';

  const UPDATE_MANIFEST = './latest.json';
  const $ = id => document.getElementById(id);
  const status = $('releaseStatus');
  const summary = $('releaseSummary');
  const version = $('releaseVersion');
  const date = $('releaseDate');
  const download = $('apkDownload');
  const install = $('installPwa');
  const installHelp = $('installHelp');

  function setStatus(message, isError = false) {
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  function isOfficialApkUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' &&
        url.hostname === 'github.com' &&
        url.pathname.startsWith('/motion-effect/Motion-effect-android/releases/download/');
    } catch (_) {
      return false;
    }
  }

  function formatDate(value) {
    if (!value) return '—';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '—';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric'
    }).format(parsed);
  }

  async function loadLatestRelease() {
    try {
      const response = await fetch(UPDATE_MANIFEST, {
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Update manifest unavailable');

      const release = await response.json();
      version.textContent = 'Versi: ' + (release.version || 'belum dirilis');
      date.textContent = 'Update: ' + formatDate(release.publishedAt);

      if (release.available && isOfficialApkUrl(release.apkUrl)) {
        summary.textContent = 'Motion Effect Android versi terbaru sudah tersedia.';
        download.href = release.apkUrl;
        download.textContent = '↓ Download APK';
        download.setAttribute('download', release.apkName || 'Motion-Effect.apk');
        setStatus((release.apkName || 'APK Android') + ' · ' +
          (release.apkSize ? (release.apkSize / 1048576).toFixed(1) + ' MB' : 'siap diunduh'));
      } else {
        summary.textContent = 'APK Android belum tersedia. Kamu tetap bisa menggunakan versi web.';
        download.removeAttribute('download');
        download.href = './app.html';
        download.textContent = 'Buka versi web ↗';
        setStatus('Versi Android akan muncul otomatis setelah rilis APK dipublikasikan.');
      }
    } catch (error) {
      console.warn('Motion Effect update metadata unavailable:', error);
      summary.textContent = 'Informasi versi belum dapat dimuat saat ini.';
      version.textContent = 'Versi: tidak tersedia';
      date.textContent = 'Update: —';
      download.href = './app.html';
      download.textContent = 'Buka versi web ↗';
      setStatus('Tidak dapat memeriksa informasi versi. Versi web tetap bisa digunakan.', true);
    }
  }

  if (install) {
    install.addEventListener('click', async () => {
      if (window.PWA && typeof window.PWA.install === 'function') {
        const installed = await window.PWA.install();
        installHelp.textContent = installed
          ? 'Permintaan pemasangan diterima. Ikuti petunjuk dari browser.'
          : 'Buka menu Chrome (⋮), lalu pilih “Install app” atau “Tambahkan ke layar utama”.';
      } else {
        installHelp.textContent = 'Buka halaman ini melalui Chrome Android, lalu pilih menu (⋮) → “Install app” atau “Tambahkan ke layar utama”.';
      }
    });
  }

  loadLatestRelease();
})();