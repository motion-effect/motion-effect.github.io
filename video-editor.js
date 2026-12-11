(() => {
  const root = document.getElementById('editor');
  const DB_NAME = 'MotionEffectEditor';
  const DB_VERSION = 1;
  const HISTORY_LIMIT = 50;
  const t = (message, values) => window.MotionI18n
    ? window.MotionI18n.t(message, values)
    : message;
  const assets = new Map();
  const media = new Map();
  const imageCache = new Map();
  const mediaThumbnailCache = new Map();
  const mediaThumbnailLoading = new Map();
  const audioNodes = new Map();
  let project = null;
  let clips = [];
  let selectedId = null;
  let currentTime = 0;
  let playing = false;
  let exporting = false;
  let frameHandle = 0;
  let frameBusy = false;
  let playbackAnchor = 0;
  let timeAnchor = 0;
  let audioContext = null;
  let dragDepth = 0;
  let mediaSession = 0;
  let activeMediaFilter = 'all';
  let recordDestination = null;
  let recorder = null;
  let exportChunks = [];
  let activeDrag = null;
  let pixelsPerSecond = 80;
  let fieldSnapshot = null;
  const undoStack = [];
  const redoStack = [];
  const mediaFilterLabels = { all: 'All media', video: 'Video', image: 'Images', audio: 'Audio' };
  let listenersAttached = false;

  const esc = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const makeId = () => `clip_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const notify = message => {
    const translated = t(message);
    if (typeof window.notify === 'function') window.notify(translated);
    else console.info(translated);
  };
  const getProjects = () => {
    try {
      const value = JSON.parse(localStorage.getItem('me_projects') || '[]');
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error('Could not read saved projects.', error);
      return [];
    }
  };
  const projectDuration = () => Math.max(0, ...clips.map(clip => clip.start + clip.duration));
  const timelineWidth = () => Math.max(10, Math.ceil(projectDuration())) * pixelsPerSecond;
  const snapshotClips = () => JSON.stringify(clips);
  const formatTime = seconds => {
    const safe = Math.max(0, Number(seconds) || 0);
    const minutes = Math.floor(safe / 60);
    return `${String(minutes).padStart(2, '0')}:${(safe % 60).toFixed(2).padStart(5, '0')}`;
  };

  const openDatabase = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('assets')) {
        const store = db.createObjectStore('assets', { keyPath: 'id' });
        store.createIndex('projectId', 'projectId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open media storage.'));
  });
  const dbReady = openDatabase();
  const dbRequest = async (mode, action) => {
    const db = await dbReady;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('assets', mode);
      const request = action(transaction.objectStore('assets'));
      let result;
      if (request) {
        request.onsuccess = () => { result = request.result; };
        request.onerror = () => reject(request.error || new Error('Media storage request failed.'));
      }
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error('Media storage transaction failed.'));
      transaction.onabort = () => reject(transaction.error || new Error('Media storage transaction was aborted.'));
    });
  };

  function buildEditor() {
    activeMediaFilter = 'all';
    root.innerHTML = `
      <header class="ve-top">
        <button class="btn ve-back" type="button" data-action="back">← ${t('Projects')}</button>
        <div class="ve-project-title" id="veProjectTitle"></div>
        <div class="ve-toolbar">
          <button class="btn ve-desktop-action" type="button" data-action="undo" id="veUndo" title="Undo · Ctrl+Z" aria-label="Undo">↶</button>
          <button class="btn ve-desktop-action" type="button" data-action="redo" id="veRedo" title="Redo · Ctrl+Shift+Z" aria-label="Redo">↷</button>
          <button class="btn ve-desktop-action" type="button" data-action="split" id="veSplit" title="Split at playhead · Ctrl+B">Split</button>
          <button class="btn ve-desktop-action" type="button" data-action="duplicate" id="veDuplicate" title="Duplicate clip · Ctrl+D">Duplicate</button>
          <button class="btn ve-optional" type="button" data-action="text">＋ Text</button>
          <button class="btn primary" type="button" data-action="export">Export</button>
        </div>
      </header>
      <div class="ve-workspace">
        <aside class="ve-media-panel" aria-label="${t('Media library')}">
          <div class="ve-media-head">
            <h3>${t('Media library')} <span id="veMediaCount">0</span></h3>
            <label class="btn ve-import" for="veImport">＋ ${t('Import')}</label>
            <input id="veImport" type="file" accept="video/*,image/*,audio/*" multiple hidden>
          </div>
          <div class="ve-media-controls">
            <div class="ve-filter-menu">
              <button class="ve-media-filter" id="veMediaFilterToggle" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="veMediaFilterOptions">
                <span id="veMediaFilterLabel">${t('All media')}</span><span aria-hidden="true">⌄</span>
              </button>
              <div class="ve-filter-options" id="veMediaFilterOptions" role="menu" aria-label="${t('Filter media')}" hidden>
                <button type="button" role="menuitemradio" data-media-filter="all" aria-checked="true">${t('All media')}</button>
                <button type="button" role="menuitemradio" data-media-filter="video" aria-checked="false">${t('Video')}</button>
                <button type="button" role="menuitemradio" data-media-filter="image" aria-checked="false">${t('Images')}</button>
                <button type="button" role="menuitemradio" data-media-filter="audio" aria-checked="false">${t('Audio')}</button>
              </div>
            </div>
            <input class="ve-media-search" id="veMediaSearch" type="search" placeholder="${t('Search media...')}" aria-label="${t('Search media...')}">
          </div>
          <div class="ve-media-list" id="veMediaList"></div>
          <div class="ve-drop-hint" aria-hidden="true">${t('Drop photos, videos, or audio here')}</div>
        </aside>
        <section class="ve-preview-panel" aria-label="Preview">
          <div class="ve-panel-head"><h3>${t('Preview')}</h3></div>
          <div class="ve-canvas-wrap"><canvas class="ve-canvas" id="vePreview"></canvas></div>
          <div class="ve-controls">
            <button class="btn" type="button" data-action="play" id="vePlay">▶ Play</button>
            <input id="veSeek" type="range" min="0" max="1" step="0.01" value="0" aria-label="Playhead">
            <span class="ve-time" id="veTime">00:00.00</span>
          </div>
          <div class="ve-status" id="veStatus" role="status"></div>
        </section>
        <aside class="ve-inspector">
          <div class="ve-inspector-head"><h3>Inspector</h3><button class="btn" type="button" data-action="delete-clip" id="veDeleteClip" hidden>Delete clip</button></div>
          <div class="ve-inspector-fields" id="veInspectorFields"><p class="ve-empty">Select a clip to edit its timing and properties.</p></div>
        </aside>
      </div>
      <section class="ve-timeline-panel" aria-label="Timeline">
        <div class="ve-timeline-head">
          <b>Timeline <span class="ve-duration" id="veDuration">00:00.00</span></b>
          <div class="ve-timeline-tools">
            <button type="button" data-action="zoom-out" aria-label="${t('Zoom out')}">−</button>
            <input id="veZoom" type="range" min="10" max="180" step="10" value="80" aria-label="${t('Timeline zoom')}">
            <button type="button" data-action="zoom-in" aria-label="${t('Zoom in')}">＋</button>
            <button type="button" class="ve-fit-timeline" data-action="zoom-fit" title="${t('Fit timeline')} (Ctrl+0)">${t('Fit')}</button>
            <span id="veZoomLabel">80 px/s</span>
          </div>
        </div>
        <div class="ve-timeline-scroll" id="veTimelineScroll">
          <div class="ve-timeline-canvas" id="veTimelineCanvas">
            <div class="ve-ruler" id="veRuler"></div>
            <div id="veTracks"></div>
            <div class="ve-playhead" id="vePlayhead"></div>
          </div>
        </div>
      </section>
    `;
    if (!listenersAttached) {
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
      root.addEventListener('input', onInput);
      root.addEventListener('focusin', onFieldFocus);
      root.addEventListener('pointerdown', onRootPointerDown);
      root.addEventListener('dragenter', onDragEnter);
      root.addEventListener('dragover', onDragOver);
      root.addEventListener('dragleave', onDragLeave);
      root.addEventListener('drop', onDrop);
      document.addEventListener('keydown', onKeyDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      listenersAttached = true;
    }
  }

  function setStatus(message) {
    const status = root.querySelector('#veStatus');
    if (status) status.textContent = t(message);
  }

  function dimensions() {
    const match = String(project && project.resolution || '1920x1080').match(/^(\d{2,5})x(\d{2,5})$/);
    const width = match ? Math.min(Number(match[1]), 4096) : 1920;
    const height = match ? Math.min(Number(match[2]), 4096) : 1080;
    const scale = Math.min(1, 960 / width, 540 / height);
    return { width, height, previewWidth: Math.max(1, Math.round(width * scale)), previewHeight: Math.max(1, Math.round(height * scale)) };
  }

  function configureCanvas() {
    const size = dimensions();
    const canvas = root.querySelector('#vePreview');
    canvas.width = size.previewWidth;
    canvas.height = size.previewHeight;
    canvas.style.aspectRatio = `${size.width} / ${size.height}`;
    canvas.style.background = '#08080e';
  }

  function saveProject() {
    if (!project) return;
    const projects = getProjects();
    const index = projects.findIndex(item => String(item.id) === String(project.id));
    if (index < 0) throw new Error('Project no longer exists.');
    project.editor = {
      version: 1,
      clips: clips.map(clip => ({ ...clip }))
    };
    projects[index] = project;
    localStorage.setItem('me_projects', JSON.stringify(projects));
    localStorage.setItem('me_last_project', String(project.id));
  }

  function rememberEdit(before) {
    if (before === snapshotClips()) return;
    undoStack.push(before);
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack.length = 0;
    refreshHistoryButtons();
  }

  function saveEdit(before, failureMessage) {
    try {
      saveProject();
    } catch (error) {
      clips = JSON.parse(before);
      if (!clips.some(clip => clip.id === selectedId)) selectedId = null;
      setStatus(`${failureMessage}: ${error.message}`);
      refreshTimeline();
      refreshInspector();
      return false;
    }
    rememberEdit(before);
    return true;
  }

  function refreshHistoryButtons() {
    const undo = root.querySelector('#veUndo');
    const redo = root.querySelector('#veRedo');
    const hasSelection = clips.some(clip => clip.id === selectedId);
    if (undo) undo.disabled = undoStack.length === 0;
    if (redo) redo.disabled = redoStack.length === 0;
    const split = root.querySelector('#veSplit');
    const duplicate = root.querySelector('#veDuplicate');
    if (split) split.disabled = !hasSelection;
    if (duplicate) duplicate.disabled = !hasSelection;
  }

  function moveHistory(source, destination) {
    if (!source.length) return;
    const current = snapshotClips();
    const target = source.pop();
    clips = JSON.parse(target);
    try {
      saveProject();
    } catch (error) {
      clips = JSON.parse(current);
      source.push(target);
      setStatus(`History could not be saved: ${error.message}`);
      return;
    }
    destination.push(current);
    if (!clips.some(clip => clip.id === selectedId)) selectedId = null;
    refreshTimeline();
    refreshInspector();
    refreshHistoryButtons();
    setStatus(destination === redoStack ? 'Undo applied.' : 'Redo applied.');
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function setZoom(value) {
    const scroll = root.querySelector('#veTimelineScroll');
    const oldZoom = pixelsPerSecond;
    const centerTime = (scroll.scrollLeft + scroll.clientWidth / 2) / oldZoom;
    pixelsPerSecond = Math.max(10, Math.min(180, Math.round(Number(value) / 10) * 10));
    refreshTimeline();
    scroll.scrollLeft = Math.max(0, centerTime * pixelsPerSecond - scroll.clientWidth / 2);
  }

  function fitTimeline() {
    const scroll = root.querySelector('#veTimelineScroll');
    const availableWidth = Math.max(1, scroll.clientWidth - 100);
    setZoom(availableWidth / Math.max(10, projectDuration()));
    scroll.scrollLeft = 0;
  }

  function snapStart(clip, proposedStart) {
    const tolerance = 8 / pixelsPerSecond;
    const targets = [0, currentTime];
    for (const other of clips) {
      if (other.id === clip.id) continue;
      targets.push(
        other.start,
        other.start + other.duration,
        other.start - clip.duration,
        other.start + other.duration - clip.duration
      );
    }
    let snapped = proposedStart;
    let distance = tolerance;
    for (const target of targets) {
      const difference = Math.abs(target - proposedStart);
      if (difference < distance) {
        snapped = target;
        distance = difference;
      }
    }
    return Math.max(0, snapped);
  }

  function toggleMediaFilter() {
    const button = root.querySelector('#veMediaFilterToggle');
    const menu = root.querySelector('#veMediaFilterOptions');
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    if (open) menu.querySelector('[aria-checked="true"]').focus();
  }

  function closeMediaFilter() {
    const button = root.querySelector('#veMediaFilterToggle');
    const menu = root.querySelector('#veMediaFilterOptions');
    if (!button || !menu) return;
    button.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
  }

  function selectMediaFilter(value) {
    if (!Object.prototype.hasOwnProperty.call(mediaFilterLabels, value)) {
      console.error(`Unsupported media filter: ${value}`);
      return false;
    }
    activeMediaFilter = value;
    root.querySelector('#veMediaFilterLabel').textContent = t(mediaFilterLabels[value]);
    root.querySelectorAll('[data-media-filter]').forEach(option => {
      option.setAttribute('aria-checked', String(option.dataset.mediaFilter === value));
    });
    return true;
  }

  function refreshMediaLibrary() {
    const list = root.querySelector('#veMediaList');
    const count = root.querySelector('#veMediaCount');
    const search = root.querySelector('#veMediaSearch').value.trim().toLowerCase();
    const mediaItems = new Map();
    for (const clip of clips) {
      if (clip.assetId && !mediaItems.has(clip.assetId)) mediaItems.set(clip.assetId, clip);
    }
    count.textContent = String(mediaItems.size);
    const visibleItems = Array.from(mediaItems.values()).filter(clip =>
      (activeMediaFilter === 'all' || clip.type === activeMediaFilter)
      && String(clip.name || '').toLowerCase().includes(search)
    );
    const cards = visibleItems.map(clip => {
        const typeLabel = clip.type === 'image' ? 'Images' : clip.type === 'audio' ? 'Audio' : 'Video';
        const glyph = clip.type === 'image' ? '▧' : clip.type === 'audio' ? '♫' : '▶';
        const thumbnail = mediaThumbnailCache.get(clip.assetId);
        return `<button type="button" class="ve-media-card" data-asset="${esc(clip.assetId)}" aria-label="${esc(`${clip.name}, ${t(typeLabel)}`)}">
          <span class="ve-media-thumb" data-type="${esc(clip.type)}" data-thumb-asset="${esc(clip.assetId)}">${thumbnail ? `<img src="${esc(thumbnail)}" alt="">` : glyph}</span>
          <span class="ve-media-name" title="${esc(clip.name)}">${esc(clip.name)}</span>
          <span class="ve-media-type">${t(typeLabel)}</span>
        </button>`;
      });
    list.innerHTML = cards.join('') || `<p class="ve-media-empty">${t(mediaItems.size ? 'No matching media.' : 'No media imported.')}</p>`;
    for (const clip of visibleItems) {
      if (clip.type !== 'audio' && !mediaThumbnailCache.has(clip.assetId)) cacheMediaThumbnail(clip);
    }
  }

  function waitForVideoFrame(video) {
    if (video.readyState >= 2) return Promise.resolve();
    if (video.error) return Promise.reject(video.error);
    return new Promise((resolve, reject) => {
      const finish = error => {
        clearTimeout(timeout);
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
        if (error) reject(error);
        else resolve();
      };
      const onLoaded = () => finish();
      const onError = () => finish(video.error || new Error('Video thumbnail could not be decoded.'));
      const timeout = setTimeout(() => finish(new Error('Video thumbnail timed out.')), 8000);
      video.addEventListener('loadeddata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
      if (video.readyState >= 2) finish();
    });
  }

  async function cacheMediaThumbnail(clip) {
    const assetId = clip.assetId;
    if (!assetId || mediaThumbnailCache.has(assetId) || mediaThumbnailLoading.get(assetId) === mediaSession) return;
    const session = mediaSession;
    mediaThumbnailLoading.set(assetId, session);
    try {
      const source = clip.type === 'image'
        ? await loadImage(clip)
        : (await loadClipMedia(clip)).element;
      if (clip.type === 'video') await waitForVideoFrame(source);
      if (session !== mediaSession) return;
      const sourceWidth = source.videoWidth || source.naturalWidth || source.width;
      const sourceHeight = source.videoHeight || source.naturalHeight || source.height;
      if (!sourceWidth || !sourceHeight) throw new Error('Media has no drawable frame.');
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 90;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create a thumbnail canvas.');
      context.fillStyle = '#08080e';
      context.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / sourceWidth, canvas.height / sourceHeight);
      const width = sourceWidth * scale;
      const height = sourceHeight * scale;
      context.drawImage(source, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      const thumbnail = canvas.toDataURL('image/jpeg', 0.72);
      mediaThumbnailCache.set(assetId, thumbnail);
      const thumb = Array.from(root.querySelectorAll('.ve-media-thumb'))
        .find(item => item.dataset.thumbAsset === assetId);
      if (thumb) {
        const image = document.createElement('img');
        image.src = thumbnail;
        image.alt = '';
        image.decoding = 'async';
        thumb.replaceChildren(image);
      }
    } catch (error) {
      if (session === mediaSession) {
        mediaThumbnailCache.set(assetId, null);
        console.warn(`Could not create a thumbnail for ${clip.name}.`, error);
      }
    } finally {
      if (mediaThumbnailLoading.get(assetId) === session) mediaThumbnailLoading.delete(assetId);
    }
  }

  function refreshTimeline() {
    const width = timelineWidth();
    const duration = Math.max(0, projectDuration());
    const canvas = root.querySelector('#veTimelineCanvas');
    canvas.style.width = `${width}px`;
    root.querySelector('#veDuration').textContent = formatTime(duration);
    root.querySelector('#veSeek').max = String(Math.max(duration, 0.01));

    const ruler = root.querySelector('#veRuler');
    ruler.innerHTML = '';
    const interval = Math.max(pixelsPerSecond < 50 ? 5 : 1, Math.ceil(Math.max(10, duration) / 80));
    for (let second = 0; second <= Math.max(10, Math.ceil(duration)); second += interval) {
      ruler.insertAdjacentHTML('beforeend', `<span class="ve-ruler-mark" style="left:${second * pixelsPerSecond}px">${formatTime(second)}</span>`);
    }

    const tracks = [
      { id: 'visual', label: 'Video / Image', types: ['video', 'image'] },
      { id: 'audio', label: 'Audio', types: ['audio'] },
      { id: 'text', label: 'Text', types: ['text'] }
    ];
    root.querySelector('#veTracks').innerHTML = tracks.map(track => {
      const items = clips.filter(clip => track.types.includes(clip.type));
      const bars = items.map(clip => {
        const title = clip.type === 'text' ? clip.text : clip.name;
        const left = Math.max(0, clip.start * pixelsPerSecond);
        const clipWidth = Math.max(28, clip.duration * pixelsPerSecond);
        return `<button type="button" class="ve-clip${clip.id === selectedId ? ' selected' : ''}" data-clip="${esc(clip.id)}" data-type="${clip.type}" style="left:${left}px;width:${clipWidth}px" title="${esc(title)}">${esc(title)}</button>`;
      }).join('');
      return `<div class="ve-track"><div class="ve-track-head">${track.label}</div><div class="ve-track-content">${bars}</div></div>`;
    }).join('');
    if (!clips.length) {
      root.querySelector('#veTracks').insertAdjacentHTML('beforeend', `
        <div class="ve-timeline-empty">
          <span>${t('Add media to begin editing')}</span>
          <button type="button" class="btn" data-action="import">＋ ${t('Import')}</button>
        </div>
      `);
    }
    updatePlayhead();
    refreshHistoryButtons();
    root.querySelector('#veZoom').value = String(pixelsPerSecond);
    root.querySelector('#veZoomLabel').textContent = `${pixelsPerSecond} px/s`;
    refreshMediaLibrary();
  }

  function refreshInspector() {
    const clip = clips.find(item => item.id === selectedId);
    const fields = root.querySelector('#veInspectorFields');
    const deleteButton = root.querySelector('#veDeleteClip');
    deleteButton.hidden = !clip;
    if (!clip) {
      const size = dimensions();
      let a = size.width;
      let b = size.height;
      while (b) {
        [a, b] = [b, a % b];
      }
      const details = [
        ['Name', project.name || t('Untitled project')],
        ['Aspect ratio', `${size.width / a}:${size.height / a}`],
        ['Resolution', `${size.width} × ${size.height}`],
        ['Frame rate', `${Number(project.fps) || 30} FPS`],
        ['Clips', String(clips.length)]
      ];
      fields.innerHTML = `
        <section class="ve-project-details">
          <h4>${t('Project details')}</h4>
          ${details.map(([label, value]) => `<div class="ve-detail-row"><span>${t(label)}</span><b>${esc(value)}</b></div>`).join('')}
        </section>
        <p class="ve-empty">${t('Select a clip to inspect or edit its properties.')}</p>
      `;
      return;
    }
    const common = `
      <section class="ve-inspector-section">
        <h4>${t('Timing')}</h4>
        <label class="ve-field">${t('Start (seconds)')}<input type="number" min="0" step="0.1" data-field="start" value="${clip.start}"></label>
        <label class="ve-field">${t('Duration (seconds)')}<input type="number" min="0.05" step="0.1" data-field="duration" value="${clip.duration}"></label>
        <label class="ve-field">${t('Opacity')}<input type="range" min="0" max="1" step="0.01" data-field="opacity" value="${clip.opacity == null ? 1 : clip.opacity}"></label>
      </section>
    `;
    const details = clip.type === 'text'
      ? `<section class="ve-inspector-section">
           <h4>${t('Text')}</h4>
           <label class="ve-field">${t('Text')}<textarea data-field="text">${esc(clip.text)}</textarea></label>
           <label class="ve-field">${t('Font size')}<input type="number" min="8" max="240" step="1" data-field="fontSize" value="${clip.fontSize || 56}"></label>
           <label class="ve-field">${t('Color')}<input type="color" data-field="color" value="${clip.color || '#ffffff'}"></label>
         </section>`
      : ['audio', 'video'].includes(clip.type)
        ? `<section class="ve-inspector-section">
             <h4>${t('Audio')}</h4>
             <label class="ve-field">${t('Volume')}<input type="range" min="0" max="1" step="0.01" data-field="volume" value="${clip.volume == null ? 1 : clip.volume}"></label>
           </section>`
        : `<p class="ve-empty">${esc(clip.name)}</p>`;
    const visualAdjustments = ['video', 'image'].includes(clip.type) ? `
      <section class="ve-inspector-section">
        <h4>${t('Visual adjustments')}</h4>
        <div class="ve-field">
          <span>${t('Fit')}</span>
          <div class="ve-fit-options" role="group" aria-label="${t('Fit')}">
            <button type="button" class="${clip.fit === 'cover' ? '' : 'active'}" data-action="fit-mode" data-fit="contain" aria-pressed="${clip.fit === 'cover' ? 'false' : 'true'}">${t('Contain')}</button>
            <button type="button" class="${clip.fit === 'cover' ? 'active' : ''}" data-action="fit-mode" data-fit="cover" aria-pressed="${clip.fit === 'cover' ? 'true' : 'false'}">${t('Cover / crop')}</button>
          </div>
        </div>
        <label class="ve-field">${t('Scale')} <output>${Math.round((clip.scale || 1) * 100)}%</output>
          <input type="range" min="25" max="200" step="1" data-field="scale" value="${Math.round((clip.scale || 1) * 100)}">
        </label>
        <label class="ve-field">${t('Rotation')} <output>${Math.round(clip.rotation || 0)}°</output>
          <input type="range" min="-180" max="180" step="1" data-field="rotation" value="${clip.rotation || 0}">
        </label>
        <label class="ve-field">${t('Brightness')} <output>${Math.round(clip.brightness == null ? 100 : clip.brightness)}%</output>
          <input type="range" min="0" max="200" step="1" data-field="brightness" value="${clip.brightness == null ? 100 : clip.brightness}">
        </label>
        <label class="ve-field">${t('Contrast')} <output>${Math.round(clip.contrast == null ? 100 : clip.contrast)}%</output>
          <input type="range" min="0" max="200" step="1" data-field="contrast" value="${clip.contrast == null ? 100 : clip.contrast}">
        </label>
        <label class="ve-field">${t('Saturation')} <output>${Math.round(clip.saturation == null ? 100 : clip.saturation)}%</output>
          <input type="range" min="0" max="200" step="1" data-field="saturation" value="${clip.saturation == null ? 100 : clip.saturation}">
        </label>
        <button type="button" class="btn ve-reset-effects" data-action="reset-effects">${t('Reset adjustments')}</button>
      </section>` : '';
    fields.innerHTML = common + visualAdjustments + details;
  }

  function updatePlayhead() {
    const playhead = root.querySelector('#vePlayhead');
    const timeLabel = root.querySelector('#veTime');
    const seek = root.querySelector('#veSeek');
    if (!playhead) return;
    playhead.style.left = `${currentTime * pixelsPerSecond}px`;
    timeLabel.textContent = formatTime(currentTime);
    seek.value = String(Math.min(currentTime, Number(seek.max) || currentTime));
  }

  function updateClipField(field, value, before = snapshotClips()) {
    const clip = clips.find(item => item.id === selectedId);
    if (!clip) return;
    if (['start', 'duration', 'opacity', 'volume', 'fontSize', 'scale', 'rotation', 'brightness', 'contrast', 'saturation'].includes(field)) {
      value = Number(value);
      if (!Number.isFinite(value)) return;
      if (field === 'start') value = Math.max(0, value);
      if (field === 'duration') value = Math.max(0.05, value);
      if (field === 'opacity' || field === 'volume') value = Math.min(1, Math.max(0, value));
      if (field === 'fontSize') value = Math.min(240, Math.max(8, value));
      if (field === 'scale') value = Math.min(2, Math.max(0.25, value / 100));
      if (field === 'rotation') value = Math.min(180, Math.max(-180, value));
      if (['brightness', 'contrast', 'saturation'].includes(field)) value = Math.min(200, Math.max(0, value));
    }
    if (field === 'fit' && !['contain', 'cover'].includes(value)) {
      console.error(`Unsupported media fit mode: ${value}`);
      return;
    }
    clip[field] = value;
    try {
      saveProject();
    } catch (error) {
      clips = JSON.parse(before);
      setStatus(`Save failed: ${error.message}`);
      refreshTimeline();
      refreshInspector();
      return;
    }
    rememberEdit(before);
    refreshTimeline();
    if (field === 'volume') updateAudioGain(clip);
    refreshInspector();
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function onClick(event) {
    const filterToggle = event.target.closest('#veMediaFilterToggle');
    if (filterToggle) {
      toggleMediaFilter();
      return;
    }
    const filterOption = event.target.closest('[data-media-filter]');
    if (filterOption) {
      if (!selectMediaFilter(filterOption.dataset.mediaFilter)) return;
      closeMediaFilter();
      root.querySelector('#veMediaFilterToggle').focus();
      refreshMediaLibrary();
      return;
    }
    if (!event.target.closest('.ve-filter-menu')) closeMediaFilter();
    const button = event.target.closest('[data-action]');
    if (button) {
      const action = button.dataset.action;
      if (action === 'back') {
        if (typeof window.navigate === 'function') window.navigate('projects');
      } else if (action === 'play') {
        if (playing) pausePlayback();
        else startPlayback();
      } else if (action === 'text') {
        addTextClip();
      } else if (action === 'undo') {
        moveHistory(undoStack, redoStack);
      } else if (action === 'redo') {
        moveHistory(redoStack, undoStack);
      } else if (action === 'split') {
        splitSelectedClip();
      } else if (action === 'duplicate') {
        duplicateSelectedClip();
      } else if (action === 'zoom-out') {
        setZoom(pixelsPerSecond - 10);
      } else if (action === 'zoom-in') {
        setZoom(pixelsPerSecond + 10);
      } else if (action === 'zoom-fit') {
        fitTimeline();
      } else if (action === 'import') {
        root.querySelector('#veImport').click();
      } else if (action === 'reset-effects') {
        resetSelectedEffects();
      } else if (action === 'fit-mode') {
        updateClipField('fit', button.dataset.fit);
      } else if (action === 'delete-clip') {
        removeSelectedClip();
      } else if (action === 'export') {
        exportVideo().catch(error => {
          exporting = false;
          setStatus(`Export failed: ${error.message}`);
          notify(`Export failed: ${error.message}`);
        });
      }
      return;
    }
    const assetButton = event.target.closest('[data-asset]');
    if (assetButton) {
      const clip = clips.find(item => item.assetId === assetButton.dataset.asset);
      if (!clip) return;
      selectedId = clip.id;
      refreshTimeline();
      refreshInspector();
      return;
    }
    const clipButton = event.target.closest('[data-clip]');
    if (clipButton) {
      selectedId = clipButton.dataset.clip;
      refreshTimeline();
      refreshInspector();
    }
  }

  function onChange(event) {
    if (event.target.id === 'veImport') {
      importFiles(Array.from(event.target.files || [])).catch(error => {
        setStatus(`Import failed: ${error.message}`);
        notify(`Import failed: ${error.message}`);
      }).finally(() => { event.target.value = ''; });
      return;
    }
    const field = event.target.dataset.field;
    if (field) {
      const before = fieldSnapshot || snapshotClips();
      fieldSnapshot = null;
      updateClipField(field, event.target.value, before);
    }
  }

  function hasFiles(event) {
    const transfer = event.dataTransfer;
    return Boolean(transfer && (
      Array.from(transfer.types || []).includes('Files')
      || (transfer.files && transfer.files.length)
    ));
  }

  function onDragEnter(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
    root.classList.add('ve-drag-over');
  }

  function onDragOver(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave(event) {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) root.classList.remove('ve-drag-over');
  }

  function onDrop(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    root.classList.remove('ve-drag-over');
    const files = Array.from(event.dataTransfer.files || []);
    if (!files.length) return;
    importFiles(files).catch(error => {
      setStatus(`Import failed: ${error.message}`);
      notify(`Import failed: ${error.message}`);
    });
  }

  function onFieldFocus(event) {
    if (event.target.dataset.field) fieldSnapshot = snapshotClips();
  }

  function onInput(event) {
    if (event.target.id === 'veMediaSearch') {
      refreshMediaLibrary();
      return;
    }
    const field = event.target.dataset.field;
    if (!field || !['opacity', 'volume', 'scale', 'rotation', 'brightness', 'contrast', 'saturation'].includes(field)) return;
    const clip = clips.find(item => item.id === selectedId);
    if (!clip) return;
    const value = Number(event.target.value);
    clip[field] = field === 'scale' ? value / 100 : value;
    if (field === 'volume') updateAudioGain(clip);
    const output = event.target.closest('.ve-field').querySelector('output');
    if (output) output.textContent = `${Math.round(value)}${field === 'rotation' ? '°' : field === 'opacity' || field === 'volume' ? '' : '%'}`;
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function onPointerDown(event) {
    const bar = event.target.closest('.ve-clip');
    if (!bar || event.button !== 0) return;
    const clip = clips.find(item => item.id === bar.dataset.clip);
    if (!clip) return;
    selectedId = clip.id;
    bar.setPointerCapture(event.pointerId);
    activeDrag = {
      bar, pointerId: event.pointerId, startX: event.clientX,
      originalStart: clip.start, before: snapshotClips()
    };
    bar.classList.add('selected');
    refreshInspector();
    event.preventDefault();
  }

  function onRootPointerDown(event) {
    if (event.target.dataset.field) fieldSnapshot = snapshotClips();
    if (event.target.closest('.ve-clip')) onPointerDown(event);
    else onTimelinePointerDown(event);
  }

  function onPointerMove(event) {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;
    const clip = clips.find(item => item.id === selectedId);
    if (!clip) return;
    const delta = (event.clientX - activeDrag.startX) / pixelsPerSecond;
    clip.start = snapStart(clip, Math.max(0, activeDrag.originalStart + delta));
    activeDrag.bar.style.left = `${clip.start * pixelsPerSecond}px`;
    updatePlayhead();
  }

  function onPointerUp(event) {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;
    if (activeDrag.bar.hasPointerCapture(event.pointerId)) activeDrag.bar.releasePointerCapture(event.pointerId);
    const before = activeDrag.before;
    activeDrag = null;
    try {
      saveProject();
      rememberEdit(before);
    } catch (error) {
      clips = JSON.parse(before);
      setStatus(`Save failed: ${error.message}`);
    }
    refreshTimeline();
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function onTimelinePointerDown(event) {
    const timeline = event.target.closest('#veTimelineCanvas');
    if (!timeline || event.target.closest('.ve-clip') || event.target.closest('.ve-track-head')) return;
    const rect = timeline.getBoundingClientRect();
    const scroll = root.querySelector('#veTimelineScroll');
    const x = event.clientX - rect.left + scroll.scrollLeft;
    currentTime = Math.max(0, Math.min(projectDuration(), x / pixelsPerSecond));
    if (playing) {
      timeAnchor = currentTime;
      playbackAnchor = performance.now();
    }
    updatePlayhead();
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function onKeyDown(event) {
    if (!root.classList.contains('active')) return;
    if (event.target.matches('input[type="range"][data-field]') && !fieldSnapshot
      && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
      fieldSnapshot = snapshotClips();
    }
    const filterOption = event.target.closest('[data-media-filter]');
    if (filterOption && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      const options = Array.from(root.querySelectorAll('[data-media-filter]'));
      const currentIndex = options.indexOf(filterOption);
      const nextIndex = event.key === 'Home' ? 0
        : event.key === 'End' ? options.length - 1
          : (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      event.preventDefault();
      options[nextIndex].focus();
      return;
    }
    if (event.key === 'Escape') {
      const filterButton = root.querySelector('#veMediaFilterToggle');
      if (filterButton && filterButton.getAttribute('aria-expanded') === 'true') {
        event.preventDefault();
        closeMediaFilter();
        filterButton.focus();
        return;
      }
    }
    if (event.target.matches('input,textarea,select')) return;
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        moveHistory(event.shiftKey ? redoStack : undoStack, event.shiftKey ? undoStack : redoStack);
      } else if (key === 'y') {
        event.preventDefault();
        moveHistory(redoStack, undoStack);
      } else if (key === 'd') {
        event.preventDefault();
        duplicateSelectedClip();
      } else if (key === 'b') {
        event.preventDefault();
        splitSelectedClip();
      } else if (key === '0') {
        event.preventDefault();
        fitTimeline();
      }
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      if (playing) pausePlayback();
      else startPlayback();
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeSelectedClip();
    }
  }

  async function mediaDuration(file, type) {
    if (type === 'image') return 5;
    const element = document.createElement(type === 'audio' ? 'audio' : 'video');
    const url = URL.createObjectURL(file);
    element.preload = 'metadata';
    element.src = url;
    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Media metadata timed out.')), 20000);
        element.onloadedmetadata = () => { clearTimeout(timeout); resolve(); };
        element.onerror = () => { clearTimeout(timeout); reject(new Error(`Could not read ${file.name}.`)); };
      });
      if (!Number.isFinite(element.duration) || element.duration <= 0) throw new Error(`Invalid duration for ${file.name}.`);
      return element.duration;
    } finally {
      element.removeAttribute('src');
      element.load();
      URL.revokeObjectURL(url);
    }
  }

  function getMediaType(file) {
    const mimeType = String(file.type || '').toLowerCase();
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('audio/')) return 'audio';
    const extension = String(file.name || '').split('.').pop().toLowerCase();
    if (['mp4', 'webm', 'mov', 'm4v', 'avi', 'mkv', 'ogv'].includes(extension)) return 'video';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif', 'heic', 'heif'].includes(extension)) return 'image';
    if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'wma'].includes(extension)) return 'audio';
    return '';
  }

  async function importFiles(files) {
    if (!project || files.length === 0) return;
    const before = snapshotClips();
    setStatus(t('Importing files: {count}', { count: files.length }));
    let imported = 0;
    let lastImportedId = null;
    const importedAssets = [];
    const importedClipIds = [];
    for (const file of files) {
      const type = getMediaType(file);
      if (!type) {
        notify(t('Unsupported format: {file}', { file: file.name }));
        continue;
      }
      let asset = null;
      let clip = null;
      let decodedImage = null;
      try {
        const duration = await mediaDuration(file, type);
        if (type === 'image') decodedImage = await createImageBitmap(file);
        asset = { id: makeId(), projectId: String(project.id), name: file.name, type, blob: file };
        await dbRequest('readwrite', store => store.add(asset));
        assets.set(asset.id, asset);
        const trackClips = clips.filter(clip => type === 'audio' ? clip.type === 'audio' : ['video', 'image'].includes(clip.type));
        const start = trackClips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0);
        clip = {
          id: makeId(), assetId: asset.id, name: file.name, type,
          start, duration, sourceStart: 0, opacity: 1, volume: 1
        };
        clips.push(clip);
        importedAssets.push(asset.id);
        importedClipIds.push(clip.id);
        if (decodedImage) imageCache.set(clip.id, decodedImage);
        await loadClipMedia(clip);
        imported += 1;
        lastImportedId = clip.id;
      } catch (error) {
        if (clip) clips = clips.filter(item => item.id !== clip.id);
        if (decodedImage) {
          decodedImage.close();
          if (clip) imageCache.delete(clip.id);
        }
        if (asset) {
          assets.delete(asset.id);
          try {
            await dbRequest('readwrite', store => store.delete(asset.id));
          } catch (cleanupError) {
            console.error(`Could not clean up failed import ${file.name}.`, cleanupError);
          }
        }
        console.error(`Could not import ${file.name}.`, error);
        notify(t('Import error for {file}: {error}', { file: file.name, error: error.message }));
      }
    }
    if (imported > 0) {
      selectedId = lastImportedId;
      if (!saveEdit(before, 'Could not save imported media')) {
        for (const id of importedClipIds) {
          const loaded = media.get(id);
          if (loaded) {
            loaded.element.pause();
            URL.revokeObjectURL(loaded.url);
            media.delete(id);
          }
          const image = imageCache.get(id);
          if (image) {
            image.close();
            imageCache.delete(id);
          }
          const node = audioNodes.get(id);
          if (node) {
            node.source.disconnect();
            node.gain.disconnect();
            audioNodes.delete(id);
          }
        }
        for (const id of importedAssets) {
          assets.delete(id);
          try {
            await dbRequest('readwrite', store => store.delete(id));
          } catch (error) {
            console.error('Could not clean up an unsaved imported asset.', error);
          }
        }
        return;
      }
      refreshTimeline();
      refreshInspector();
      await paintPreview();
    }
    setStatus(imported
      ? t('Media files imported: {count}', { count: imported })
      : 'No media imported.');
  }

  async function loadAsset(id) {
    if (assets.has(id)) return assets.get(id);
    const asset = await dbRequest('readonly', store => store.get(id));
    if (!asset) throw new Error('Media file is missing from local storage.');
    assets.set(id, asset);
    return asset;
  }

  function ensureAudioContext() {
    if (!audioContext) audioContext = new AudioContext();
    return audioContext;
  }

  async function loadClipMedia(clip) {
    if (clip.type === 'text' || clip.type === 'image') return null;
    if (media.has(clip.id)) return media.get(clip.id);
    const asset = await loadAsset(clip.assetId);
    const url = URL.createObjectURL(asset.blob);
    let element;
    if (clip.type === 'audio') {
      element = document.createElement('audio');
      element.preload = 'auto';
      element.src = url;
    } else {
      element = document.createElement('video');
      element.preload = 'auto';
      element.playsInline = true;
      element.src = url;
    }
    if (clip.type === 'audio' || clip.type === 'video') {
      const context = ensureAudioContext();
      const source = context.createMediaElementSource(element);
      const gain = context.createGain();
      source.connect(gain);
      gain.connect(context.destination);
      if (recordDestination) gain.connect(recordDestination);
      audioNodes.set(clip.id, { source, gain });
    }
    media.set(clip.id, { element, url, type: clip.type });
    return media.get(clip.id);
  }

  async function loadImage(clip) {
    if (imageCache.has(clip.id)) return imageCache.get(clip.id);
    const asset = await loadAsset(clip.assetId);
    const bitmap = await createImageBitmap(asset.blob);
    imageCache.set(clip.id, bitmap);
    return bitmap;
  }

  function updateAudioGain(clip) {
    const node = audioNodes.get(clip.id);
    if (node) node.gain.gain.value = Math.max(0, Math.min(1, Number(clip.volume) || 0));
  }

  function activeAt(clip, time) {
    return time >= clip.start && time < clip.start + clip.duration;
  }

  async function drawCanvas(canvas, time, shouldPlay) {
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#08080e';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const activeMedia = new Set();
    const visualClips = clips.filter(clip => ['video', 'image'].includes(clip.type) && activeAt(clip, time));
    for (const clip of visualClips) {
      if (clip.type === 'image') {
        const image = await loadImage(clip);
        drawVisual(context, clip, image, canvas.width, canvas.height);
        continue;
      }
      const loaded = await loadClipMedia(clip);
      const video = loaded.element;
      activeMedia.add(clip.id);
      const sourceTime = Math.max(0, (clip.sourceStart || 0) + time - clip.start);
      if (Math.abs(video.currentTime - sourceTime) > (shouldPlay ? 0.35 : 0.04)) {
        try { video.currentTime = sourceTime; } catch (error) { setStatus(`Could not seek ${clip.name}: ${error.message}`); }
      }
      if (shouldPlay && video.paused) video.play().catch(error => setStatus(`Video playback failed: ${error.message}`));
      if (!shouldPlay && !video.paused) video.pause();
      if (video.readyState >= 2) {
        drawVisual(context, clip, video, canvas.width, canvas.height);
      }
    }
    const audioClips = clips.filter(clip => clip.type === 'audio' && activeAt(clip, time));
    for (const clip of audioClips) {
      const loaded = await loadClipMedia(clip);
      const audio = loaded.element;
      const node = audioNodes.get(clip.id);
      if (node) node.gain.gain.value = Math.max(0, Math.min(1, Number(clip.volume == null ? 1 : clip.volume)));
      const sourceTime = Math.max(0, (clip.sourceStart || 0) + time - clip.start);
      if (Math.abs(audio.currentTime - sourceTime) > (shouldPlay ? 0.35 : 0.04)) {
        try { audio.currentTime = sourceTime; } catch (error) { setStatus(`Could not seek ${clip.name}: ${error.message}`); }
      }
      activeMedia.add(clip.id);
      if (shouldPlay && audio.paused) audio.play().catch(error => setStatus(`Audio playback failed: ${error.message}`));
      if (!shouldPlay && !audio.paused) audio.pause();
    }
    for (const [id, loaded] of media) {
      if (!activeMedia.has(id) && !loaded.element.paused) loaded.element.pause();
    }
    const textClips = clips.filter(clip => clip.type === 'text' && activeAt(clip, time));
    for (const clip of textClips) {
      context.globalAlpha = clip.opacity == null ? 1 : clip.opacity;
      context.fillStyle = clip.color || '#ffffff';
      context.font = `700 ${Math.max(8, Number(clip.fontSize) || 56)}px Inter, sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.shadowColor = '#000000aa';
      context.shadowBlur = Math.max(2, canvas.width / 240);
      context.fillText(String(clip.text || ''), canvas.width / 2, canvas.height / 2, canvas.width * 0.88);
      context.shadowBlur = 0;
      context.globalAlpha = 1;
    }
  }

  function drawVisual(context, clip, source, width, height) {
    const opacity = Math.min(1, Math.max(0, Number(clip.opacity == null ? 1 : clip.opacity)));
    const brightness = Math.min(200, Math.max(0, Number(clip.brightness == null ? 100 : clip.brightness)));
    const contrast = Math.min(200, Math.max(0, Number(clip.contrast == null ? 100 : clip.contrast)));
    const saturation = Math.min(200, Math.max(0, Number(clip.saturation == null ? 100 : clip.saturation)));
    const scale = Math.min(2, Math.max(0.25, Number(clip.scale) || 1));
    context.save();
    context.globalAlpha = opacity;
    if ('filter' in context) context.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
    context.translate(width / 2, height / 2);
    context.rotate((Number(clip.rotation) || 0) * Math.PI / 180);
    context.scale(scale, scale);
    drawContain(context, source, width, height, clip.fit === 'cover' ? 'cover' : 'contain', true);
    context.restore();
  }

  function drawContain(context, source, width, height, fit = 'contain', centered = false) {
    const sourceWidth = source.videoWidth || source.width;
    const sourceHeight = source.videoHeight || source.height;
    if (!sourceWidth || !sourceHeight) return;
    const scale = fit === 'cover'
      ? Math.max(width / sourceWidth, height / sourceHeight)
      : Math.min(width / sourceWidth, height / sourceHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    const x = centered ? -drawWidth / 2 : (width - drawWidth) / 2;
    const y = centered ? -drawHeight / 2 : (height - drawHeight) / 2;
    context.drawImage(source, x, y, drawWidth, drawHeight);
  }

  async function paintPreview() {
    const canvas = root.querySelector('#vePreview');
    if (canvas) await drawCanvas(canvas, currentTime, playing);
  }

  async function paintExportFrame() {
    if (!exportCanvas) return;
    await drawCanvas(exportCanvas, currentTime, playing);
  }
  let exportCanvas = null;

  function updatePlaybackUi() {
    const button = root.querySelector('#vePlay');
    if (button) button.textContent = playing ? 'Ⅱ Pause' : '▶ Play';
    updatePlayhead();
  }

  function scheduleFrame() {
    if (!playing) return;
    frameHandle = requestAnimationFrame(async now => {
      if (frameBusy) {
        scheduleFrame();
        return;
      }
      frameBusy = true;
      try {
        currentTime = timeAnchor + (now - playbackAnchor) / 1000;
        if (currentTime >= projectDuration()) {
          currentTime = projectDuration();
          updatePlaybackUi();
          await paintPreview();
          if (exporting && recorder && recorder.state === 'recording') recorder.stop();
          pausePlayback(false);
          return;
        }
        updatePlaybackUi();
        await paintPreview();
        if (exportCanvas) await paintExportFrame();
      } catch (error) {
        setStatus(`Playback failed: ${error.message}`);
        pausePlayback();
        return;
      } finally {
        frameBusy = false;
      }
      scheduleFrame();
    });
  }

  async function startPlayback(fromStart) {
    if (!clips.length) {
      setStatus('Import video, image, or audio to start editing.');
      return;
    }
    if (fromStart) currentTime = 0;
    if (currentTime >= projectDuration()) currentTime = 0;
    try {
      if (audioContext && audioContext.state === 'suspended') await audioContext.resume();
      playbackAnchor = performance.now();
      timeAnchor = currentTime;
      playing = true;
      updatePlaybackUi();
      await paintPreview();
      scheduleFrame();
    } catch (error) {
      playing = false;
      updatePlaybackUi();
      throw error;
    }
  }

  function pausePlayback(render = true) {
    playing = false;
    cancelAnimationFrame(frameHandle);
    updatePlaybackUi();
    if (render) paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function resetSelectedEffects() {
    const clip = clips.find(item => item.id === selectedId);
    if (!clip || !['video', 'image'].includes(clip.type)) return;
    const before = snapshotClips();
    Object.assign(clip, {
      fit: 'contain',
      scale: 1,
      rotation: 0,
      brightness: 100,
      contrast: 100,
      saturation: 100
    });
    if (!saveEdit(before, 'Could not save effects')) return;
    refreshInspector();
    refreshTimeline();
    setStatus('Effects reset.');
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function addTextClip() {
    if (!project) return;
    const before = snapshotClips();
    const clip = {
      id: makeId(), type: 'text', name: 'Text', text: 'Your title',
      start: currentTime, duration: 3, opacity: 1, fontSize: 56, color: '#ffffff'
    };
    clips.push(clip);
    selectedId = clip.id;
    if (!saveEdit(before, 'Could not save text layer')) return;
    refreshTimeline();
    refreshInspector();
    setStatus('Text layer added.');
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function splitSelectedClip() {
    const clip = clips.find(item => item.id === selectedId);
    if (!clip) {
      notify('Select a clip to split.');
      return;
    }
    const splitOffset = currentTime - clip.start;
    if (splitOffset < 0.05 || splitOffset > clip.duration - 0.05) {
      notify('The playhead must be inside the clip.');
      return;
    }
    const before = snapshotClips();
    const index = clips.indexOf(clip);
    const tail = {
      ...clip,
      id: makeId(),
      start: currentTime,
      duration: clip.duration - splitOffset,
      sourceStart: (clip.sourceStart || 0) + splitOffset
    };
    clip.duration = splitOffset;
    clips.splice(index + 1, 0, tail);
    selectedId = tail.id;
    if (!saveEdit(before, 'Could not split clip')) return;
    refreshTimeline();
    refreshInspector();
    setStatus('Clip split at playhead.');
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function duplicateSelectedClip() {
    const clip = clips.find(item => item.id === selectedId);
    if (!clip) {
      notify('Select a clip to duplicate.');
      return;
    }
    const before = snapshotClips();
    const duplicate = { ...clip, id: makeId(), start: clip.start + clip.duration };
    clips.splice(clips.indexOf(clip) + 1, 0, duplicate);
    selectedId = duplicate.id;
    if (!saveEdit(before, 'Could not duplicate clip')) return;
    refreshTimeline();
    refreshInspector();
    setStatus('Clip duplicated.');
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function removeSelectedClip() {
    if (!selectedId) return;
    const clip = clips.find(item => item.id === selectedId);
    if (!clip) return;
    const before = snapshotClips();
    const loaded = media.get(clip.id);
    if (loaded) {
      loaded.element.pause();
      URL.revokeObjectURL(loaded.url);
      media.delete(clip.id);
    }
    const image = imageCache.get(clip.id);
    if (image) {
      image.close();
      imageCache.delete(clip.id);
    }
    const audioNode = audioNodes.get(clip.id);
    if (audioNode) {
      audioNode.source.disconnect();
      audioNode.gain.disconnect();
      audioNodes.delete(clip.id);
    }
    clips = clips.filter(item => item.id !== selectedId);
    selectedId = null;
    if (!saveEdit(before, 'Could not delete clip')) return;
    refreshTimeline();
    refreshInspector();
    setStatus('Clip deleted.');
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  async function exportVideo() {
    if (!clips.length) throw new Error('Add media to the timeline before exporting.');
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      throw new Error('Video export is not supported by this browser. Try a current Chrome or Edge browser.');
    }
    if (playing) pausePlayback();
    saveProject();
    const size = dimensions();
    exportCanvas = document.createElement('canvas');
    exportCanvas.width = size.width;
    exportCanvas.height = size.height;
    const fps = Math.max(1, Math.min(60, Number(project.fps) || 30));
    const stream = exportCanvas.captureStream(fps);
    const context = ensureAudioContext();
    await context.resume();
    recordDestination = context.createMediaStreamDestination();
    const audioClipIds = clips.filter(clip => ['audio', 'video'].includes(clip.type)).map(clip => clip.id);
    for (const id of audioClipIds) {
      const clip = clips.find(item => item.id === id);
      await loadClipMedia(clip);
      const node = audioNodes.get(id);
      if (node) node.gain.connect(recordDestination);
    }
    for (const track of recordDestination.stream.getAudioTracks()) stream.addTrack(track);
    const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type));
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    exportChunks = [];
    recorder.ondataavailable = event => {
      if (event.data.size) exportChunks.push(event.data);
    };
    recorder.onerror = event => {
      setStatus(`Export recorder failed: ${event.error ? event.error.message : 'unknown error'}`);
    };
    recorder.onstop = () => {
      const type = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(exportChunks, { type });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const extension = type.includes('mp4') ? 'mp4' : 'webm';
      link.href = url;
      link.download = `${String(project.name || 'motion-effect').replace(/[<>:"/\\|?*]+/g, '_')}.${extension}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      for (const track of stream.getTracks()) track.stop();
      for (const id of audioClipIds) {
        const node = audioNodes.get(id);
        if (node) node.gain.disconnect(recordDestination);
      }
      recordDestination = null;
      exportCanvas = null;
      exporting = false;
      setStatus('Export complete. The file was downloaded to your device.');
      notify('Export selesai.');
    };
    exporting = true;
    currentTime = 0;
    setStatus(t('Exporting {width} × {height} at {fps} FPS. Keep this tab open.', {
      width: size.width, height: size.height, fps
    }));
    await paintExportFrame();
    recorder.start(250);
    await startPlayback(true);
  }

  function onSeek(value) {
    currentTime = Math.max(0, Math.min(projectDuration(), Number(value) || 0));
    if (playing) {
      timeAnchor = currentTime;
      playbackAnchor = performance.now();
    }
    updatePlayhead();
    paintPreview().catch(error => setStatus(`Preview failed: ${error.message}`));
  }

  function close() {
    pausePlayback(false);
    mediaSession += 1;
    mediaThumbnailCache.clear();
    mediaThumbnailLoading.clear();
    dragDepth = 0;
    root.classList.remove('ve-drag-over');
    for (const loaded of media.values()) {
      loaded.element.pause();
      URL.revokeObjectURL(loaded.url);
    }
    media.clear();
    for (const image of imageCache.values()) image.close();
    imageCache.clear();
    assets.clear();
    for (const node of audioNodes.values()) {
      node.source.disconnect();
      node.gain.disconnect();
    }
    audioNodes.clear();
    if (recorder && recorder.state === 'recording') recorder.stop();
    if (exportCanvas) exportCanvas = null;
    exporting = false;
  }

  async function open(id) {
    const found = getProjects().find(item => String(item.id) === String(id));
    if (!found) {
      notify('Project not found. Create or choose a project first.');
      if (typeof window.navigate === 'function') window.navigate('projects');
      return;
    }
    close();
    project = found;
    clips = Array.isArray(found.editor && found.editor.clips) ? found.editor.clips : [];
    undoStack.length = 0;
    redoStack.length = 0;
    pixelsPerSecond = 80;
    selectedId = null;
    currentTime = 0;
    buildEditor();
    root.querySelector('#veProjectTitle').textContent = found.name || 'Untitled project';
    configureCanvas();
    if (typeof window.navigate === 'function') window.navigate('editor');
    try {
      for (const clip of clips) {
        if (clip.type !== 'text') await loadClipMedia(clip);
      }
      refreshTimeline();
      refreshInspector();
      await paintPreview();
      setStatus(clips.length ? 'Ready.' : 'Import media to start your first edit.');
    } catch (error) {
      setStatus(`Could not load project media: ${error.message}`);
      notify(`Could not load project media: ${error.message}`);
    }
  }

  async function deleteProjectAssets(projectId) {
    const db = await dbReady;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('assets', 'readwrite');
      const store = transaction.objectStore('assets');
      const request = store.index('projectId').openCursor(IDBKeyRange.only(String(projectId)));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Could not remove project media.'));
    });
  }

  root.addEventListener('input', event => {
    if (event.target.id === 'veSeek') onSeek(event.target.value);
    if (event.target.id === 'veZoom') setZoom(event.target.value);
  });
  window.VideoEditor = { open, close, deleteProjectAssets };

  const projectId = new URLSearchParams(location.search).get('project');
  if (projectId) open(projectId);
})();
