// Home page (index.html): header menu, motion toggle, product demos, screen tabs, lightbox and hero mesh.
// The theme button is handled by theme.js, shared with the portfolio page.
(() => {
  const root = document.documentElement;
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const state = { reduced: mq.matches, paused: false };
  const onMq = (e) => { state.reduced = e.matches; };
  if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);

  // Header
  const header = document.querySelector('.site-header');
  const onScroll = () => header.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const menuBtn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');
  const setMenu = (open) => { menuBtn.setAttribute('aria-expanded', String(open)); nav.classList.toggle('open', open); };
  menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

  // Where am I: the menu underlines the part of the page being read (the portfolio page marks its own item).
  const spyLinks = [...nav.querySelectorAll('a[data-spy]')];
  const spyParts = [['about', 'about'], ['products', 'products'], ['minwon', 'products'], ['lightwork', 'products'], ['docfind', 'products'], ['records', 'records'], ['contact', null]]
    .map(([id, group]) => ({ el: document.getElementById(id), group })).filter((p) => p.el);
  let spyQueued = false;
  function spy() {
    spyQueued = false;
    const line = innerHeight * 0.4;
    let current = null;
    for (const p of spyParts) if (p.el.getBoundingClientRect().top <= line) current = p.group;
    spyLinks.forEach((a) => a.classList.toggle('on', a.dataset.spy === current));
  }
  addEventListener('scroll', () => { if (!spyQueued) { spyQueued = true; requestAnimationFrame(spy); } }, { passive: true });
  addEventListener('resize', spy);
  spy();

  // Global pause
  const motionBtn = document.querySelector('.motion-toggle');
  motionBtn.addEventListener('click', () => {
    state.paused = !state.paused;
    root.classList.toggle('paused', state.paused);
    motionBtn.setAttribute('aria-pressed', String(state.paused));
    motionBtn.querySelector('span').textContent = state.paused ? '움직임 다시 켜기' : '움직임 멈추기';
  });

  // Timing helpers: waits only advance while the demo is on screen and motion is allowed.
  function makeCtl(el) {
    const ctl = { visible: false };
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { ctl.visible = en.isIntersecting; }, { threshold: 0.3 }).observe(el);
    else ctl.visible = true;
    ctl.wait = (ms) => new Promise((res) => {
      if (state.reduced) return res();
      let left = ms; let last = performance.now();
      const tick = (now) => {
        if (state.reduced) return res();
        if (ctl.visible && !state.paused) left -= now - last;
        last = now;
        if (left <= 0) res(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    ctl.until = () => new Promise((res) => {
      const tick = () => (ctl.visible && !state.reduced && !state.paused) ? res() : setTimeout(tick, 250);
      tick();
    });
    return ctl;
  }

  // 민원팩토리 pipeline demo
  (function mfDemo() {
    const pipe = document.querySelector('.pipe');
    const rail = [...document.querySelectorAll('.rail li')];
    const src = pipe.querySelector('.src');
    const rows = [...pipe.querySelectorAll('.ai-row')];
    const links = [...pipe.querySelectorAll('.link')];
    const draft = pipe.querySelector('.draft');
    const lines = [...draft.querySelectorAll('.dl')].map((el) => {
      const t = el.querySelector('.t');
      return { el, t, r: el.querySelector('.r'), s: t.textContent };
    });
    const caret = document.createElement('i');
    caret.className = 'caret';
    const gen = draft.querySelector('.gen');
    const stamp = draft.querySelector('.stamp');
    const ctl = makeCtl(pipe);
    const setRail = (n) => rail.forEach((li, i) => { li.classList.toggle('on', i === n); li.classList.toggle('done', i < n); });
    // Show the first n characters of a line; the rest stays in place but transparent.
    const put = (ln, n) => { ln.t.textContent = ln.s.slice(0, n); ln.r.textContent = ln.s.slice(n); ln.t.after(caret); };
    function rest() {
      pipe.classList.remove('running', 'fade'); setRail(-1);
      lines.forEach((ln) => { put(ln, ln.s.length); ln.el.classList.add('on'); });
      gen.textContent = 'DRAFT READY'; draft.classList.remove('active');
      src.classList.remove('scanning', 'marked'); rows.forEach((r) => r.classList.add('in')); links.forEach((l) => l.classList.remove('live')); stamp.classList.add('in');
    }
    async function run() {
      for (;;) {
        if (state.reduced) { rest(); }
        await ctl.until();
        pipe.classList.add('running');
        rows.forEach((r) => r.classList.remove('in')); links.forEach((l) => l.classList.remove('live'));
        lines.forEach((ln) => { put(ln, 0); ln.el.classList.remove('on'); }); lines[0].t.after(caret);
        stamp.classList.remove('in'); gen.textContent = 'WAITING'; draft.classList.remove('active');
        src.classList.remove('marked'); src.classList.remove('scanning'); void src.offsetWidth;
        setRail(0); src.classList.add('scanning');
        await ctl.wait(1500);
        src.classList.add('marked'); src.classList.remove('scanning');
        links[0].classList.add('live'); setRail(1);
        await ctl.wait(450);
        for (const r of rows) { r.classList.add('in'); await ctl.wait(700); }
        links[1].classList.add('live'); setRail(2); draft.classList.add('active'); gen.textContent = 'GENERATING';
        await ctl.wait(500);
        for (const ln of lines) {
          ln.el.classList.add('on');
          for (let i = 1; i <= ln.s.length; i++) { put(ln, i); await ctl.wait(16); }
          await ctl.wait(180);
        }
        gen.textContent = 'DRAFT READY'; setRail(3); draft.classList.remove('active');
        await ctl.wait(450);
        stamp.classList.add('in');
        await ctl.wait(4200);
        pipe.classList.add('fade'); await ctl.wait(450); pipe.classList.remove('fade');
        if (state.reduced) rest();
      }
    }
    rest(); run();
  })();

  // 라이트워크 AI 비서 demo
  (function agentDemo() {
    const panel = document.querySelector('.agent');
    const composer = panel.querySelector('.composer .txt');
    const user = panel.querySelector('.msg.user');
    const ai = panel.querySelector('.msg.ai');
    const items = [...ai.querySelectorAll('.plan li')];
    const done = ai.querySelector('.done-row');
    const text = user.textContent.trim();
    const ctl = makeCtl(panel);
    function rest() {
      panel.classList.remove('running'); composer.textContent = '';
      user.classList.add('in'); ai.classList.add('in'); ai.classList.remove('is-thinking');
      items.forEach((li) => { li.classList.add('in', 'ok'); li.classList.remove('run'); });
      done.classList.add('in');
    }
    async function run() {
      for (;;) {
        if (state.reduced) rest();
        await ctl.until();
        panel.classList.add('running');
        user.classList.remove('in'); ai.classList.remove('in'); done.classList.remove('in');
        items.forEach((li) => li.classList.remove('in', 'ok', 'run'));
        composer.textContent = '';
        await ctl.wait(600);
        for (let i = 1; i <= text.length; i++) { composer.textContent = text.slice(0, i); await ctl.wait(text[i - 1] === ' ' ? 20 : 42); }
        await ctl.wait(450);
        composer.textContent = ''; user.classList.add('in');
        await ctl.wait(500);
        ai.classList.add('in', 'is-thinking');
        await ctl.wait(1200);
        ai.classList.remove('is-thinking');
        for (const li of items) { await ctl.wait(380); li.classList.add('in'); }
        // The plan runs on its own, one step after another.
        await ctl.wait(600);
        for (const li of items) { li.classList.add('run'); await ctl.wait(750); li.classList.remove('run'); li.classList.add('ok'); }
        await ctl.wait(250);
        done.classList.add('in');
        await ctl.wait(4200);
        if (state.reduced) rest();
      }
    }
    rest(); run();
  })();

  // Screen tabs. A tab list with the "auto" class advances with a progress bar and stops once the viewer picks a tab
  // (라이트워크); without it the screen changes only when picked (문서찾).
  function screens(wrap, product) {
    const list = wrap.querySelector('[role="tablist"]');
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const panel = wrap.querySelector('[role="tabpanel"]');
    const imgs = [...panel.querySelectorAll('img')];
    let current = 0;
    function select(n, focus) {
      current = (n + tabs.length) % tabs.length;
      tabs.forEach((t, i) => {
        const on = i === current;
        t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; t.classList.remove('timing');
      });
      imgs.forEach((im, i) => im.classList.toggle('on', i === current));
      panel.setAttribute('aria-labelledby', tabs[current].id);
      if (focus) tabs[current].focus();
      if (list.classList.contains('auto') && !state.reduced) { void tabs[current].offsetWidth; tabs[current].classList.add('timing'); }
    }
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => { list.classList.remove('auto'); select(i); });
      t.querySelector('.bar').addEventListener('animationend', () => { if (list.classList.contains('auto')) select(current + 1); });
    });
    list.addEventListener('keydown', (e) => {
      const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (k) { e.preventDefault(); list.classList.remove('auto'); select(current + k, true); }
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); list.classList.remove('auto'); select(e.key === 'Home' ? 0 : tabs.length - 1, true); }
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => wrap.classList.toggle('inview', en.isIntersecting), { threshold: 0.35 }).observe(wrap);
    else wrap.classList.add('inview');
    if (state.reduced) list.classList.remove('auto');
    select(0);
    panel.querySelector('.shot-btn').addEventListener('click', (e) => {
      const btn = e.currentTarget; const img = imgs[current];
      btn.dataset.full = img.getAttribute('src'); btn.dataset.alt = img.alt;
      btn.dataset.title = `${product} · ${tabs[current].firstChild.textContent.trim()}`;
    }, true);
  }
  screens(document.querySelector('.lw-screens'), '라이트워크 프로그램');
  screens(document.querySelector('.df-shots'), '문서찾');

  // Lightbox
  (function lightbox() {
    const dlg = document.querySelector('.lightbox');
    const img = dlg.querySelector('img');
    const title = dlg.querySelector('#lb-title');
    const cap = dlg.querySelector('.lb-cap');
    let last = null;
    document.querySelectorAll('.shot-btn').forEach((btn) => btn.addEventListener('click', () => {
      const inner = btn.querySelector('img');
      img.src = btn.dataset.full || inner.getAttribute('src');
      img.alt = btn.dataset.alt || inner.alt;
      title.textContent = btn.dataset.title || '화면 크게 보기';
      cap.textContent = btn.dataset.cap || '';
      last = btn;
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    }));
    dlg.querySelector('.lb-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { if (last) last.focus(); });
  })();

  // Copy e-mail
  (function copyEmail() {
    const btn = document.getElementById('copy-email');
    const text = document.getElementById('email-text');
    btn.addEventListener('click', () => {
      const done = () => { btn.textContent = '복사 완료'; setTimeout(() => { btn.textContent = '주소 복사'; }, 1800); };
      const fallback = () => { const r = document.createRange(); r.selectNodeContents(text); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = '자동 복사하지 못했습니다. 선택된 주소를 직접 복사해 주세요.'; };
      try { navigator.clipboard.writeText(text.textContent.trim()).then(done, fallback); } catch (e) { fallback(); }
    });
  })();

  // Pointer glow on cards
  document.querySelectorAll('.cap, .prod').forEach((el) => el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`);
  }));

  // Reveal: content is visible at rest; elements that scroll in from below get a short entrance.
  (function reveal() {
    if (state.reduced || !('IntersectionObserver' in window) || !Element.prototype.animate) return;
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      if (state.reduced || state.paused) return;
      const d = Number(en.target.dataset.delay || 0);
      en.target.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: d, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    }), { threshold: 0.12 });
    document.querySelectorAll('[data-reveal]').forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) io.observe(el); });
  })();

  // Hero mesh: drifting nodes with links, travelling pulses and a pointer halo.
  (function mesh() {
    const cv = document.querySelector('.hero .mesh');
    const hero = cv.parentElement;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const rgb = getComputedStyle(root).getPropertyValue('--mesh-rgb').trim() || '110, 215, 205';
    const LINK = 132;
    let w = 0; let h = 0; let pts = []; let pulses = []; let pointer = null; let visible = true; let lastT = 0; let spawn = 0; let raf = 0;
    function resize() {
      const r = hero.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.max(24, Math.min(92, Math.round((w * h) / 15000)));
      pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.2, vy: (Math.random() - 0.5) * 0.2, r: Math.random() * 1.3 + 0.7 }));
      pulses = []; draw(0);
    }
    function neighbour(a) {
      const near = pts.filter((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < LINK);
      return near[Math.floor(Math.random() * near.length)];
    }
    function draw(dt) {
      ctx.clearRect(0, 0, w, h);
      if (dt) for (const p of pts) {
        p.x += p.vx * dt * 0.06; p.y += p.vy * dt * 0.06;
        if (p.x < -10) p.x = w + 10; if (p.x > w + 10) p.x = -10; if (p.y < -10) p.y = h + 10; if (p.y > h + 10) p.y = -10;
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j]; const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < LINK) { ctx.strokeStyle = `rgba(${rgb}, ${(1 - d / LINK) * 0.22})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
        if (pointer) {
          const d = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (d < 170) { ctx.strokeStyle = `rgba(${rgb}, ${(1 - d / 170) * 0.45})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(pointer.x, pointer.y); ctx.stroke(); }
        }
      }
      for (const p of pts) { ctx.fillStyle = `rgba(${rgb}, .55)`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
      for (const q of pulses) {
        q.t += dt / 950;
        const x = q.a.x + (q.b.x - q.a.x) * q.t; const y = q.a.y + (q.b.y - q.a.y) * q.t;
        ctx.strokeStyle = `rgba(${rgb}, .55)`; ctx.beginPath(); ctx.moveTo(q.a.x, q.a.y); ctx.lineTo(q.b.x, q.b.y); ctx.stroke();
        const g = ctx.createRadialGradient(x, y, 0, x, y, 9); g.addColorStop(0, `rgba(${rgb}, .95)`); g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      }
      pulses = pulses.filter((q) => q.t < 1);
    }
    function frame(t) {
      raf = 0;
      const dt = lastT ? Math.min(t - lastT, 50) : 16; lastT = t;
      spawn -= dt;
      if (spawn <= 0 && pts.length) { const a = pts[Math.floor(Math.random() * pts.length)]; const b = neighbour(a); if (b) pulses.push({ a, b, t: 0 }); spawn = 520; }
      draw(dt);
      loop();
    }
    function loop() {
      if (raf) return;
      if (visible && !state.reduced && !state.paused && !document.hidden) raf = requestAnimationFrame(frame);
      else { lastT = 0; setTimeout(loop, 300); }
    }
    hero.addEventListener('pointermove', (e) => { const r = hero.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top }; });
    hero.addEventListener('pointerleave', () => { pointer = null; });
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(hero); else addEventListener('resize', resize);
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(hero);
    resize(); loop();
  })();
})();
