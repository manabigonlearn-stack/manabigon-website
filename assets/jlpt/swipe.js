(async () => {
  const deck = document.querySelector('.deck');
  if (!deck) return;
  try {
    await import('/assets/jlpt/chapters.js');
  } catch (error) {
    console.error('Could not initialize JLPT chapters', error);
  }
  if (deck.hasAttribute('data-disable-swipe') || !window.PointerEvent) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let drag, pending, suppressClickUntil = 0;
  let remotePage;

  function activeCard() {
    const target = document.getElementById(location.hash.slice(1));
    return target?.matches('.card') ? target : deck.querySelector('.card.start');
  }
  function targetCard(url) {
    if (url.pathname === location.pathname) return document.getElementById(url.hash.slice(1));
    return remotePage?.path === url.pathname && remotePage.doc?.getElementById(url.hash.slice(1));
  }
  function prepareCard() {
    const card = activeCard();
    if (!card || deck.hidden) return;
    const flash = card.querySelector('details.flash');
    if (!flash.parentElement.matches('.jlpt-face')) {
      const face = document.createElement('div');
      face.className = 'jlpt-face';
      flash.before(face);
      face.append(flash);
    }
    const hint = card.querySelector('.flash .hint');
    if (hint) hint.textContent = 'Ketuk untuk melihat jawaban · Geser untuk pindah kartu';
    const external = [...card.querySelectorAll('nav a')].find(a => a.pathname !== location.pathname);
    if (!external || external.origin !== location.origin || remotePage?.path === external.pathname) return;
    const entry = {path: external.pathname};
    remotePage = entry;
    fetch(entry.path).then(response => response.ok ? response.text() : '')
      .then(markup => { if (markup && remotePage === entry) entry.doc = new DOMParser().parseFromString(markup, 'text/html'); })
      .catch(() => { if (remotePage === entry) remotePage = null; });
  }

  function clean() {
    if (!drag) return;
    clearTimeout(drag.timer);
    if (drag.frame) cancelAnimationFrame(drag.frame);
    drag.face.style.transform = '';
    drag.face.style.transition = '';
    drag.peek?.remove();
    deck.classList.remove('jlpt-dragging');
    drag = null;
  }
  function preview(direction) {
    if (drag.direction === direction) return;
    drag.direction = direction;
    drag.peek?.remove();
    drag.peek = null;
    drag.link = drag.card.querySelector(direction < 0 ? 'nav a.next' : 'nav a.back');
    if (!drag.link) return;
    const next = targetCard(drag.link);
    if (!next) return;
    const peek = document.createElement('div');
    peek.className = 'jlpt-peek';
    peek.inert = true;
    peek.setAttribute('aria-hidden', 'true');
    const flash = next.querySelector('details.flash').cloneNode(true);
    flash.open = false;
    // Only the face of the incoming card is visible while dragging.
    flash.querySelector('.example')?.remove();
    peek.append(flash);
    peek.style.top = drag.face.offsetTop + 'px';
    drag.face.after(peek);
    drag.peek = peek;
  }
  function position(dx) {
    const width = drag.face.offsetWidth;
    const x = Math.max(-width, Math.min(width, drag.link ? dx : dx * .18));
    drag.face.style.transform = 'translateX(' + x + 'px)';
    if (drag.peek) drag.peek.style.transform = 'translateX(' + (x - drag.direction * (width + 12)) + 'px)';
  }

  function finish(go) {
    if (!drag || drag.settling) return;
    const state = drag;
    state.settling = true;
    const link = go && state.link;
    function done() {
      if (drag !== state) return;
      clean();
      if (!link) return;
      if (link.pathname !== location.pathname) {
        location.assign(link.href);
      } else if (link.hash !== location.hash) {
        // Native fragment navigation updates the deck's CSS :target and browser history.
        const top = scrollY;
        if (state.face.getBoundingClientRect().top >= 0) {
          window.addEventListener('hashchange', () => window.scrollTo({top, behavior: 'instant'}), {once: true});
        }
        location.hash = link.hash;
      }
    }
    if (reducedMotion.matches) { done(); return; }
    state.face.style.transition = 'transform 165ms ease-out';
    if (state.peek) state.peek.style.transition = state.face.style.transition;
    position(link ? state.direction * (state.face.offsetWidth + 12) : 0);
    state.timer = setTimeout(done, 175);
  }

  deck.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || drag || e.target.closest('button,a,input,select,textarea')) return;
    const face = e.target.closest('.jlpt-face');
    if (!face) return;
    pending = {id: e.pointerId, x: e.clientX, y: e.clientY, start: performance.now(), face, card: face.closest('.card')};
    suppressClickUntil = 0;
  });
  window.addEventListener('pointerdown', e => {
    if (e.isPrimary) return;
    pending = null;
    if (drag) finish(false);
  }, true);
  window.addEventListener('pointermove', e => {
    const state = drag || pending;
    if (!state || state.id !== e.pointerId || state.settling) return;
    const dx = e.clientX - state.x, dy = e.clientY - state.y;
    if (!drag) {
      if (Math.abs(dy) >= 10 && Math.abs(dy) >= Math.abs(dx)) { pending = null; return; }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
      drag = state;
      pending = null;
      deck.classList.add('jlpt-dragging');
      state.face.setPointerCapture?.(e.pointerId);
    }
    if (dx) preview(dx < 0 ? -1 : 1);
    state.dx = dx;
    if (!state.frame) state.frame = requestAnimationFrame(() => {
      state.frame = 0;
      if (drag === state && !state.settling) position(state.dx);
    });
  });
  window.addEventListener('pointerup', e => {
    if (pending?.id === e.pointerId) pending = null;
    if (!drag || drag.id !== e.pointerId || drag.settling) return;
    suppressClickUntil = performance.now() + 400;
    const dx = e.clientX - drag.x;
    const width = drag.face.offsetWidth;
    const fast = Math.abs(dx) >= 32 && Math.abs(dx) / Math.max(1, performance.now() - drag.start) > .45;
    if (dx) preview(dx < 0 ? -1 : 1);
    finish(fast || Math.abs(dx) >= Math.min(84, width * .19));
  });
  window.addEventListener('pointercancel', e => {
    if (pending?.id === e.pointerId) pending = null;
    if (drag?.id === e.pointerId) finish(false);
  });
  deck.addEventListener('click', e => {
    if (performance.now() < suppressClickUntil && e.detail !== 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('hashchange', () => { pending = null; clean(); prepareCard(); });
  window.addEventListener('pagehide', () => { pending = null; clean(); });
  prepareCard();
})();
