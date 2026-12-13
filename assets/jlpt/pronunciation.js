(() => {
  if (!/^\/jlpt\/n[1-5]\//i.test(location.pathname)) return;
  const voice = 'manabigon-n5-bab5';
  const base = '/assets/jlpt/audio/' + voice + '/';
  const controls = document.createElement('div');
  controls.className = 'jlpt-audio';
  const status = document.createElement('span');
  status.className = 'jlpt-audio-status';
  status.setAttribute('role','status');
  const recordings = new Map();
  let indexPromise, current, playing;

  function button(label) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'jlpt-audio-play';
    element.textContent = label;
    controls.append(element);
    recordings.set(element,{label,hash:null});
    element.addEventListener('click', () => play(element));
    return element;
  }
  const word = button('Dengarkan kosakata');
  const sentence = button('Dengarkan contoh kalimat');
  controls.append(status);

  function stop() {
    if (!playing) return;
    const {audio,element} = playing;
    playing = null;
    audio.onended = audio.onerror = null;
    audio.pause();
    element.dataset.playing = 'false';
    element.textContent = recordings.get(element).label;
  }
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(base+'index.json').then(response => {
        if (!response.ok) throw new Error('Index unavailable');
        return response.json();
      }).then(index => {
        if (index.voice !== voice || !index.words || !index.sentences) throw new Error('Unknown voice');
        return index;
      }).catch(error => { indexPromise = null; throw error; });
    }
    return indexPromise;
  }
  async function showCard() {
    stop();
    status.textContent = '';
    const target = document.getElementById(location.hash.slice(1));
    const card = current = target?.matches('.card') ? target : document.querySelector('.card.start');
    if (!card || card.closest('[hidden]')) { controls.remove(); return; }
    card.querySelector('nav').before(controls);
    const text = card.querySelector('.reveal.word')?.textContent.trim();
    const reading = card.querySelector('.reveal.reading')?.textContent.trim();
    const example = [...card.querySelectorAll('.example .japanese')].map(line => {
      const copy = line.cloneNode(true);
      copy.querySelectorAll('rt,rp,[data-speaker]').forEach(tag => tag.remove());
      return copy.textContent.trim();
    }).join('\n');
    for (const [element,recording] of recordings) { recording.hash = null; element.disabled = true; }
    sentence.style.display = example ? '' : 'none';
    try {
      const index = await loadIndex();
      if (current !== card) return;
      const hashes = [index.words[JSON.stringify([text,reading])],index.sentences[example]];
      for (const [n,element] of [word,sentence].entries()) {
        const hash = hashes[n];
        element.disabled = !/^[0-9a-f]{64}$/.test(hash || '');
        recordings.get(element).hash = element.disabled ? null : hash;
      }
      if (word.disabled || (example && sentence.disabled)) status.textContent = 'Rekaman yang belum tersedia sedang diperiksa.';
    } catch {
      if (current !== card) return;
      word.disabled = false;
      status.textContent = 'Rekaman gagal dimuat. Ketuk untuk mencoba lagi.';
    }
  }
  function play(element) {
    const same = playing?.element === element;
    stop();
    if (same) return;
    const hash = recordings.get(element).hash;
    if (!hash) { showCard(); return; }
    if (element === sentence) current.querySelector('details.flash').open = true;
    const audio = new Audio(base+hash+'.mp3');
    playing = {audio,element};
    element.dataset.playing = 'true';
    element.textContent = 'Hentikan audio';
    status.textContent = '';
    audio.onended = () => { if (playing?.audio === audio) stop(); };
    const fail = () => {
      if (playing?.audio !== audio) return;
      stop(); status.textContent = 'Rekaman gagal diputar. Ketuk untuk mencoba lagi.';
    };
    audio.onerror = fail;
    audio.play().catch(fail);
  }
  window.addEventListener('hashchange', () => { if (!document.querySelector('.jlpt-chapter-deck')) showCard(); });
  document.addEventListener('mb-jlpt-card-shown',showCard);
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  showCard();
})();
