(() => {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/assets/i18n/language.css';
  const script = document.createElement('script');
  script.src = '/assets/i18n/language.js';
  const audio = document.createElement('script');
  audio.src = '/assets/jlpt/pronunciation.js';
  const swipe = document.createElement('script');
  swipe.src = '/assets/jlpt/swipe.js';
  document.head.append(css, script, audio, swipe);
})();
function resetAnswer() {
  const current = document.querySelector('.card:target') || document.querySelector('.card.start');
  document.querySelector('.picker').open = false;
  current.querySelector('details').open = false;
  current.querySelector('summary').focus({preventScroll:true});
}
document.querySelector('.picker').addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link && link.pathname === location.pathname && link.hash === location.hash) resetAnswer();
});
window.addEventListener('hashchange', resetAnswer);
