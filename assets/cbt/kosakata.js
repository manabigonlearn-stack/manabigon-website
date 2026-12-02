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
      cards: [
        ['原材料', 'げんざいりょう', 'Bahan baku'],
        ['製造工程', 'せいぞうこうてい', 'Tahapan proses produksi'],
        ['計量', 'けいりょう', 'Penimbangan atau pengukuran'],
        ['加熱', 'かねつ', 'Pemanasan'],
        ['冷却', 'れいきゃく', 'Pendinginan'],
        ['包装', 'ほうそう', 'Pengemasan'],
        ['異物混入', 'いぶつこんにゅう', 'Masuknya benda asing ke dalam produk'],
        ['品質管理', 'ひんしつかんり', 'Pengendalian mutu'],
        ['中心温度', 'ちゅうしんおんど', 'Suhu bagian tengah produk'],
        ['賞味期限', 'しょうみきげん', 'Batas waktu mutu terbaik produk'],
        ['消費期限', 'しょうひきげん', 'Batas waktu aman konsumsi produk'],
        ['歩留まり', 'ぶどまり', 'Persentase hasil produksi terhadap bahan yang digunakan']
      ]
    }
  };

  for (const trigger of document.querySelectorAll('button[data-kosakata]')) {
    const deck = decks[trigger.dataset.kosakata];
    if (!deck) continue;
    const host = document.createElement('div');
    trigger.after(host);
    const root = host.attachShadow({mode:'open'});
    root.innerHTML = `<style>
      dialog {box-sizing:border-box;width:min(92vw,28rem);max-height:90vh;overflow:auto;
        margin:auto;padding:1.4rem;border:0;border-radius:1rem;background:white;color:#19263a;
        font:1rem/1.5 system-ui,sans-serif}
      dialog::backdrop {background:rgb(8 12 19 / .66)}
      h2 {font-size:1.2rem;margin:0} .field {margin:.3rem 0 1rem;color:#535d6d}
      button {font:inherit;cursor:pointer;color:inherit;min-height:44px}
      button:focus-visible {outline:3px solid #ba3050;outline-offset:2px}
      .face {width:100%;min-height:10rem;border:1px solid #ddd;border-radius:.8rem;
        background:#faf8f6;display:grid;align-content:center;justify-items:center;gap:.35rem;padding:1rem}
      .word {font-size:2rem} .hint,.count {font-size:.875rem}
      .controls,.top {display:flex;align-items:center;justify-content:space-between;gap:.45rem}
      .controls {margin-top:1rem;flex-wrap:wrap}.controls button,.close {border:1px solid #ddd;border-radius:.5rem;background:white;padding:.4rem .7rem}
      button:disabled {opacity:.45;cursor:default}
    </style><dialog aria-labelledby="v-title"><div class="top"><h2 id="v-title">Flashcard Kosakata</h2>
      <button type="button" class="close">Tutup</button></div><p class="field"></p>
      <button type="button" class="face"><strong class="word" lang="ja"></strong><span class="reading" lang="ja"></span>
      <span class="meaning"></span><span class="hint"></span></button>
      <div class="controls"><button type="button" class="prev">← Sebelumnya</button>
      <span class="count" role="status"></span><button type="button" class="next"></button></div></dialog>`;
    const get = selector => root.querySelector(selector);
    const dialog = get('dialog');
    get('.field').textContent = deck.title;
    let index = 0, flipped = false;
    function render() {
      const [word, reading, meaning] = deck.cards[index];
      get('.word').textContent = word;
      get('.reading').textContent = flipped ? reading : '';
      get('.meaning').textContent = flipped ? meaning : '';
      get('.hint').textContent = flipped ? 'Ketuk untuk membalik' : 'Ketuk untuk melihat bacaan dan arti';
      get('.face').setAttribute('aria-pressed', String(flipped));
      get('.count').textContent = (index + 1) + ' / ' + deck.cards.length;
      get('.prev').disabled = index === 0;
      get('.next').textContent = index === deck.cards.length - 1 ? 'Ulangi ↺' : 'Berikutnya →';
    }
    trigger.hidden = false;
    trigger.onclick = () => { render(); dialog.showModal(); };
    get('.face').onclick = () => { flipped = !flipped; render(); };
    get('.next').onclick = () => { index = (index + 1) % deck.cards.length; flipped = false; render(); };
    get('.prev').onclick = () => { index--; flipped = false; render(); };
    get('.close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => trigger.focus());
  }
})();
