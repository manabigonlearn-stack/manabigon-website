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
