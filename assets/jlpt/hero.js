(() => {
  const banner = document.querySelector('.jlpt-banner');
  if (!banner) return;

  const scenes = [...banner.querySelectorAll('.jlpt-scene')];
  const slides = [...banner.querySelectorAll('.jlpt-copy')];
  const markers = [...banner.querySelectorAll('[data-slide]')];
  const playback = banner.querySelector('.jlpt-playback');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let playing = !reduced.matches;
  let timer;
  let startTouch;

  function show(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      const active = current === i;
      slide.hidden = !active;
      scenes[i].classList.toggle('is-current', active);
      if (active) markers[i].setAttribute('aria-current', 'true');
      else markers[i].removeAttribute('aria-current');
    });
  }

  function schedule() {
    clearInterval(timer);
    if (playing && !document.hidden) timer = setInterval(() => show(current + 1), 7500);
  }

  function setPlaying(enabled) {
    playing = enabled;
    playback.dataset.playing = String(playing);
    playback.setAttribute('aria-label', playing ? 'Jeda pergantian slide' : 'Putar slide otomatis');
    banner.querySelector('.jlpt-stories').setAttribute('aria-live', playing ? 'off' : 'polite');
    schedule();
  }

  function choose(index) {
    setPlaying(false);
    show(index);
  }

  markers.forEach((marker, i) => marker.addEventListener('click', () => choose(i)));
  banner.querySelector('.jlpt-prev').addEventListener('click', () => choose(current - 1));
  banner.querySelector('.jlpt-next').addEventListener('click', () => choose(current + 1));
  playback.addEventListener('click', () => setPlaying(!playing));

  banner.addEventListener('focusin', event => {
    if (!banner.contains(event.relatedTarget) && event.target.matches(':focus-visible')) setPlaying(false);
  });
  banner.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    choose(current + (event.key === 'ArrowRight' ? 1 : -1));
    if (event.target.hasAttribute('data-slide')) markers[current].focus();
  });
  banner.addEventListener('touchstart', event => {
    startTouch = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  banner.addEventListener('touchcancel', () => { startTouch = null; });
  banner.addEventListener('touchend', event => {
    if (!startTouch) return;
    const dx = event.changedTouches[0].clientX - startTouch.clientX;
    const dy = event.changedTouches[0].clientY - startTouch.clientY;
    startTouch = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) choose(current + (dx < 0 ? 1 : -1));
  }, {passive: true});
  reduced.addEventListener('change', () => { if (reduced.matches) setPlaying(false); });
  document.addEventListener('visibilitychange', schedule);
  banner.querySelector('.jlpt-controls').hidden = false;
  setPlaying(playing);
})();
