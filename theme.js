// Loaded in <head> on both pages, before the page paints.
// Without a pick the CSS follows the device setting (prefers-color-scheme); a theme picked with the
// header button is kept in localStorage and set as data-theme on <html>.
(() => {
  const storageKey = 'lightwork-theme';
  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const valid = (value) => value === 'light' || value === 'dark';
  try {
    const saved = localStorage.getItem(storageKey);
    if (valid(saved)) root.dataset.theme = saved;
  } catch { /* Storage blocked: the button still switches the current page. */ }

  // Arriving through the page transition: skip the hero entrance so only the transition moves.
  window.addEventListener('pagereveal', (event) => { if (event.viewTransition) root.classList.add('vt'); });

  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);
  function sync() {
    const dark = isDark();
    const button = document.querySelector('.theme-toggle');
    if (button) {
      button.setAttribute('aria-pressed', String(dark));
      button.title = dark ? '라이트 모드로 보기' : '다크 모드로 보기';
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#061a33' : '#0b2b54';
  }

  systemDark.addEventListener?.('change', sync);
  // A pick made in another tab applies here too.
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    if (valid(event.newValue)) root.dataset.theme = event.newValue;
    else delete root.dataset.theme;
    sync();
  });
  document.addEventListener('DOMContentLoaded', () => {
    sync();
    document.querySelector('.theme-toggle')?.addEventListener('click', () => {
      const next = isDark() ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem(storageKey, next); } catch { /* Kept for this page only. */ }
      sync();
    });
  });
})();
