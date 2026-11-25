// Portfolio page (portfolio.html): header menu, filters, timeline dots, year spines and the photo viewer.
// The records themselves come from content/portfolio.json (scripts/portfolio.mjs); the theme button is in theme.js.
(() => {
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => mq.matches;

  // Header
  const header = document.querySelector('.site-header');
  const onScrollHeader = () => header.classList.toggle('scrolled', scrollY > 8);
  const menuBtn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');
  const setMenu = (open) => { menuBtn.setAttribute('aria-expanded', String(open)); nav.classList.toggle('open', open); };
  menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

  // Spines fill as the reader moves through each year; record dots light up when passed.
  const years = [...document.querySelectorAll('section.year')];
  const recs = [...document.querySelectorAll('.rec')];
  function updateSpines() {
    const mid = innerHeight * 0.62;
    years.forEach((y) => {
      if (y.hidden) return;
      const list = y.querySelector('.recs');
      const r = list.getBoundingClientRect();
      const p = reduced() ? 1 : Math.max(0, Math.min(1, (mid - r.top) / r.height));
      list.style.setProperty('--p', p.toFixed(3));
    });
    recs.forEach((rec) => { if (!rec.hidden) rec.classList.toggle('seen', reduced() || rec.getBoundingClientRect().top + 30 < mid); });
  }
  let ticking = false;
  addEventListener('scroll', () => {
    onScrollHeader();
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; updateSpines(); });
  }, { passive: true });
  addEventListener('resize', updateSpines);

  // Filters: the buttons stay hidden without JavaScript, where every record is simply listed.
  const filterGroup = document.querySelector('.filters');
  if (filterGroup) filterGroup.hidden = false;
  const chips = [...document.querySelectorAll('.filters button')];
  const dots = [...document.querySelectorAll('.dot')];
  const total = document.querySelector('.f-total');
  function applyFilter(cat, animate) {
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === cat)));
    const shown = [];
    recs.forEach((r) => { const on = !cat || r.dataset.cat === cat; r.hidden = !on; if (on) shown.push(r); });
    years.forEach((y) => {
      const n = y.querySelectorAll('.rec:not([hidden])').length;
      y.hidden = n === 0;
      y.querySelector('.year-count').textContent = n + '건';
    });
    dots.forEach((d) => d.classList.toggle('dim', !!cat && d.dataset.cat !== cat));
    if (total) total.textContent = (cat ? cat + ' ' : '') + '기록 ' + shown.length + '건';
    if (animate && !reduced()) {
      shown.forEach((r, i) => r.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 440, delay: Math.min(i, 8) * 55, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }));
    }
    updateSpines();
  }
  chips.forEach((c) => c.addEventListener('click', () => applyFilter(c.dataset.filter, true)));

  // Ribbon dots jump to their record.
  dots.forEach((d) => d.addEventListener('click', (e) => {
    const rec = document.getElementById(d.getAttribute('href').slice(1));
    if (!rec) return;
    e.preventDefault();
    if (rec.hidden) applyFilter('', false);
    rec.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
    rec.focus({ preventScroll: true });
    rec.classList.remove('flash'); void rec.offsetWidth; rec.classList.add('flash');
  }));

  // Arriving from the home page's recent records (portfolio.html#rec-N): mark that record.
  function arrive() {
    const rec = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (!rec || !rec.classList.contains('rec')) return;
    if (rec.hidden) applyFilter('', false);
    rec.focus({ preventScroll: true });
    rec.classList.remove('flash'); void rec.offsetWidth; rec.classList.add('flash');
  }
  arrive();
  addEventListener('hashchange', arrive);

  // Reveal: visible at rest; items that scroll in from below get a short entrance.
  if (!reduced() && 'IntersectionObserver' in window && Element.prototype.animate) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      en.target.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    }), { threshold: 0.1 });
    document.querySelectorAll('.rec, .year-side, .p-cta').forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) io.observe(el); });
  }

  // Photo viewer: opens on the pressed photo and lists every photo of that record.
  const viewer = document.querySelector('.viewer');
  const vImg = viewer.querySelector('.v-img');
  const vTitle = viewer.querySelector('#v-title');
  const vCount = viewer.querySelector('.v-count');
  const vCap = viewer.querySelector('.v-cap');
  const strip = viewer.querySelector('.v-strip');
  const navBtns = viewer.querySelectorAll('.v-nav');
  let photos = []; let index = 0; let trigger = null;
  function show(i, dir) {
    index = (i + photos.length) % photos.length;
    const p = photos[index];
    vImg.src = p.src; vImg.alt = p.alt;
    vCap.textContent = p.caption || p.alt;
    vCount.textContent = (index + 1) + ' / ' + photos.length;
    [...strip.children].forEach((b, k) => b.setAttribute('aria-current', String(k === index)));
    if (dir && !reduced() && vImg.animate) vImg.animate([{ opacity: 0, transform: 'translateX(' + (dir * 28) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' });
    const cur = strip.children[index];
    if (cur) {
      const box = cur.getBoundingClientRect(); const frame = strip.getBoundingClientRect();
      if (box.left < frame.left || box.right > frame.right) strip.scrollLeft += box.left - frame.left - (frame.width - box.width) / 2;
    }
  }
  document.addEventListener('click', (e) => {
    const link = e.target.closest('.rec-media a[data-index]');
    if (!link) return;
    e.preventDefault();
    const media = link.closest('.rec-media');
    photos = JSON.parse(media.dataset.photos);
    vTitle.textContent = media.dataset.title;
    strip.replaceChildren(...photos.map((p, k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', '사진 ' + (k + 1) + ': ' + p.alt);
      const im = document.createElement('img'); im.src = p.src; im.alt = ''; im.loading = 'lazy';
      b.append(im); b.addEventListener('click', () => show(k, k > index ? 1 : -1));
      return b;
    }));
    navBtns.forEach((b) => { b.hidden = photos.length < 2; });
    strip.hidden = photos.length < 2;
    trigger = link;
    viewer.showModal();
    document.body.classList.add('dialog-open');
    show(Number(link.dataset.index) || 0, 0);
  });
  viewer.querySelector('.v-prev').addEventListener('click', () => show(index - 1, -1));
  viewer.querySelector('.v-next').addEventListener('click', () => show(index + 1, 1));
  viewer.querySelector('.v-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1, -1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1, 1); }
  });
  viewer.addEventListener('close', () => { document.body.classList.remove('dialog-open'); if (trigger) trigger.focus(); });

  onScrollHeader();
  updateSpines();
})();
