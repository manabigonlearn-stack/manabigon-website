(() => {
  const listen = 'Dengarkan pelafalan';
  const stop = 'Hentikan audio';
  const unavailable = 'Audio bahasa Jepang belum tersedia. Aktifkan suara bahasa Jepang di perangkat atau coba browser lain.';
  const level = location.pathname.match(/\/jlpt\/(n[1-5])\//i)?.[1].toLowerCase();
  if (!level) return;

  const controls = document.createElement('div');
  controls.className = 'jlpt-audio';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'jlpt-audio-play';
  button.textContent = listen;
  const status = document.createElement('span');
  status.className = 'jlpt-audio-status';
  status.setAttribute('role', 'status');
  const speed = document.createElement('select');
  speed.className = 'jlpt-audio-speed';
  speed.setAttribute('aria-label', 'Kecepatan audio');
  const rates = ['0.75', '0.85', '1'];
  for (const value of rates) speed.add(new Option(value + '×', value));
  const speedKey = 'manabigon-jlpt-audio-speed';
  speed.value = '0.85';
  try {
    const saved = localStorage.getItem(speedKey);
    if (rates.includes(saved)) speed.value = saved;
  } catch { /* Storage may be disabled. */ }
  controls.append(button, speed, status);

  const credit = document.createElement('a');
  credit.className = 'jlpt-audio-credit';
  credit.href = '/assets/jlpt/audio/credits.html';
  credit.textContent = 'Kredit audio';
  document.querySelector('main').append(credit);

  let card;
  let pack;
  let playback;

  // Keep only the active group of 50 clips, including its in-flight request.
  function loadPack(number) {
    const group = String(Math.ceil(number / 50)).padStart(2, '0');
    if (pack?.group === group) return pack.ready;
    pack?.controller.abort();
    const controller = new AbortController();
    const entry = {group, controller};
    pack = entry;
    entry.ready = fetch('/assets/jlpt/audio/' + level + '-' + group + '.json', {signal: controller.signal})
      .then(response => {
        if (!response.ok) throw new Error('Audio unavailable');
        return response.json();
      })
      .then(clips => {
        entry.clips = clips;
        return clips;
      })
      .catch(() => {
        if (pack === entry) pack = null;
        return null;
      });
    return entry.ready;
  }

  function reset(cancel = false) {
    const previous = playback;
    playback = null;
    if (previous) {
      clearTimeout(previous.timer);
      if (previous.media) {
        previous.media.onended = previous.media.onerror = null;
        if (cancel) previous.media.pause();
      }
      if (cancel && previous.speech) window.speechSynthesis.cancel();
    }
    button.dataset.playing = 'false';
    button.textContent = listen;
  }

  function fail() {
    reset();
    status.textContent = unavailable;
  }

  function speakReading(kana) {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) {
      fail();
      return;
    }
    try {
      const voices = synth.getVoices();
      const japanese = voices.filter(voice => /^ja(?:[-_]|$)/i.test(voice.lang));
      // Some engines populate the voice list only after the first utterance.
      if (voices.length && !japanese.length) {
        fail();
        return;
      }
      const speech = new SpeechSynthesisUtterance(kana);
      speech.lang = 'ja-JP';
      if (japanese.length) speech.voice = japanese.find(voice => voice.localService) || japanese[0];
      speech.rate = Number(speed.value);
      const run = {speech};
      playback = run;
      speech.onstart = () => {
        if (playback === run) clearTimeout(run.timer);
      };
      speech.onend = () => {
        if (playback === run) reset();
      };
      speech.onerror = () => {
        if (playback === run) fail();
      };
      run.timer = setTimeout(() => {
        if (playback !== run) return;
        reset(true);
        status.textContent = unavailable;
      }, 8000);
      synth.speak(speech);
    } catch {
      fail();
    }
  }

  function showCard() {
    reset(true);
    status.textContent = '';
    const target = document.getElementById(location.hash.slice(1));
    card = target?.matches('.card') ? target : document.querySelector('.card.start');
    if (card) {
      card.querySelector('nav').before(controls);
      loadPack(card.id.slice('kartu-'.length));
    }
  }

  speed.addEventListener('change', () => {
    try { localStorage.setItem(speedKey, speed.value); } catch { /* Optional preference. */ }
    if (playback?.media) playback.media.playbackRate = Number(speed.value);
    if (playback?.speech) reset(true);
  });

  button.addEventListener('click', () => {
    if (playback) {
      reset(true);
      return;
    }
    status.textContent = '';
    const id = card.id.slice('kartu-'.length);
    const kana = card.querySelector('.reveal.reading[lang="ja"]').textContent.trim();
    const media = new Audio();
    const run = {media};
    playback = run;
    button.dataset.playing = 'true';
    button.textContent = stop;
    function fallback() {
      if (playback !== run) return;
      media.onended = media.onerror = null;
      media.pause();
      clearTimeout(run.timer);
      speakReading(kana);
    }
    function attach(clips) {
      if (playback !== run) return;
      if (!clips?.[id]) { fallback(); return; }
      const source = document.createElement('source');
      source.type = 'audio/mpeg';
      source.src = 'data:audio/mpeg;base64,' + clips[id];
      source.onerror = fallback;
      media.append(source);
    }
    media.preservesPitch = true;
    media.defaultPlaybackRate = media.playbackRate = Number(speed.value);
    media.onended = () => { if (playback === run) reset(); };
    media.onerror = fallback;
    run.timer = setTimeout(fallback, 10000);
    const ready = loadPack(id);
    if (pack?.clips) attach(pack.clips);
    else ready.then(attach);
    if (playback !== run) return;
    // Keep play() inside the tap even when the pack is still downloading.
    // Appending a source above starts the queued media request when it is ready.
    media.play().then(() => clearTimeout(run.timer), fallback);
  });

  window.addEventListener('hashchange', showCard);
  window.addEventListener('pagehide', () => reset(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset(true);
  });
  showCard();
})();
