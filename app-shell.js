(() => {
  const nav = document.getElementById('nav');
  const toggle = document.getElementById('navToggle');
  const desktop = window.matchMedia('(min-width: 900px)');

  function setSidebarOpen(open) {
    const expanded = Boolean(open && desktop.matches);
    nav.classList.toggle('sidebar-visible', expanded);
    document.body.classList.toggle('sidebar-open', expanded);
    toggle.classList.toggle('is-open', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Close' : 'Open');
    if (window.updateNavToggleLabel) window.updateNavToggleLabel(expanded);
  }

  function syncBreakpoint() {
    document.body.classList.toggle('desktop-layout', desktop.matches);
    if (!desktop.matches) setSidebarOpen(false);
  }

  toggle.addEventListener('click', () => {
    setSidebarOpen(!nav.classList.contains('sidebar-visible'));
  });
  nav.addEventListener('click', event => {
    if (event.target.closest('button')) setSidebarOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') setSidebarOpen(false);
  });
  if (desktop.addEventListener) desktop.addEventListener('change', syncBreakpoint);
  else desktop.addListener(syncBreakpoint);
  syncBreakpoint();
  window.AppShell = { closeSidebar: () => setSidebarOpen(false) };

  const splash = document.getElementById('startupSplash');
  if (!splash) return;

  let dismissed = false;
  let fallbackTimer;

  function dismissSplash(force = false) {
    if (dismissed) return;
    dismissed = true;
    clearTimeout(fallbackTimer);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = force || reduced ? 0 : 180;

    window.setTimeout(() => {
      if (!splash.isConnected) return;
      splash.classList.add('is-leaving');
      window.setTimeout(() => splash.remove(), reduced ? 180 : 650);
    }, delay);
  }

  if (document.readyState === 'complete') dismissSplash();
  else window.addEventListener('load', () => dismissSplash(), { once: true });

  // Safety fallback: avoid blocking the app indefinitely.
  fallbackTimer = window.setTimeout(() => dismissSplash(true), 10000);
})();
