/* Motion Effect project interchange controls for the existing web editor. */
(() => {
  'use strict';
  const root = document.getElementById('editor');
  if (!root) return;
  const bridge = () => window.MotionEffectProjectBridge;
  const readProjects = () => {
    try { const v = JSON.parse(localStorage.getItem('me_projects') || '[]'); return Array.isArray(v) ? v : []; }
    catch { return []; }
  };
  const notify = message => {
    if (typeof window.notify === 'function') window.notify(message);
    else console.info(message);
  };
  function ensureControls() {
    const toolbar = root.querySelector('.ve-toolbar');
    if (!toolbar || toolbar.querySelector('[data-me-interchange]')) return;
    const exportButton = document.createElement('button');
    exportButton.className = 'btn';
    exportButton.type = 'button';
    exportButton.dataset.meInterchange = 'export';
    exportButton.textContent = 'Project ↓';
    exportButton.title = 'Export portable Motion Effect project';
    exportButton.addEventListener('click', exportCurrent);
    const importButton = document.createElement('button');
    importButton.className = 'btn';
    importButton.type = 'button';
    importButton.dataset.meInterchange = 'import';
    importButton.textContent = 'Project ↑';
    importButton.title = 'Import .meproject file';
    importButton.addEventListener('click', () => picker.click());
    toolbar.insertBefore(exportButton, toolbar.querySelector('[data-action="export"]'));
    toolbar.insertBefore(importButton, toolbar.querySelector('[data-action="export"]'));
  }
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.meproject,.json,application/json';
  picker.hidden = true;
  picker.addEventListener('change', async () => {
    const file = picker.files && picker.files[0];
    picker.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const data = bridge().validatePortableProject(parsed);
      const imported = bridge().toLegacyProject(data);
      const projects = readProjects();
      const originalId = String(imported.id);
      imported.id = projects.some(p => String(p.id) === originalId) ? originalId + '-import-' + Date.now() : originalId;
      if (projects.some(p => String(p.id) === String(imported.id))) throw new Error('A project with this ID already exists.');
      imported.name = projects.some(p => p.name === imported.name) ? imported.name + ' (Imported)' : imported.name;
      projects.unshift(imported);
      localStorage.setItem('me_projects', JSON.stringify(projects));
      if (typeof window.render === 'function') window.render();
      notify('Project imported. Media files are not included; re-import the original media to relink them.');
      if (typeof window.openEditor === 'function') window.openEditor(imported.id);
    } catch (error) {
      notify('Import failed: ' + (error && error.message ? error.message : 'Invalid project file.'));
    }
  });
  document.body.appendChild(picker);
  function exportCurrent() {
    try {
      if (!bridge()) throw new Error('Project bridge has not loaded.');
      const id = localStorage.getItem('me_last_project');
      const project = readProjects().find(p => String(p.id) === String(id));
      if (!project) throw new Error('Open a project before exporting.');
      const payload = bridge().toPortableProject(project);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (String(project.name || 'motion-effect').replace(/[^a-z0-9-_]+/gi, '-')) + '.meproject';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      notify('Project metadata exported. Media files are not bundled yet.');
    } catch (error) {
      notify('Export failed: ' + (error && error.message ? error.message : 'Unknown error.'));
    }
  }
  const observer = new MutationObserver(ensureControls);
  observer.observe(root, {childList:true, subtree:true});
  ensureControls();
})();
