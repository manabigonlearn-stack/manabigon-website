import {kanjiEnrichmentIndex, kanjiLevelIndex, supplementalStart} from './kanji-level-index.js';

await (async () => {
  const route = location.pathname.match(/^\/jlpt\/(n[1-5])\/(flashcard-kanji|latihan-\d+)(?:\.html)?\/?$/);
  if (!route) return;

  const [, sourceLevel, currentPage] = route;
  const deck = document.querySelector('.deck');
  const cards = [...deck.querySelectorAll('.card')].sort((a, b) => cardNumber(a.id) - cardNumber(b.id));
  const params = new URLSearchParams(location.search);
  const chapterSize = 25;
  const coreCounts = {n5: 100, n4: 200, n3: 350, n2: 350, n1: 1000};
  // Original reinforcement cards repeat the same kanji in the same order.
  const variants = {
    n5: [['n3', 551], ['n2', 901], ['n1', 1901]],
    n4: [['n3', 351], ['n2', 701], ['n1', 1701]],
    n3: [['n2', 351], ['n1', 1351]],
    n2: [['n1', 1001]],
    n1: []
  };
  const cardReferences = new Map();
  const chapters = Object.fromEntries(Object.entries(kanjiLevelIndex).map(([level, groups]) => {
    const sourceGroups = [...Object.entries(groups), [level, kanjiEnrichmentIndex[level] || []]];
    const references = sourceGroups.flatMap(([source, numbers]) =>
      numbers.map(number => ({source, number, id: cardId(source, number)})));
    return [level, Array.from({length: Math.ceil(references.length / chapterSize)}, (_, index) => {
      const group = references.slice(index * chapterSize, (index + 1) * chapterSize);
      for (const ref of group) {
        ref.level = level;
        ref.chapter = index + 1;
        cardReferences.set(ref.id, ref);
      }
      return group;
    })];
  }));
  const chapter = Number(params.get('bab'));
  const level = sourceLevel;
  const overviewUrl = pageUrl(level, 'flashcard-kanji');
  const mode = params.get('mode');
  const inChapter = currentPage === 'flashcard-kanji' && params.get('level') === level &&
    Number.isInteger(chapter) && chapter > 0 && chapter <= chapters[level].length;
  const review = inChapter && ['latihan', 'semua'].includes(mode);
  const currentGroup = inChapter ? chapters[level][chapter - 1] : null;

  function cardNumber(id) {
    return Number(id.slice(6));
  }
  function cardId(source, number) {
    return `kartu-${source}-${number}`;
  }
  function cardPage(source, number) {
    if (source === 'n5' || source === 'n4' || number <= 50) return 'flashcard-kanji';
    return 'latihan-' + String(Math.ceil(number / 50)).padStart(2, '0');
  }
  function pageUrl(source, page) {
    return `/jlpt/${source}/${page}.html`;
  }
  function chapterUrl(value, studyMode = '', targetLevel = level) {
    return `${pageUrl(targetLevel, 'flashcard-kanji')}?level=${targetLevel}&bab=${value}${studyMode ? '&mode=' + studyMode : ''}`;
  }

  function locateCard(source, position) {
    const direct = cardReferences.get(cardId(source, position));
    if (direct) return direct;
    for (const [target, copies] of Object.entries(variants)) {
      const copy = copies.find(([origin, first]) =>
        origin === source && first <= position && position < first + coreCounts[target]);
      if (copy) return cardReferences.get(cardId(target, position - copy[1] + 1));
    }
    return null;
  }

  // Redirect original bookmarks by card identity, since chapters can span source decks.
  const oldId = /^#kartu-\d+$/.test(location.hash) ? cardNumber(location.hash.slice(1)) : 0;
  const modern = cardReferences.get(location.hash.slice(1));
  if (oldId || !inChapter || (modern && (modern.level !== level || modern.chapter !== chapter))) {
    const oldStart = !inChapter && !params.has('level') && Number.isInteger(chapter) &&
      chapter > 0 && chapter <= 80 ? (chapter - 1) * chapterSize + 1 : 0;
    const firstOnPage = currentPage !== 'flashcard-kanji' ? cardNumber(cards[0].id) : 0;
    const position = oldId || oldStart || firstOnPage;
    const found = modern || (position ? locateCard(sourceLevel, position) : null);
    if (found) {
      const hash = location.hash === '#selesai' ? '#selesai' : '#' + found.id;
      location.replace(chapterUrl(found.chapter, ['latihan', 'semua'].includes(mode) ? mode : '', found.level) + hash);
      return;
    }
  }

  const unavailableMeaning = {
    id: 'Arti belum tersedia.',
    en: 'Meaning unavailable.',
    ja: '日本語の意味は準備中です。',
    my: 'မြန်မာဘာသာဖြင့် အဓိပ္ပာယ် မရရှိသေးပါ။',
    th: 'ยังไม่มีคำแปลภาษาไทย',
  };
  const additionalMeanings = new Map();
  const enrichmentLabel = {
    id: 'Kosakata pengayaan',
    en: 'Supplementary vocabulary',
    ja: '発展語彙',
    my: 'ဖြည့်စွက် ဝေါဟာရ',
    th: 'คำศัพท์เสริม',
  };
  const enrichmentDraftLabel = {
    id: 'Kosakata pengayaan · Draf terjemahan',
    en: 'Supplementary vocabulary · Draft translation',
    ja: '発展語彙・翻訳確認中',
    my: 'ဖြည့်စွက် ဝေါဟာရ · ဘာသာပြန်မူကြမ်း',
    th: 'คำศัพท์เสริม · ฉบับร่างคำแปล',
  };
  const exampleLanguages = {
    id: 'Bahasa Indonesia', en: 'English', ja: '日本語', my: 'မြန်မာဘာသာ', th: 'ภาษาไทย',
  };
  const exampleLanguagesLabel = {
    id: 'Lihat contoh dalam 5 bahasa',
    en: 'View example in 5 languages',
    ja: '例文を5言語で見る',
    my: 'ဥပမာဝါကျကို ဘာသာစကား ၅ မျိုးဖြင့် ကြည့်ရန်',
    th: 'ดูตัวอย่างใน 5 ภาษา',
  };

  function showAdditionalMeanings() {
    const locale = window.ManabigonLanguage?.locale || document.documentElement.lang || 'id';
    for (const [element, translations] of additionalMeanings) {
      element.lang = locale;
      element.textContent = translations[locale] || unavailableMeaning[locale] || unavailableMeaning.id;
    }
  }

  function addExampleLanguages(example, getTranslations) {
    const details = document.createElement('details');
    details.className = 'jlpt-example-languages';
    const summary = document.createElement('summary');
    summary.translate = false;
    additionalMeanings.set(summary, exampleLanguagesLabel);
    const output = document.createElement('dl');
    output.translate = false;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    details.append(summary, output, status);
    example.append(details);
    let loading = false;
    details.addEventListener('toggle', async () => {
      if (!details.open || loading || output.childElementCount) return;
      loading = true;
      status.textContent = '';
      output.setAttribute('aria-busy', 'true');
      try {
        const translations = await getTranslations();
        for (const [locale, name] of Object.entries(exampleLanguages)) {
          const label = document.createElement('dt');
          label.lang = locale;
          label.textContent = name;
          const value = document.createElement('dd');
          value.lang = locale;
          value.textContent = translations[locale] || unavailableMeaning[locale];
          output.append(label, value);
        }
      } catch (error) {
        console.error('Could not load JLPT example translations', error);
        status.textContent = 'Tutup dan buka kembali untuk memuat terjemahan.';
      } finally {
        output.removeAttribute('aria-busy');
        loading = false;
      }
    });
  }

  function additionalCard(row) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `<details class="flash">
      <summary>
        <span class="term prompt" lang="ja"></span>
        <span class="hint">Ketuk untuk melihat jawaban</span>
        <span class="reveal reading" lang="ja"></span>
        <span class="reveal word" lang="ja"></span>
        <span class="reveal word-romaji">Romaji · <span lang="ja-Latn"></span></span>
        <span class="reveal meaning" translate="no"></span>
      </summary>
      <div class="example">
        <dl class="readings">
          <div><dt>On’yomi</dt><dd class="jlpt-extra-on" lang="ja"></dd></div>
          <div><dt>Kun’yomi</dt><dd class="jlpt-extra-kun" lang="ja"></dd></div>
        </dl>
        ${row.name ? '<p class="jlpt-name-note">Kanji yang digunakan dalam nama</p>' : ''}
      </div>
    </details><nav aria-label="Pindah kartu"></nav>`;
    const sample = row.example;
    const termText = sample?.word || row.kanji;
    const readingText = sample?.reading || row.reading;
    const otherReading = termText !== row.kanji || readingText !== row.reading;
    const romaji = sample?.romaji || (readingText === row.reading ? row.romaji : undefined);
    const text = (selector, value) => { card.querySelector(selector).textContent = value; };
    text('.term', termText);
    text('.reveal.word', termText);
    text('.reading', readingText);
    if (romaji) text('.word-romaji span', romaji);
    else card.querySelector('.word-romaji').remove();
    const kanjiMeanings = {id: row.meaning, en: row.english, ...row.translations};
    additionalMeanings.set(card.querySelector('.meaning'),
      sample?.meanings || (termText === row.kanji ? kanjiMeanings : {}));
    text('.jlpt-extra-on', row.on.join('、') || '—');
    text('.jlpt-extra-kun', row.kun.join('、') || '—');
    if (otherReading) {
      card.dataset.kanjiWord = row.kanji;
      card.dataset.kanjiReading = row.reading;
      const kanji = document.createElement('p');
      const characters = document.createElement('span');
      characters.lang = 'ja';
      characters.textContent = `${row.kanji}（${row.reading}）`;
      kanji.append(characters);
      card.querySelector('.readings').before(kanji);
    }
    if (row.enrichment) {
      const note = document.createElement('p');
      note.className = 'jlpt-name-note';
      note.translate = false;
      card.querySelector('.example').prepend(note);
      additionalMeanings.set(note, row.translationReview ? enrichmentDraftLabel : enrichmentLabel);
    }
    if (row.example) {
      const example = card.querySelector('.example');
      const heading = document.createElement('h2');
      heading.textContent = 'Contoh kalimat';
      const sentence = document.createElement('p');
      sentence.className = 'japanese';
      sentence.lang = 'ja';
      for (const segment of sample.segments) {
        if (typeof segment === 'string') {
          sentence.append(segment);
          continue;
        }
        const ruby = document.createElement('ruby');
        const annotation = document.createElement('rt');
        annotation.textContent = segment[1];
        ruby.append(segment[0], annotation);
        if (segment[0] === sample.word) {
          const highlight = document.createElement('mark');
          highlight.append(ruby);
          sentence.append(highlight);
        } else {
          sentence.append(ruby);
        }
      }
      const translation = document.createElement('p');
      translation.className = 'translation';
      translation.translate = false;
      additionalMeanings.set(translation, sample.translations);
      example.append(heading, sentence, translation);
      addExampleLanguages(example, () => sample.translations);
    }
    return card;
  }

  async function loadCards(group) {
    const documents = new Map([[pageUrl(sourceLevel, currentPage), document]]);
    const paths = group.map(({source, number}) => number >= supplementalStart
      ? `/assets/jlpt/kanji-tambahan-${source}.json` : pageUrl(source, cardPage(source, number)));
    await Promise.all([...new Set(paths)].filter(path => !documents.has(path)).map(async path => {
      const response = await fetch(path);
      if (!response.ok) throw new Error('Could not load ' + path);
      const data = path.endsWith('.json') ? await response.json()
        : new DOMParser().parseFromString(await response.text(), 'text/html');
      documents.set(path, data);
    }));

    const selection = group.map(({source, number, id}, index) => {
      const data = documents.get(paths[index]);
      const extra = number >= supplementalStart;
      const entry = extra ? data[number] : data.getElementById('kartu-' + number);
      if (!entry) throw new Error('Missing ' + id);
      return {entry, source, number, id, extra};
    });
    return selection.map(({entry, source, number, id, extra}) => {
      const card = extra ? additionalCard(entry) : entry.ownerDocument === document ? entry : document.adoptNode(entry);
      card.id = id;
      card.classList.remove('start');
      card.dataset.audioLevel = source;
      card.dataset.audioNumber = number;
      if (!extra) {
        card.dataset.kanjiBundle = source === 'n1' && number > 2000 ? 'kanji-n1-41' : 'kanji-' + source;
        const prompt = card.querySelector('.term.prompt');
        const word = card.querySelector('.reveal.word')?.textContent.trim();
        if (word) {
          prompt.textContent = word;
          card.querySelector('.clue.prompt')?.remove();
          card.querySelector('.flash > summary').setAttribute('aria-label', `Buka atau tutup jawaban kosakata ${word}`);
        }
        const example = card.querySelector('.example');
        if (example?.querySelector('.japanese')) {
          addExampleLanguages(example, () => window.ManabigonLanguage.kanjiExampleLanguages(example, card.dataset.kanjiBundle));
        }
      }
      const summary = card.querySelector('.flash > summary');
      const length = [...summary.querySelector('.term.prompt').textContent.trim()].length;
      summary.style.setProperty('--jlpt-word-length', Math.max(1, length));
      return card;
    });
  }
  let selection = [];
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
  chapterPicker.setAttribute('aria-label', 'Pilih kosakata dalam bab');
  const result = section('section', 'jlpt-chapter-result');
  result.setAttribute('aria-labelledby', 'jlpt-result-title');
  picker.before(overview, header, chapterPicker, result);

  const saved = {};
  let storageFailed = false;
  for (const source of Object.keys(coreCounts)) {
    try {
      saved[source] = readProgress(source);
    } catch {
      saved[source] = {};
      storageFailed = true;
    }
  }
  let queue = [];
  let answered = 0;
  let known = 0;

  function storageKey(source) {
    return `manabigon-jlpt-${source}-mastery`;
  }
  function readProgress(source) {
    const value = JSON.parse(localStorage.getItem(storageKey(source)) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }
  function mastery(id) {
    const {source, number} = cardReferences.get(id);
    const current = saved[source]['kartu-' + number];
    if (typeof current === 'boolean') return current;
    if (number > coreCounts[source]) return undefined;
    let attempted = false;
    for (const [origin, first] of variants[source]) {
      const previous = saved[origin]['kartu-' + (first + number - 1)];
      if (previous === true) return true;
      if (previous === false) attempted = true;
    }
    return attempted ? false : undefined;
  }
  function stats(groups) {
    const statuses = groups.flat().map(({id}) => mastery(id));
    const count = statuses.filter(status => status === true).length;
    const total = statuses.length;
    const started = statuses.some(status => typeof status === 'boolean');
    return {count, total, started, percent: Math.round(count * 100 / total)};
  }
  function tally({count, total, percent}) {
    return `<span>${count}/${total} kartu hafal</span><strong>${percent}%</strong>
      <progress aria-label="Progres hafalan" value="${count}" max="${total}"></progress>`;
  }
  function showOverview() {
    overview.hidden = false;
    title.textContent = `Flashcard Kosakata JLPT ${level.toUpperCase()}`;
    document.title = `${title.textContent} · MANABIGON`;
    overview.innerHTML = `<div class="jlpt-level-progress">${tally(stats(chapters[level]))}</div>
      <ol class="jlpt-chapter-list">${chapters[level].map((range, index) => {
        const value = index + 1;
        const progress = stats([range]);
        const state = progress.count === progress.total ? 'Selesai' : progress.started ? 'Sedang dipelajari' : 'Belum dimulai';
        return `<li><a class="jlpt-chapter-tile" href="${chapterUrl(value)}">
          <span class="jlpt-chapter-name"><b>Bab ${value}</b><span class="jlpt-chapter-state">${state}</span></span>
          <span class="jlpt-chapter-meter">${tally(progress)}</span>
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
    const progress = stats([currentGroup]);
    const {count, total} = progress;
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
      if (chapter < chapters[level].length) {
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
      <div class="jlpt-chapter-meter">${tally(stats([currentGroup]))}</div>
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
      </div>${finished ? '' : `<div class="jlpt-chapter-meter">${tally(stats([currentGroup]))}</div>`}
      ${storageFailed ? '<p role="status">Progres belum bisa disimpan di browser ini.</p>' : ''}`;

    if (!review) updateChapterPicker();
    if (finished) {
      if (review && answered && !history.state?.jlptRound) {
        history.replaceState({...history.state, jlptRound: {answered, known}}, '');
      }
      showResult();
      document.dispatchEvent(new Event('mb-jlpt-card-shown'));
      return;
    }

    const active = review ? queue[answered] : selection.includes(current) ? current : selection[0];
    // The deck can be mounted after the browser resolves the fragment.
    for (const card of selection) {
      card.hidden = card !== active;
      card.style.display = card.hidden ? 'none' : 'block';
    }
    if (!active || active !== current) {
      location.replace('#' + (active?.id || 'selesai'));
      return;
    }

    const position = review ? answered + 1 : selection.indexOf(active) + 1;
    const total = review ? queue.length : selection.length;
    const positionLabel = `Kartu ${position} dari ${total}`;
    active.setAttribute('aria-label', positionLabel);
    header.insertAdjacentHTML('beforeend', `<p class="jlpt-card-position">${positionLabel}</p>`);
    if (review) {
      header.insertAdjacentHTML('beforeend', `<p class="jlpt-review-score">Sudah hafal ${known} · Belum hafal ${answered - known}</p>`);
      reviewActions.hidden = false;
      active.append(reviewActions);
    }
    document.dispatchEvent(new Event('mb-jlpt-card-shown'));
  }
  function grade(remembered) {
    const active = queue[answered];
    if (!active || '#' + active.id !== location.hash || deck.hidden) return;

    if (remembered) known++;
    const {source, number} = cardReferences.get(active.id);
    const storageId = 'kartu-' + number;
    saved[source][storageId] = remembered;
    try {
      // Keep changes saved by other tabs on other cards from the same source.
      const latest = readProgress(source);
      latest[storageId] = remembered;
      localStorage.setItem(storageKey(source), JSON.stringify(latest));
      saved[source] = latest;
      storageFailed = false;
    } catch {
      storageFailed = true;
    }
    answered++;
    reviewActions.hidden = true;
    location.replace('#' + (queue[answered]?.id || 'selesai'));
  }

  picker.hidden = true;
  for (const note of document.querySelectorAll('main > .deck-intro, main > p.guide, main > details.guide > p:last-child')) {
    if (!note.closest('details') || note.textContent.trim().startsWith('Dalam latihan kumulatif')) note.hidden = true;
  }
  if (!inChapter) {
    deck.hidden = true;
    showOverview();
    window.addEventListener('pageshow', event => {
      if (event.persisted) location.reload();
    });
    return;
  }

  deck.hidden = true;
  header.hidden = false;
  header.innerHTML = '<p role="status">Memuat flashcard…</p>';
  try {
    selection = await loadCards(currentGroup);
  } catch (error) {
    console.error(error);
    header.innerHTML = `<p role="status">Flashcard belum bisa dimuat.</p>
      <p><a href="${chapterUrl(chapter, review ? mode : '')}">Coba lagi</a> · <a href="${overviewUrl}">Daftar bab</a></p>`;
    return;
  }
  // Keep the fallback card last so existing :target rules show only one card.
  selection[0].classList.add('start');
  deck.replaceChildren(...selection.slice(1), selection[0]);
  if (additionalMeanings.size) {
    document.addEventListener('mb-language-change', showAdditionalMeanings);
    showAdditionalMeanings();
  }
  queue = review ? selection.filter(card => mode === 'semua' || mastery(card.id) !== true) : [];

  const reviewActions = document.createElement('div');
  reviewActions.className = 'jlpt-chapter-actions jlpt-review-actions';
  if (review) {
    deck.setAttribute('data-disable-swipe', '');
    reviewActions.innerHTML = '<button type="button">Belum hafal</button><button type="button" class="jlpt-chapter-primary">Sudah hafal</button>';
    reviewActions.firstElementChild.addEventListener('click', () => grade(false));
    reviewActions.lastElementChild.addEventListener('click', () => grade(true));
  }

  title.textContent = `JLPT ${level.toUpperCase()} · Bab ${chapter}`;
  document.title = `${title.textContent} · MANABIGON`;
  header.hidden = false;
  if (!review) buildChapterPicker();
  deck.classList.add('jlpt-chapter-deck');
  for (const [index, card] of selection.entries()) {
    const nav = card.querySelector('nav');
    if (review) {
      nav.hidden = true;
      continue;
    }
    const previous = selection[index - 1];
    const next = selection[index + 1];
    nav.innerHTML = `${previous ? `<a class="back" href="#${previous.id}">← Sebelumnya</a>`
      : '<span class="back inactive" aria-disabled="true">← Sebelumnya</span>'}
      ${next ? `<a class="next" href="#${next.id}">Berikutnya →</a>`
      : '<a class="next" href="#selesai">Selesai membaca</a>'}`;
  }

  window.addEventListener('hashchange', render);
  render();
  document.dispatchEvent(new Event('mb-jlpt-deck-ready'));
})();
