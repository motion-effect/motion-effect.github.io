(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const primary = $('primaryDownload');
  const primaryStatus = $('primaryStatus');
  const intro = $('downloadIntro');
  const detected = $('detectedPlatform');
  const mainVersion = $('mainVersion');
  const androidMeta = $('androidOptionMeta');
  const androidOption = $('androidOptionDownload');
  const toggle = $('otherVersions');
  const panel = $('otherVersionsPanel');
  const install = $('installPwa');
  const installHelp = $('installHelp');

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

  function getPlatform() {
    const ua = navigator.userAgent || '';
    if (/android/i.test(ua)) return 'android';
    if (/windows/i.test(ua)) return 'windows';
    return 'web';
  }

  function setUnavailableLink(link, label) {
    if (!link) return;
    link.removeAttribute('download');
    link.href = './app.html';
    link.textContent = label;
    link.setAttribute('aria-disabled', 'true');
    link.setAttribute('tabindex', '-1');
  }

  function setAvailableLink(link, url, label, filename) {
    if (!link) return;
    link.href = url;
    link.textContent = label;
    link.removeAttribute('aria-disabled');
    link.removeAttribute('tabindex');
    link.setAttribute('rel', 'noopener noreferrer');
    if (filename) link.setAttribute('download', filename);
  }

  function formatDate(value) {
    if (!value) return 'Belum dirilis';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'Belum dirilis';
    return new Intl.DateTimeFormat('id-ID', {day:'numeric',month:'short',year:'numeric'}).format(parsed);
  }

  async function initDownloads() {
    const platform = getPlatform();
    if (detected) detected.textContent = platform === 'android' ? 'ANDROID DEVICE' : platform === 'windows' ? 'WINDOWS DEVICE' : 'WEB / OTHER DEVICE';

    let release = {};
    try {
      const response = await fetch('./latest.json', {cache:'no-store',headers:{Accept:'application/json'}});
      if (!response.ok) throw new Error('Android release metadata unavailable');
      release = await response.json();
    } catch (error) {
      console.warn('Motion Effect release check failed:', error);
    }

    const androidReady = release.available === true && isOfficialApkUrl(release.apkUrl);
    const windowsUrl = release.windowsUrl || release.windows?.url;
    const windowsReady = release.windowsAvailable === true && isOfficialWindowsUrl(windowsUrl);
    const version = release.version || 'belum tersedia';
    if (mainVersion) mainVersion.textContent = 'ANDROID VERSION ' + version;
    if (androidMeta) androidMeta.textContent = 'APK · ' + (androidReady ? 'v' + version + ' · ' + formatDate(release.publishedAt) : 'Belum dipublikasikan');

    if (androidReady) {
      setAvailableLink(androidOption, release.apkUrl, 'Download ↓', release.apkName || 'Motion-Effect.apk');
    } else {
      setUnavailableLink(androidOption, 'Coming soon');
    }

    if (platform === 'android') {
      if (intro) intro.textContent = 'Versi Android dipilih otomatis untuk perangkat ini.';
      if (androidReady) {
        setAvailableLink(primary, release.apkUrl, '↓ Download for Android', release.apkName || 'Motion-Effect.apk');
        if (primaryStatus) primaryStatus.textContent = (release.apkName || 'Motion Effect APK') + ' · ' + (release.apkSize ? (release.apkSize / 1048576).toFixed(1) + ' MB' : 'Ukuran file tidak diketahui');
      } else {
        setUnavailableLink(primary, 'Android version — coming soon');
        if (primaryStatus) primaryStatus.textContent = 'APK Android akan tersedia setelah rilis resmi dipublikasikan.';
      }
    } else if (platform === 'windows') {
      if (intro) intro.textContent = 'Versi Windows akan dipilih otomatis untuk perangkat ini.';
      if (windowsReady) {
        setAvailableLink(primary, windowsUrl, '↓ Download for Windows', release.windowsName || 'Motion-Effect-Setup.exe');
        if (primaryStatus) primaryStatus.textContent = (release.windowsName || 'Motion Effect Installer') + (release.windowsSize ? ' · ' + (release.windowsSize / 1048576).toFixed(1) + ' MB' : '');
      } else {
        setUnavailableLink(primary, 'Windows version — coming soon');
        if (primaryStatus) primaryStatus.textContent = 'Installer Windows belum dipublikasikan.';
      }
    } else {
      if (intro) intro.textContent = 'Gunakan Web Studio sekarang, atau pilih versi perangkat dari daftar unduhan.';
      setAvailableLink(primary, './app.html', 'Open Web Studio ↗');
      if (primaryStatus) primaryStatus.textContent = 'Tidak ada installer khusus untuk platform browser ini.';
    }
  }

  if (toggle && panel) {
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      panel.hidden = expanded;
    });
  }

  if (install) {
    install.addEventListener('click', async () => {
      if (window.PWA && typeof window.PWA.install === 'function') {
        const installed = await window.PWA.install();
        if (installHelp) installHelp.textContent = installed
          ? 'Permintaan pemasangan diterima. Ikuti petunjuk browser.'
          : 'Buka menu browser lalu pilih Install app atau Tambahkan ke layar utama.';
      } else if (installHelp) {
        installHelp.textContent = 'Buka menu browser lalu pilih Install app atau Tambahkan ke layar utama.';
      }
    });
  }

  initDownloads();
})();
