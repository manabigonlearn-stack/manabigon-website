(() => {
  const decks = {
    restoran: {
      title: 'TG2 Restoran',
      cards: [
        ['接客', 'せっきゃく', 'Pelayanan pelanggan'],
        ['注文', 'ちゅうもん', 'Pesanan'],
        ['予約', 'よやく', 'Reservasi'],
        ['配膳', 'はいぜん', 'Penyajian hidangan ke meja'],
        ['下膳', 'げぜん', 'Mengangkat peralatan makan setelah digunakan'],
        ['会計', 'かいけい', 'Pembayaran tagihan'],
        ['盛り付け', 'もりつけ', 'Penataan makanan di piring'],
        ['食器', 'しょっき', 'Peralatan makan'],
        ['仕込み', 'しこみ', 'Persiapan bahan sebelum memasak'],
        ['客単価', 'きゃくたんか', 'Rata-rata nilai pembelian per pelanggan'],
        ['売上高', 'うりあげだか', 'Omzet penjualan'],
        ['満席', 'まんせき', 'Semua tempat duduk terisi']
      ]
    },
    pm: {
      title: 'TG2 Pengolahan Makanan dan Minuman',
      source: '/assets/cbt/kosakata-tg2-pm.json'
    }
  };

  for (const trigger of document.querySelectorAll('button[data-kosakata]')) {
    const deck = decks[trigger.dataset.kosakata];
    if (!deck) continue;
    const host = document.createElement('div');
    trigger.after(host);
    const root = host.attachShadow({mode:'open'});
    root.innerHTML = `<style>
      [hidden] {display:none!important}
      dialog {box-sizing:border-box;width:min(92vw,29rem);max-height:90vh;max-height:90dvh;overflow:auto;
        margin:auto;padding:1.4rem;border:0;border-radius:1rem;background:white;color:#19263a;
        font:1rem/1.5 system-ui,sans-serif}
      dialog::backdrop {background:rgb(8 12 19 / .66)}
      h2 {font-size:1.2rem;margin:0} .field {margin:.3rem 0 1rem;color:#535d6d}
      button,select {font:inherit;cursor:pointer;color:inherit;min-height:44px}
      :is(button,select):focus-visible {outline:3px solid #ba3050;outline-offset:2px}
      .chapter {display:grid;gap:.3rem;margin-bottom:1rem;font-weight:600}
      select {box-sizing:border-box;width:100%;min-width:0;border:1px solid #bcc2cc;border-radius:.5rem;
        background:white;padding:.35rem .5rem}
      .face {box-sizing:border-box;width:100%;min-height:10rem;border:1px solid #ddd;border-radius:.8rem;
        background:#faf8f6;display:grid;align-content:center;justify-items:center;gap:.4rem;padding:1rem;
        overflow-wrap:anywhere}
      .word {font-size:clamp(1.5rem,6vw,2rem);line-height:1.35}
      .hint,.count,.roman,.english {font-size:.875rem}
      .hint,.roman,.english {color:#535d6d}
      .pm .meaning {font-weight:650}
      .face span:empty {display:none}
      .controls,.top {display:flex;align-items:center;justify-content:space-between;gap:.45rem}
      .controls {margin-top:1rem;flex-wrap:wrap}
      .controls button,.close,.retry {border:1px solid #ddd;border-radius:.5rem;background:white;padding:.4rem .7rem}
      .pm .controls {display:grid;grid-template-columns:1fr auto 1fr}
      .pm .controls button {min-width:0}
      @media(max-width:380px) {
        .pm .controls {grid-template-columns:1fr 1fr}
        .pm .count {grid-column:1/-1;grid-row:1;text-align:center}
      }
      button:disabled {opacity:.45;cursor:default}
    </style><dialog aria-labelledby="v-title">
      <div class="top"><h2 id="v-title">Flashcard Kosakata</h2>
        <button type="button" class="close">Tutup</button></div>
      <p class="field"></p>
      <p class="status" role="status" hidden></p><button type="button" class="retry" hidden>Coba lagi</button>
      <div class="study" hidden>
        <label class="chapter" hidden>Pilih bab<select></select></label>
        <button type="button" class="face"><strong class="word" lang="ja"></strong>
          <span class="reading" lang="ja"></span><span class="roman" lang="ja-Latn"></span>
          <span class="meaning" lang="id"></span><span class="english" lang="en"></span>
          <span class="hint"></span></button>
        <div class="controls"><button type="button" class="prev">← Sebelumnya</button>
          <span class="count" role="status"></span><button type="button" class="next"></button></div>
      </div></dialog>`;
    const get = selector => root.querySelector(selector);
    const dialog = get('dialog');
    const select = get('select');
    get('.field').textContent = deck.title;
    dialog.classList.toggle('pm', Boolean(deck.source));
    let cards = deck.cards?.map(([word, kana, id]) => ({word, kana, id}));
    let chapters;
    let loading = false;
    let index = 0;
    let flipped = false;

    function render() {
      const card = cards[index];
      get('.word').textContent = card.word;
      get('.reading').textContent = flipped ? card.kana : '';
      get('.roman').textContent = flipped ? card.romaji || '' : '';
      get('.meaning').textContent = flipped ? card.id : '';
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
            new Option('Bab ' + (i + 1) + ' · ' + chapter.title + ' (' + chapter.cards.length + ')', String(i))
          );
          select.replaceChildren(...options);
          cards = chapters[0].cards;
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

    select.onchange = () => {
      cards = chapters[Number(select.value)].cards;
      showCard(0);
    };
    trigger.hidden = false;
    trigger.onclick = () => { dialog.showModal(); openCards(); };
    get('.retry').onclick = openCards;
    get('.face').onclick = () => { flipped = !flipped; render(); };
    get('.next').onclick = () => showCard((index + 1) % cards.length);
    get('.prev').onclick = () => showCard(index - 1);
    get('.close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => trigger.focus());
  }
})();
