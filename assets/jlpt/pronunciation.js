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
  controls.append(button, status);

  const credit = document.createElement('a');
  credit.className = 'jlpt-audio-credit';
  credit.href = '/assets/jlpt/audio/credits.html';
  credit.textContent = 'Kredit audio';
  document.querySelector('main').append(credit);

  let card;
  let pack;
  let audioContext;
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
      if (previous.source) {
        previous.source.onended = null;
        if (cancel) previous.source.stop();
        previous.source.disconnect();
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
      speech.rate = 0.9;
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

  button.addEventListener('click', async () => {
    if (playback) {
      reset(true);
      return;
    }
    status.textContent = '';
    const id = card.id.slice('kartu-'.length);
    const kana = card.querySelector('.reveal.reading[lang="ja"]').textContent.trim();
    const run = {};
    playback = run;
    button.dataset.playing = 'true';
    button.textContent = stop;
    function fallback() {
      if (playback !== run) return;
      clearTimeout(run.timer);
      speakReading(kana);
    }
    try {
      const AudioEngine = window.AudioContext || window.webkitAudioContext;
      if (!audioContext || audioContext.state === 'closed') audioContext = new AudioEngine();
      // Resume on the user's click, before awaiting any network or decoding work.
      const resumed = audioContext.resume();
      run.timer = setTimeout(fallback, 10000);
      const [clips] = await Promise.all([loadPack(id), resumed]);
      if (playback !== run) return;
      const encoded = clips?.[id];
      if (!encoded) throw new Error('Missing clip');
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const buffer = await audioContext.decodeAudioData(bytes.buffer);
      if (playback !== run) return;
      const source = audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContext.destination);
      source.onended = () => {
        if (playback === run) reset();
      };
      source.start();
      run.source = source;
      clearTimeout(run.timer);
    } catch {
      fallback();
    }
  });

  window.addEventListener('hashchange', showCard);
  window.addEventListener('pagehide', () => reset(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset(true);
  });
  showCard();
})();
