(() => {
  const route = location.pathname.match(/^\/jlpt\/(n[1-5])\/(flashcard-kanji|latihan-\d+)(?:\.html)?\/?$/);
  if (!route) return;

  const [, level, currentPage] = route;
  const deck = document.querySelector('.deck');
  const cards = [...deck.querySelectorAll('.card')].sort((a, b) => number(a) - number(b));
  const levelPath = '/jlpt/' + level + '/';
  const overviewUrl = levelPath + 'flashcard-kanji.html';
  const params = new URLSearchParams(location.search);
  const chapterSize = 25;
  const levelCards = {n5: 100, n4: 200, n3: 650, n2: 1000, n1: 2000};
  const allIds = Array.from({length: levelCards[level]}, (_, index) => 'kartu-' + (index + 1));
  const chapterCount = Math.ceil(allIds.length / chapterSize);
  const chapter = Number(params.get('bab'));
  const inChapter = Number.isInteger(chapter) && chapter > 0 && chapter <= chapterCount;
  const storageKey = `manabigon-jlpt-${level}-mastery`;
  const mode = params.get('mode');
  const review = inChapter && ['latihan', 'semua'].includes(mode);

  // Keep existing links to individual cards and paginated decks working.
  if (!inChapter && (currentPage !== 'flashcard-kanji' || cards.some(card => '#' + card.id === location.hash))) return;

  const selectionIds = inChapter ? chapterCards(chapter) : [];
  if (inChapter && currentPage !== chapterPage(chapter)) {
    location.replace(chapterUrl(chapter, review ? mode : '') + location.hash);
    return;
  }
  const selection = cards.filter(card => selectionIds.includes(card.id));
  const picker = document.querySelector('.picker');
  const title = document.querySelector('main > h1');
  function section(tag, id) {
    const element = document.createElement(tag);
    element.id = id;
    element.hidden = true;
    return element;
  }
  const overview = section('section', 'jlpt-chapters');
  overview.setAttribute('aria-label', 'Bab flashcard');
  const header = section('section', 'jlpt-chapter-header');
  const chapterPicker = section('nav', 'jlpt-chapter-picker');
  chapterPicker.setAttribute('aria-label', 'Pilih kanji dalam bab');
  const result = section('section', 'jlpt-chapter-result');
  result.setAttribute('aria-labelledby', 'jlpt-result-title');
  picker.before(overview, header, chapterPicker, result);

  let saved;
  let storageFailed = false;
  try {
    saved = readProgress();
  } catch {
    storageFailed = true;
  }
  const mastered = new Set(allIds.filter(id => saved?.[id] === true));
  const queue = review ? selection.filter(card => mode === 'semua' || !mastered.has(card.id)) : [];
  let answered = 0;
  let known = 0;

  function readProgress() {
    const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }
  function number(card) {
    return Number(card.id.slice(6));
  }
  function chapterCards(value) {
    const start = (value - 1) * chapterSize;
    return allIds.slice(start, start + chapterSize);
  }
  function chapterPage(value) {
    // N1–N3 store two 25-card chapters per existing HTML page.
    const pageNumber = allIds.length > 200 ? Math.ceil(value / 2) : 1;
    return pageNumber === 1 ? 'flashcard-kanji' : 'latihan-' + String(pageNumber).padStart(2, '0');
  }
  function chapterUrl(value, mode = '') {
    return levelPath + chapterPage(value) + '.html?bab=' + value + (mode ? '&mode=' + mode : '');
  }
  function stats(items) {
    const count = items.filter(id => mastered.has(id)).length;
    return {count, total: items.length, percent: Math.round(count * 100 / items.length)};
  }
  function tally(items) {
    const {count, total, percent} = stats(items);
    return `<span>${count}/${total} kartu hafal</span><strong>${percent}%</strong>
      <progress aria-label="Progres hafalan" value="${count}" max="${total}"></progress>`;
  }
  function showOverview() {
    overview.hidden = false;
    overview.innerHTML = `<div class="jlpt-level-progress">${tally(allIds)}</div>
      <ol class="jlpt-chapter-list">${Array.from({length: chapterCount}, (_, index) => {
        const value = index + 1;
        const items = chapterCards(value);
        const {count, total} = stats(items);
        const started = items.some(id => typeof saved?.[id] === 'boolean');
        const state = count === total ? 'Selesai' : started ? 'Sedang dipelajari' : 'Belum dimulai';
        return `<li><a class="jlpt-chapter-tile" href="${chapterUrl(value)}">
          <span class="jlpt-chapter-name"><b>Bab ${value}</b><span class="jlpt-chapter-state">${state}</span></span>
          <span class="jlpt-chapter-meter">${tally(items)}</span>
        </a></li>`;
      }).join('')}</ol>`;
  }
  function buildChapterPicker() {
    for (const card of selection) {
      const link = document.createElement('a');
      link.href = '#' + card.id;
      link.lang = 'ja';
      link.textContent = card.querySelector('.term.prompt').textContent.trim();
      chapterPicker.append(link);
    }
    const finish = document.createElement('a');
    finish.href = '#selesai';
    finish.textContent = '🎉';
    finish.setAttribute('aria-label', 'Ringkasan bab');
    chapterPicker.append(finish);
    chapterPicker.hidden = false;
  }
  function updateChapterPicker() {
    const previous = chapterPicker.querySelector('[aria-current]');
    const current = [...chapterPicker.children].find(link => link.hash === location.hash);
    if (!current || previous === current) return;

    previous?.removeAttribute('aria-current');
    current.setAttribute('aria-current', 'step');
    const bounds = chapterPicker.getBoundingClientRect();
    const tile = current.getBoundingClientRect();
    if (tile.left < bounds.left || tile.right > bounds.right) {
      chapterPicker.scrollLeft += (tile.left + tile.right - bounds.left - bounds.right) / 2;
    }
  }
  function showResult() {
    const {count, total} = stats(selectionIds);
    const complete = count === total;
    const round = review && history.state?.jlptRound;
    const completed = round?.answered || 0;
    const remembered = round?.known || 0;
    const finishedRound = completed > 0;
    let heading = `Bab ${chapter} selesai!`;
    let message = 'Siap memantapkan yang sudah kamu pelajari?';
    let primaryUrl = chapterUrl(chapter, complete ? 'semua' : 'latihan');
    let primaryLabel = 'Belajar';

    if (review && complete) {
      message = `Hebat! Kamu sudah hafal semua ${total} kartu di bab ini.`;
      if (chapter < chapterCount) {
        primaryUrl = chapterUrl(chapter + 1);
        primaryLabel = `Lanjut ke Bab ${chapter + 1}`;
      } else {
        primaryLabel = 'Latih semua kartu';
      }
    } else if (review) {
      heading = 'Latihan selesai!';
      message = `Bagus, kamu sudah menuntaskan latihan ini. Tinggal ${total - count} kartu lagi untuk menuntaskan bab ini!`;
      primaryLabel = 'Ulangi yang belum hafal';
    }

    result.innerHTML = `<div class="jlpt-result-content">
      <span class="jlpt-result-emblem" aria-hidden="true">🎉</span>
      <h2 id="jlpt-result-title" tabindex="-1">${heading}</h2><p>${message}</p>
      <div class="jlpt-chapter-meter">${tally(selectionIds)}</div>
      ${finishedRound ? `<p class="jlpt-review-score">Sesi ini · Sudah hafal ${remembered} · Belum hafal ${completed - remembered}</p>` : ''}
      </div>
      <div class="jlpt-chapter-actions">
        <a href="${chapterUrl(chapter)}#${selection[0].id}">Mulai dari awal</a>
        <a class="jlpt-chapter-primary" href="${primaryUrl}">${primaryLabel}</a>
      </div>`;
    result.querySelector('h2').focus({preventScroll: true});
  }
  function render() {
    const current = document.getElementById(location.hash.slice(1));
    const finished = location.hash === '#selesai';
    deck.hidden = finished;
    result.hidden = !finished;
    header.innerHTML = `<div class="jlpt-chapter-links">
      <a class="jlpt-chapter-back" href="${overviewUrl}">← Daftar bab</a>
      ${review || finished ? '' : `<a class="jlpt-chapter-back" href="${chapterUrl(chapter, 'latihan')}">Latihan hafalan</a>`}
      </div>${finished ? '' : `<div class="jlpt-chapter-meter">${tally(selectionIds)}</div>`}
      ${storageFailed ? '<p role="status">Progres belum bisa disimpan di browser ini.</p>' : ''}`;

    if (!review) updateChapterPicker();
    if (finished) {
      if (review && answered && !history.state?.jlptRound) {
        history.replaceState({...history.state, jlptRound: {answered, known}}, '');
      }
      showResult();
      return;
    }

    const active = review ? queue[answered] : selection.includes(current) ? current : selection[0];
    if (!active || active !== current) {
      location.replace('#' + (active?.id || 'selesai'));
      return;
    }

    const position = review ? answered + 1 : selection.indexOf(active) + 1;
    const total = review ? queue.length : selection.length;
    const positionLabel = `Kartu ${position} dari ${total}`;
    active.setAttribute('aria-label', positionLabel);
    header.insertAdjacentHTML('beforeend', `<p class="jlpt-card-position">${positionLabel}</p>`);
    if (!review) return;

    header.insertAdjacentHTML('beforeend', `<p class="jlpt-review-score">Sudah hafal ${known} · Belum hafal ${answered - known}</p>`);
    reviewActions.hidden = false;
    active.append(reviewActions);
  }
  function grade(remembered) {
    const active = queue[answered];
    if (!active || '#' + active.id !== location.hash || deck.hidden) return;

    if (remembered) {
      mastered.add(active.id);
      known++;
    } else {
      mastered.delete(active.id);
    }
    try {
      // Read again so progress from other tabs on different cards is preserved.
      const latest = readProgress();
      latest[active.id] = remembered;
      localStorage.setItem(storageKey, JSON.stringify(latest));
      for (const id of allIds) {
        if (latest[id] === true) mastered.add(id);
        else mastered.delete(id);
      }
      storageFailed = false;
    } catch {
      storageFailed = true;
    }
    answered++;
    reviewActions.hidden = true;
    location.replace('#' + (queue[answered]?.id || 'selesai'));
  }

  picker.hidden = true;
  const intro = document.querySelector('.deck-intro');
  if (intro) intro.hidden = true;
  if (!inChapter) {
    deck.hidden = true;
    showOverview();
    window.addEventListener('pageshow', event => {
      if (event.persisted) location.reload();
    });
    return;
  }

  const reviewActions = document.createElement('div');
  reviewActions.className = 'jlpt-chapter-actions jlpt-review-actions';
  if (review) {
    deck.setAttribute('data-disable-swipe', '');
    reviewActions.innerHTML = '<button type="button">Belum hafal</button><button type="button" class="jlpt-chapter-primary">Sudah hafal</button>';
    reviewActions.firstElementChild.addEventListener('click', () => grade(false));
    reviewActions.lastElementChild.addEventListener('click', () => grade(true));
  }

  title.textContent = `JLPT ${level.toUpperCase()} · Bab ${chapter}`;
  header.hidden = false;
  if (!review) buildChapterPicker();
  deck.classList.add('jlpt-chapter-deck');
  for (const [index, card] of selection.entries()) {
    const nav = card.querySelector('nav');
    if (review) nav.hidden = true;
    else if (index === 0 && nav.querySelector('a.back')) {
      const back = document.createElement('span');
      back.className = 'back inactive';
      back.textContent = '← Sebelumnya';
      nav.querySelector('a.back').replaceWith(back);
    } else if (index === selection.length - 1) {
      const finish = document.createElement('a');
      finish.className = 'next';
      finish.href = '#selesai';
      finish.textContent = 'Selesai membaca';
      nav.querySelector('.next').replaceWith(finish);
    }
  }

  window.addEventListener('hashchange', render);
  render();
})();
