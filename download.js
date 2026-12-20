(() => {
  'use strict';

  const $ = id => document.getElementById(id);

  function isOfficialApkUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' &&
        url.hostname === 'github.com' &&
        url.pathname.startsWith('/motion-effect/Motion-effect-android/releases/download/') &&
        url.pathname.toLowerCase().endsWith('.apk');
    } catch { return false; }
  }

  function isOfficialWindowsUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' &&
        url.hostname === 'github.com' &&
        url.pathname.startsWith('/motion-effect/Motion-effect-windows/releases/download/') &&
        /\.(exe|msi|zip)$/i.test(url.pathname);
    } catch { return false; }
  }

  function formatDate(value) {
    if (!value) return 'RELEASE DATE —';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'RELEASE DATE —';
    return 'RELEASE ' + new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric'
    }).format(date).toUpperCase();
  }

  function disableDownload(id, label) {
    const link = $(id);
    if (!link) return;
    link.href = '#download';
    link.textContent = label;
    link.setAttribute('aria-disabled', 'true');
    link.setAttribute('tabindex', '-1');
    link.removeAttribute('download');
  }

  function enableDownload(id, url, label, filename) {
    const link = $(id);
    if (!link) return;
    link.href = url;
    link.textContent = label;
    link.removeAttribute('aria-disabled');
    link.removeAttribute('tabindex');
    link.setAttribute('rel', 'noopener noreferrer');
    if (filename) link.setAttribute('download', filename);
  }

  async function init() {
    const androidState = $('androidState');
    const androidStatus = $('androidStatus');
    const androidVersion = $('androidVersion');
    const androidDate = $('androidDate');

    try {
      const response = await fetch('./latest.json', {
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Metadata rilis tidak tersedia.');
      const release = await response.json();

      const androidReady = release.available === true && isOfficialApkUrl(release.apkUrl);
      const version = release.version || '0.0.0';

      if (androidReady) {
        if (androidState) androidState.textContent = 'AVAILABLE NOW';
        if (androidVersion) androidVersion.textContent = 'VERSION ' + version;
        if (androidDate) androidDate.textContent = formatDate(release.publishedAt);
        enableDownload('androidDownload', release.apkUrl, '↓ Download for Android', release.apkName || 'Motion-Effect.apk');
        if (androidStatus) {
          const size = release.apkSize ? ' · ' + (release.apkSize / 1048576).toFixed(1) + ' MB' : '';
          androidStatus.textContent = (release.apkName || 'Official Android APK') + size;
        }
      } else {
        if (androidState) androidState.textContent = 'COMING SOON';
        if (androidVersion) androidVersion.textContent = 'VERSION NOT RELEASED';
        if (androidDate) androidDate.textContent = 'RELEASE DATE —';
        disableDownload('androidDownload', 'Android version coming soon');
        if (androidStatus) androidStatus.textContent = release.notes || 'APK Android belum dipublikasikan.';
      }

      const windowsUrl = release.windowsUrl || release.windows?.url;
      const windowsReady = release.windowsAvailable === true && isOfficialWindowsUrl(windowsUrl);
      if (windowsReady) {
        if ($('windowsState')) $('windowsState').textContent = 'AVAILABLE NOW';
        enableDownload('windowsDownload', windowsUrl, '↓ Download for Windows', release.windowsName || 'Motion-Effect-Setup.exe');
        if ($('windowsStatus')) $('windowsStatus').textContent = release.windowsName || 'Official Windows installer';
      } else {
        if ($('windowsState')) $('windowsState').textContent = 'IN DEVELOPMENT';
        disableDownload('windowsDownload', 'Windows version coming soon');
        if ($('windowsStatus')) $('windowsStatus').textContent = 'Installer Windows belum dipublikasikan.';
      }
    } catch (error) {
      console.warn('Motion Effect release check failed:', error);
      if (androidState) androidState.textContent = 'RELEASE CHECK UNAVAILABLE';
      if (androidStatus) androidStatus.textContent = 'Tidak dapat memeriksa rilis. Coba muat ulang halaman.';
      disableDownload('androidDownload', 'Release unavailable');
      disableDownload('windowsDownload', 'Coming soon');
    }
  }

  init();
})();