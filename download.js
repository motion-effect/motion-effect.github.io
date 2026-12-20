(() => {
  'use strict';

  const RELEASE_API = 'https://api.github.com/repos/motion-effect/Motion-effect-android/releases/latest';
  const RELEASES_PAGE = 'https://github.com/motion-effect/Motion-effect-android/releases';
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

  function formatDate(value) {
    if (!value) return '—';
    const dateValue = new Date(value);
    if (Number.isNaN(dateValue.getTime())) return '—';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric'
    }).format(dateValue);
  }

  async function loadLatestRelease() {
    try {
      const response = await fetch(RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store'
      });

      if (response.status === 404) {
        summary.textContent = 'Belum ada APK native yang dipublikasikan. Kamu tetap bisa memakai versi web.';
        version.textContent = 'Versi: belum dirilis';
        date.textContent = 'Update: —';
        download.textContent = 'Lihat halaman rilis ↗';
        download.href = RELEASES_PAGE;
        setStatus('APK Android akan muncul otomatis di sini setelah rilis GitHub pertama diterbitkan.');
        return;
      }

      if (!response.ok) throw new Error('GitHub API returned ' + response.status);

      const release = await response.json();
      const apk = (release.assets || []).find(asset =>
        asset.name && asset.name.toLowerCase().endsWith('.apk') && asset.browser_download_url
      );

      version.textContent = 'Versi: ' + (release.tag_name || release.name || 'terbaru');
      date.textContent = 'Update: ' + formatDate(release.published_at);

      if (apk) {
        summary.textContent = release.name || 'Versi Android terbaru Motion Effect tersedia.';
        download.href = apk.browser_download_url;
        download.textContent = '↓ Download APK';
        download.setAttribute('download', apk.name);
        setStatus(apk.name + ' · ' + (apk.size ? (apk.size / 1048576).toFixed(1) + ' MB' : 'ukuran tidak diketahui'));
      } else {
        summary.textContent = release.name || 'Rilis terbaru ditemukan, tetapi belum menyertakan file APK.';
        download.href = release.html_url || RELEASES_PAGE;
        download.textContent = 'Lihat detail rilis ↗';
        setStatus('Rilis GitHub belum memiliki lampiran .apk. Gunakan versi web sementara.');
      }
    } catch (error) {
      console.warn('Motion Effect release lookup failed:', error);
      summary.textContent = 'Informasi versi belum dapat dimuat saat ini.';
      version.textContent = 'Versi: tidak tersedia';
      date.textContent = 'Update: —';
      download.href = RELEASES_PAGE;
      download.textContent = 'Buka GitHub Releases ↗';
      setStatus('Gagal memeriksa rilis. Kamu masih bisa membuka halaman GitHub Releases.', true);
    }
  }

  if (install) {
    install.addEventListener('click', async () => {
      if (window.PWA && typeof window.PWA.install === 'function') {
        const installed = await window.PWA.install();
        installHelp.textContent = installed
          ? 'Permintaan pemasangan diterima. Ikuti petunjuk dari browser.'
          : 'Jika tombol pemasangan tidak muncul: buka menu Chrome (⋮), lalu pilih “Install app” atau “Tambahkan ke layar utama”.';
      } else {
        installHelp.textContent = 'Buka halaman ini melalui Chrome Android, lalu pilih menu (⋮) → “Install app” atau “Tambahkan ke layar utama”.';
      }
    });
  }

  loadLatestRelease();
})();