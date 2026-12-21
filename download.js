(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const APK_REPO = 'motion-effect/Motion-effect-android';
  const WIN_REPO = 'motion-effect/Motion-effect-windows';
  const date = value => {
    if (!value) return 'Tanggal tidak tersedia';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? 'Tanggal tidak tersedia' :
      new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric'}).format(d);
  };
  const size = value => {
    if (!Number.isFinite(value) || value <= 0) return '';
    return (value / 1048576).toFixed(2) + ' MB';
  };
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
  async function releases(repo) {
    const response = await fetch('https://api.github.com/repos/' + repo + '/releases?per_page=30', {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' }
    });
    if (!response.ok) throw new Error('GitHub Releases tidak dapat dimuat (' + response.status + ')');
    return response.json();
  }
  function renderAndroid(items) {
    const host = $('androidVersions');
    if (!host) return;
    const rows = [];
    for (const release of items) {
      if (!release || release.draft || release.prerelease) continue;
      const assets = (release.assets || []).filter(asset =>
        asset && asset.name && /\.apk$/i.test(asset.name) &&
        typeof asset.browser_download_url === 'string' &&
        asset.browser_download_url.startsWith('https://github.com/' + APK_REPO + '/releases/download/')
      );
      for (const asset of assets) rows.push({release,asset});
    }
    if (!rows.length) {
      host.innerHTML = '<div class="empty-state">Belum ada APK Android yang dipublikasikan.</div>';
      if ($('androidState')) $('androidState').textContent = 'NOT RELEASED';
      return;
    }
    host.innerHTML = rows.map(({release,asset}) => {
      const version = release.tag_name || release.name || 'Release';
      const detail = [date(release.published_at), asset.name, size(asset.size)].filter(Boolean).join(' · ');
      return '<div class="version-row"><div><b>' + escapeHTML(release.name || version) +
        '</b><small>' + escapeHTML(detail) + '</small></div><a class="btn primary small" href="' +
        escapeHTML(asset.browser_download_url) + '" target="_blank" rel="noopener noreferrer">↓ Download</a></div>';
    }).join('');
    if ($('androidState')) $('androidState').textContent = 'RELEASES AVAILABLE';
  }
  function renderWindows(items) {
    const host = $('windowsVersions');
    if (!host) return;
    const rows = [];
    for (const release of items) {
      if (!release || release.draft || release.prerelease) continue;
      for (const asset of (release.assets || [])) {
        if (asset && /\.(exe|msi|zip)$/i.test(asset.name || '') &&
            typeof asset.browser_download_url === 'string' &&
            asset.browser_download_url.startsWith('https://github.com/' + WIN_REPO + '/releases/download/')) {
          rows.push({release,asset});
        }
      }
    }
    if (!rows.length) {
      host.innerHTML = '<div class="empty-state">Versi Windows belum dipublikasikan.</div>';
      if ($('windowsState')) $('windowsState').textContent = 'IN DEVELOPMENT';
      return;
    }
    host.innerHTML = rows.map(({release,asset}) =>
      '<div class="version-row"><div><b>' + escapeHTML(release.name || release.tag_name || 'Release') +
      '</b><small>' + escapeHTML([date(release.published_at),asset.name,size(asset.size)].filter(Boolean).join(' · ')) +
      '</small></div><a class="btn primary small" href="' + escapeHTML(asset.browser_download_url) +
      '" target="_blank" rel="noopener noreferrer">↓ Download</a></div>'
    ).join('');
    if ($('windowsState')) $('windowsState').textContent = 'RELEASES AVAILABLE';
  }
  async function init() {
    try {
      const [android, windows] = await Promise.all([releases(APK_REPO), releases(WIN_REPO)]);
      renderAndroid(android);
      renderWindows(windows);
    } catch (error) {
      console.warn('Release history unavailable', error);
      if ($('androidVersions')) $('androidVersions').innerHTML =
        '<div class="empty-state">Gagal memuat rilis dari GitHub. Coba muat ulang halaman.</div>';
      if ($('windowsVersions')) $('windowsVersions').innerHTML =
        '<div class="empty-state">Data rilis Windows belum tersedia.</div>';
      if ($('androidState')) $('androidState').textContent = 'UNAVAILABLE';
    }
  }
  init();
})();