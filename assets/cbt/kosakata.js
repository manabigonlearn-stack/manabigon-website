(() => {
  const decks = {
    pertanian: {
      title: 'TG2 Pertanian · Pertanian Tanaman secara Umum',
      groupLabel: 'Bagian',
      source: '/assets/cbt/kosakata-tg2-pertanian.json',
      searchable: true
    },
    restoran: {
      title: 'TG2 Restoran',
      groupLabel: 'Topik',
      source: '/assets/cbt/kosakata-tg2-restoran.json'
    },
    pm: {
      title: 'TG2 Pengolahan Makanan dan Minuman',
      groupLabel: 'Bab',
      source: '/assets/cbt/kosakata-tg2-pm.json'
    }
  };

  for (const trigger of document.querySelectorAll('button[data-kosakata]')) {
    const deck = decks[trigger.dataset.kosakata];
    if (!deck) continue;
    const host = document.createElement('div');
    trigger.after(host);
    // The PM exam header also links to the separate, sign-in protected short practice.
    if (trigger.dataset.kosakata === 'pm' && trigger.closest('.exam-intro') &&
        document.documentElement.classList.contains('exam-premium')) {
      const link = document.createElement('a');
      link.href = '/simulasi-cbt-tg2-pm-10.html';
      link.className = 'btn outline';
      link.setAttribute('translate', 'no');
      link.style.cssText = 'margin-block-start:.6rem;max-width:100%;white-space:normal;text-align:center';
      const captions = {
        id: 'Simulasi Premium · 10 soal · 14 menit',
        en: 'Premium practice · 10 questions · 14 minutes',
        ja: 'Premium 模擬試験 · 全10問 · 14分',
        my: 'Premium လေ့ကျင့်စာမေးပွဲ · မေးခွန်း 10 ခု · 14 မိနစ်',
        th: 'แบบทดสอบ Premium · 10 ข้อ · 14 นาที'
      };
      const refresh = () => {
        const lang = document.documentElement.lang;
        link.textContent = Object.hasOwn(captions, lang) ? captions[lang] : captions.id;
      };
      refresh();
      document.addEventListener('mb-language-change', refresh);
      host.after(link);
    }
    const root = host.attachShadow({mode:'open'});
    root.innerHTML = `<style>
      [hidden] {display:none!important}
      dialog {box-sizing:border-box;width:min(92vw,29rem);max-height:90vh;max-height:90dvh;overflow:auto;
        margin:auto;padding:1.4rem;border:0;border-radius:1rem;background:white;color:#19263a;
        font:1rem/1.5 system-ui,sans-serif}
      dialog::backdrop {background:rgb(8 12 19 / .66)}
      h2 {font-size:1.2rem;margin:0} .field {margin:.3rem 0 1rem;color:#535d6d}
      button,select,input {font:inherit;cursor:pointer;color:inherit;min-height:44px}
      :is(button,select,input):focus-visible {outline:3px solid #ba3050;outline-offset:2px}
      .chapter {display:grid;gap:.3rem;margin-bottom:1rem;font-weight:600}
      select,input {box-sizing:border-box;width:100%;min-width:0;border:1px solid #bcc2cc;border-radius:.5rem;
        background:white;padding:.35rem .5rem}
      .face {box-sizing:border-box;width:100%;min-height:10rem;border:1px solid #ddd;border-radius:.8rem;
        background:#faf8f6;display:grid;align-content:center;justify-items:center;gap:.4rem;padding:1rem;
        overflow-wrap:anywhere}
      .word {font-size:clamp(1.5rem,6vw,2rem);line-height:1.35}
      .hint,.count,.roman,.english,.original-id,.source {font-size:.875rem}
      .hint,.roman,.english,.original-id,.source {color:#535d6d}
      .meaning {font-weight:650}
      .face span:empty {display:none}
      .controls,.top {align-items:center;gap:.45rem}
      .top {display:flex;justify-content:space-between}
      .controls {display:grid;grid-template-columns:1fr auto 1fr;margin-top:1rem}
      .controls button,.close,.retry {border:1px solid #ddd;border-radius:.5rem;background:white;padding:.4rem .7rem}
      .controls button {min-width:0}
      @media(max-width:380px) {
        .controls {grid-template-columns:1fr 1fr}
        .count {grid-column:1/-1;grid-row:1;text-align:center}
      }
      button:disabled {opacity:.45;cursor:default}
    </style><dialog aria-labelledby="v-title">
      <div class="top"><h2 id="v-title">Flashcard Kosakata</h2>
        <button type="button" class="close">Tutup</button></div>
      <p class="field"></p>
      <p class="status" role="status" hidden></p><button type="button" class="retry" hidden>Coba lagi</button>
      <div class="study" hidden>
        <label class="chapter" hidden>Pilih ${deck.groupLabel.toLowerCase()}<select></select></label>
        ${deck.searchable ? '<label class="chapter">Cari kosakata<input type="search" placeholder="Tulisan Jepang, cara baca, atau arti" autocomplete="off"></label><p class="empty" role="status" hidden>Kosakata tidak ditemukan.</p>' : ''}
        <button type="button" class="face"><strong class="word" lang="ja"></strong>
          <span class="reading" lang="ja"></span><span class="roman" lang="ja-Latn"></span>
          <span class="meaning"></span><span class="original-id" lang="id" translate="no" hidden></span><span class="english" lang="en"></span>
          <span class="source"></span><span class="hint"></span></button>
        <div class="controls"><button type="button" class="prev">← Sebelumnya</button>
          <span class="count" role="status"></span><button type="button" class="next"></button></div>
      </div></dialog>`;
    const get = selector => root.querySelector(selector);
    const dialog = get('dialog');
    const select = get('select');
    const search = get('input[type="search"]');
    get('.field').textContent = deck.title;
    let cards;
    let chapters;
    let allCards;
    let loading = false;
    let index = 0;
    let flipped = false;

    function render() {
      const card = cards[index];
      if (search) {
        get('.face').hidden = !card;
        get('.controls').hidden = !card;
        get('.empty').hidden = Boolean(card);
      }
      if (!card) return;
      get('.source').textContent = flipped && card.page ? 'Modul ASAT · PDF hlm. ' + card.page : '';
      get('.word').textContent = card.word;
      get('.reading').textContent = flipped ? card.kana : '';
      get('.roman').textContent = flipped ? card.romaji || '' : '';
      get('.meaning').textContent = flipped ? card.id : '';
      get('.original-id').textContent = flipped ? 'ID · ' + card.id : '';
      get('.english').textContent = flipped && card.en ? 'EN · ' + card.en : '';
      get('.hint').textContent = flipped ? 'Ketuk untuk membalik' : 'Ketuk untuk melihat bacaan dan arti';
      get('.face').setAttribute('aria-pressed', String(flipped));
      get('.count').textContent = (index + 1) + ' / ' + cards.length;
      get('.prev').disabled = index === 0;
      get('.next').textContent = index === cards.length - 1 ? 'Ulangi ↺' : 'Berikutnya →';
    }

    function showCard(nextIndex) {
      index = nextIndex;
      flipped = false;
      render();
    }

    async function openCards() {
      if (loading) return;
      if (!cards) {
        loading = true;
        get('.status').hidden = false;
        get('.status').textContent = 'Memuat kosakata…';
        get('.retry').hidden = true;
        try {
          const response = await fetch(deck.source);
          if (!response.ok) throw new Error('Gagal memuat kosakata');
          chapters = await response.json();
          const options = chapters.map((chapter, i) =>
            new Option((deck.searchable ? '' : deck.groupLabel + ' ' + (i + 1) + ' · ') + chapter.title + ' (' + chapter.cards.length + ')', String(i))
          );
          if (search) {
            const unique = new Map();
            for (const chapter of chapters) {
              for (const card of chapter.cards) {
                const key = card.word.normalize('NFKC') + '|' + card.kana.normalize('NFKC') + '|' + (card.sense || '');
                if (!unique.has(key)) unique.set(key, card);
              }
            }
            allCards = Array.from(unique.values());
            options.unshift(new Option('Semua kosakata (' + allCards.length + ')', 'all'));
          }
          select.replaceChildren(...options);
          cards = allCards || chapters[0].cards;
          get('.chapter').hidden = false;
          get('.status').hidden = true;
        } catch {
          get('.status').textContent = 'Kosakata belum dapat dimuat. Silakan coba lagi.';
          get('.retry').hidden = false;
          return;
        } finally {
          loading = false;
        }
      }
      get('.study').hidden = false;
      render();
    }

    function searchText(value) {
      return value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, ch =>
        String.fromCharCode(ch.charCodeAt(0) - 96));
    }

    function filterCards() {
      const pool = select.value === 'all' ? allCards : chapters[Number(select.value)].cards;
      const query = search ? searchText(search.value.trim()) : '';
      cards = query ? pool.filter(card =>
        [card.word, card.kana, card.romaji || '', card.id, window.ManabigonLanguage?.studyMeaning(trigger.dataset.kosakata,card.id) || ''].some(value => searchText(value).includes(query))) : pool;
      showCard(0);
    }
    select.onchange = filterCards;
    if (search) search.oninput = filterCards;
    function connectLanguage() {
      window.ManabigonLanguage.observeStudy(root,trigger.dataset.kosakata);
      function languageChanged() {
        get('.english').hidden = window.ManabigonLanguage.locale === 'en';
        get('.original-id').hidden = window.ManabigonLanguage.locale === 'id';
        if (allCards && search?.value.trim()) filterCards();
      }
      document.addEventListener('mb-language-change',languageChanged);
      languageChanged();
    }
    if (window.ManabigonLanguage) connectLanguage();
    else document.addEventListener('mb-language-ready',connectLanguage,{once:true});
    trigger.hidden = false;
    trigger.onclick = () => { dialog.showModal(); root.dispatchEvent(new Event('mb-study-open')); openCards(); };
    get('.retry').onclick = openCards;
    get('.face').onclick = () => { flipped = !flipped; render(); };
    get('.next').onclick = () => showCard((index + 1) % cards.length);
    get('.prev').onclick = () => showCard(index - 1);
    get('.close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => trigger.focus());
  }
})();
