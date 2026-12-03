/* Keep the original links and their handlers when they move between the row and the menu. */
export function fitHeaderLinks(bar) {
  const nav = bar.querySelector(':scope > nav');
  const links = nav ? [...nav.querySelectorAll(':scope > a:not(.account)')] : [...bar.querySelectorAll(':scope > .jlpt-link')];
  if (!links.length) return;

  const language = bar.querySelector('.mb-language');
  if (nav) {
    const account = nav.querySelector(':scope > .account');
    if (account) bar.append(account);
    nav.classList.add('header-inline-nav');
    bar.insertBefore(nav, language);
  }
  const slots = links.map(link => {
    const marker = document.createComment('header link');
    link.before(marker);
    return {link, marker};
  });
  const more = document.createElement('div');
  more.className = 'header-overflow';
  more.hidden = true;
  more.innerHTML = '<button class="menu-toggle" type="button" aria-controls="mb-extra-links" aria-expanded="false" aria-label="Buka menu"><span aria-hidden="true"></span></button><nav id="mb-extra-links" aria-label="Navigasi utama" hidden></nav>';
  const button = more.querySelector('button');
  const panel = more.querySelector('nav');
  bar.append(more);

  function setOpen(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
  }
  button.addEventListener('click', () => setOpen(panel.hidden));
  document.addEventListener('click', event => {
    if (!panel.hidden && (!more.contains(event.target) || event.target.closest('a'))) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      button.focus();
    }
  });
  more.addEventListener('focusout', event => {
    if (event.relatedTarget && !more.contains(event.relatedTarget) && !panel.hidden) setOpen(false);
  });

  function layout() {
    const active = document.activeElement;
    const limit = bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingRight);
    const fits = () => [...bar.children].every(el => !el.getClientRects().length || el.getBoundingClientRect().right <= limit + 0.5);
    const wasOpen = !panel.hidden;

    bar.classList.add('header-measuring');
    for (const {link, marker} of slots) {
      if (link.parentElement === panel) marker.after(link);
    }
    nav?.classList.remove('header-nav-empty');
    more.hidden = true;
    if (!fits()) {
      more.hidden = false;
      for (let i = slots.length - 1; i >= 0; i--) {
        const link = slots[i].link;
        if (link.hidden) continue;
        panel.prepend(link);
        if (nav && !nav.querySelector(':scope > a:not([hidden])')) nav.classList.add('header-nav-empty');
        if (fits()) break;
      }
      more.hidden = !panel.childElementCount;
    }
    bar.classList.remove('header-measuring');
    if (more.hidden && wasOpen) setOpen(false);
    if (bar.contains(active) && active !== document.activeElement) {
      const fallback = more.hidden ? bar.querySelector('.brand') : button;
      (active.getClientRects().length ? active : fallback).focus({preventScroll: true});
    }
  }

  new ResizeObserver(layout).observe(bar);
  document.addEventListener('mb-language-change', layout);
  const observer = new MutationObserver(layout);
  for (const link of [...links, bar.querySelector('.account, .navcta')].filter(Boolean)) {
    observer.observe(link, {attributes:true, attributeFilter:['hidden'], subtree:true, childList:true, characterData:true});
  }
  document.fonts?.ready.then(layout);
  document.fonts?.addEventListener('loadingdone', layout);
  window.addEventListener('pageshow', () => {setOpen(false); layout();});
  layout();
}
