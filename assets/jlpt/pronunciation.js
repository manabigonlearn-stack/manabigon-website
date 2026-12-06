(() => {
  const level = location.pathname.match(/\/jlpt\/(n[1-5])\//i)?.[1].toLowerCase();
  if (!level) return;

  const studyCards = {n5: 100, n4: 200, n3: 650, n2: 1000, n1: 2005};
  const supplementalStart = 3001;
  const stop = 'Hentikan audio';
  const unavailable = 'Audio bahasa Jepang belum tersedia. Aktifkan suara bahasa Jepang di perangkat atau coba browser lain.';
  const controls = document.createElement('div');
  controls.className = 'jlpt-audio';
  function makeButton(label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'jlpt-audio-play';
    button.textContent = label;
    controls.append(button);
    return button;
  }
  const wordLabel = 'Dengarkan kosakata';
  const exampleLabel = 'Dengarkan contoh kalimat';
  const word = makeButton(wordLabel);
  const example = makeButton(exampleLabel);
  const labels = new Map([[word, wordLabel], [example, exampleLabel]]);
  const status = document.createElement('span');
  status.className = 'jlpt-audio-status';
  status.setAttribute('role', 'status');
  controls.append(status);

  let card, pack, playback;
  function loadPack(level, number) {
    const study = number <= (studyCards[level] || 0) || number >= supplementalStart;
    const group = Math.ceil(number / (study ? 10 : 50));
    const path = study ? 'study/' + level + '-' + String(group).padStart(3, '0')
                       : level + '-' + String(group).padStart(2, '0');
    if (pack?.path === path) return pack;
    pack?.controller.abort();
    const entry = {path, study, controller: new AbortController()};
    pack = entry;
    const downloadTimer = setTimeout(() => entry.controller.abort(), 30000);
    entry.ready = fetch('/assets/jlpt/audio/' + path + '.json', {signal: entry.controller.signal})
      .then(response => {
        if (!response.ok) throw new Error('Audio unavailable');
        return response.json();
      })
      .then(data => entry.clips = study ? data.cards : data)
      .catch(() => { if (pack === entry) pack = null; return null; })
      .finally(() => clearTimeout(downloadTimer));
    return entry;
  }

  function reset() {
    const run = playback;
    playback = null;
    if (!run) return;
    clearTimeout(run.timer);
    if (run.media) {
      run.media.onended = run.media.onerror = null;
      run.media.pause();
    }
    if (run.speech) window.speechSynthesis.cancel();
    run.button.dataset.playing = 'false';
    run.button.textContent = labels.get(run.button);
  }

  function cardAudio() {
    return {
      level: card.dataset.audioLevel || level,
      number: Number(card.dataset.audioNumber || card.id.slice(6))
    };
  }

  function showCard() {
    reset();
    status.textContent = '';
    const target = document.getElementById(location.hash.slice(1));
    card = target?.matches('.card') ? target : document.querySelector('.card.start');
    if (!card || card.closest('[hidden]')) return;
    example.hidden = !card.querySelector('.example .japanese');
    example.style.display = example.hidden ? 'none' : '';
    card.querySelector('nav').before(controls);
    const {level: source, number} = cardAudio();
    loadPack(source, number);
  }

  function exampleText(useReadings) {
    return [...card.querySelectorAll('.example .japanese')].map(line => {
      const copy = line.cloneNode(true);
      for (const label of copy.querySelectorAll('[data-speaker]')) label.remove();
      for (const ruby of copy.querySelectorAll('ruby')) {
        const reading = [...ruby.querySelectorAll('rt')].map(rt => rt.textContent).join('');
        if (useReadings && reading) ruby.replaceWith(reading);
        else for (const annotation of ruby.querySelectorAll('rt, rp')) annotation.remove();
      }
      return copy.textContent.trim();
    }).join('\n');
  }

  function play(button) {
    const same = playback?.button === button;
    reset();
    status.textContent = '';
    if (same || !card) return;
    if (button !== word) card.querySelector('details.flash').open = true;
    let reading, displayedText, kind;
    const hasKanjiAudio = Boolean(card.dataset.kanjiReading);
    if (button === example) {
      kind = 'sentence';
      displayedText = exampleText(false);
    } else {
      kind = hasKanjiAudio ? 'vocabulary' : 'word';
      reading = card.querySelector('.reveal.reading').textContent.trim();
      displayedText = card.querySelector('.reveal.word').textContent.trim();
    }
    const {level: source, number} = cardAudio();
    const recordedChapter = source === 'n1' && number >= 3139 && number <= 3238;
    const entry = loadPack(source, number);
    const run = {button};
    playback = run;
    button.dataset.playing = 'true';
    button.textContent = stop;

    function fail() {
      if (playback !== run) return;
      reset();
      status.textContent = unavailable;
    }
    function speak() {
      if (playback !== run || run.speech) return;
      if (recordedChapter) {
        reset();
        status.textContent = 'Rekaman gagal dimuat. Ketuk tombol audio untuk mencoba lagi.';
        return;
      }
      clearTimeout(run.timer);
      if (run.media) {
        run.media.onerror = run.media.onended = null;
        run.media.pause();
      }
      try {
        const synth = window.speechSynthesis;
        const voices = synth.getVoices();
        const ja = voices.filter(voice => /^ja(?:[-_]|$)/i.test(voice.lang));
        if (voices.length && !ja.length) { fail(); return; }
        const text = reading ?? exampleText(true);
        const utterance = new SpeechSynthesisUtterance(text);
        run.speech = utterance;
        utterance.lang = 'ja-JP';
        if (ja.length) utterance.voice = ja.find(voice => voice.localService) || ja[0];
        utterance.rate = 1;
        utterance.onstart = () => clearTimeout(run.timer);
        utterance.onend = () => { if (playback === run) reset(); };
        utterance.onerror = fail;
        run.timer = setTimeout(fail, 8000);
        synth.speak(utterance);
      } catch { fail(); }
    }
    if (!entry.study && button === example) { speak(); return; }
    const media = new Audio();
    run.media = media;
    media.preservesPitch = true;
    media.defaultPlaybackRate = media.playbackRate = 1;
    media.onended = () => { if (playback === run) reset(); };
    media.onerror = speak;
    function attach(clips) {
      if (playback !== run || run.speech) return;
      const row = clips?.[number];
      let clip = row;
      if (entry.study) {
        // A cached pack may still contain the previous wording of a revised card.
        if (kind === 'word') {
          clip = row?.word === displayedText && row.reading === reading ? row.wordAudio : null;
        } else if (kind === 'vocabulary') {
          clip = row?.vocabulary === displayedText && row.vocabularyReading === reading ? row.vocabularyAudio : null;
        } else {
          clip = row?.sentence === displayedText ? row.sentenceAudio : null;
        }
      }
      if (!clip) { speak(); return; }
      const source = document.createElement('source');
      source.type = 'audio/mpeg';
      source.src = 'data:audio/mpeg;base64,' + clip;
      source.onerror = speak;
      run.timer = setTimeout(speak, 10000);
      media.append(source);
    }
    if (entry.clips) attach(entry.clips);
    else entry.ready.then(attach);
    if (playback !== run || run.speech) return;
    // Reserve media playback during the tap, including when the pack is still loading.
    media.play().then(() => { if (!run.speech) clearTimeout(run.timer); }, speak);
  }
  word.addEventListener('click', () => play(word));
  example.addEventListener('click', () => play(example));
  window.addEventListener('hashchange', () => {
    if (!document.querySelector('.jlpt-chapter-deck')) showCard();
  });
  document.addEventListener('mb-jlpt-card-shown', showCard);
  window.addEventListener('pagehide', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  showCard();
})();
