/* ============================================================
   ЗВУКИ САЙТА (sound.js)
   ------------------------------------------------------------
   Все звуки синтезируются прямо в браузере (Web Audio API):
   никаких mp3 скачивать не нужно, работает офлайн.
     • тихий зимний ветер и редкие колокольчики фоном;
     • мягкий звон при открытии окна, «замороженный» звон у закрытого;
     • снежинки поют нотки по очереди (7 снежинок = маленькая мелодия);
     • салют: гулкие залпы и потрескивание;
     • фанфары в полночь, когда открывается «Её окно».
   Кнопка 🔊 в правом верхнем углу выключает/включает все звуки,
   выбор запоминается в браузере.
   ============================================================ */

const SOUND_CONFIG = {
  enabled: true,   // false — звуков на сайте нет вообще (кнопка спрячется)
  ambient: true,   // тихий ветер + колокольчики фоном
  volume: 0.9      // общая громкость: 0.9 обычно, 0.5 — потише, 1 — максимум
};

const Sound = (() => {
  let ctx = null, master = null, ambGain = null, ambStarted = false, noiseBuf = null;
  let muted = false, ducked = false, twinkleTimer = null, btnBound = false;
  const STORE = 'ny-sound-muted';

  try { muted = localStorage.getItem(STORE) === '1'; } catch (e) {}
  if (!SOUND_CONFIG.enabled) muted = true;

  /* ---------- базовые кирпичики ---------- */
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : SOUND_CONFIG.volume;
    master.connect(ctx.destination);
    return ctx;
  }

  function noiseBuffer() {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function panned(node, pan) {
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      return p;
    }
    return node;
  }

  function tone(o) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (o.t || 0);
    const a = o.a == null ? 0.008 : o.a;
    const d = o.d || 0.4;
    const peak = o.gain == null ? 0.1 : o.gain;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(1, o.f), t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t0 + (o.glide || d));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    osc.connect(g);
    panned(g, o.pan).connect(o.bus || master);
    osc.start(t0);
    osc.stop(t0 + a + d + 0.06);
  }

  /* колокольчик «музыкальной шкатулки»: основной тон + два обертона */
  function bell(f, t = 0, gain = 0.1, dur = 1.1, pan = 0, bus) {
    tone({ t, f, type: 'sine', gain, a: 0.006, d: dur, pan, bus });
    tone({ t, f: f * 2, type: 'sine', gain: gain * 0.32, a: 0.004, d: dur * 0.55, pan, bus });
    tone({ t, f: f * 3.01, type: 'sine', gain: gain * 0.10, a: 0.003, d: dur * 0.3, pan, bus });
  }

  function noise(o) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (o.t || 0);
    const a = o.a == null ? 0.01 : o.a;
    const d = o.dur || 0.3;
    const peak = o.gain == null ? 0.1 : o.gain;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = o.type || 'bandpass';
    flt.frequency.setValueAtTime(Math.max(20, o.f || 1000), t0);
    if (o.f2) flt.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + d);
    flt.Q.value = o.q == null ? 1 : o.q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    src.connect(flt);
    flt.connect(g);
    panned(g, o.pan).connect(master);
    src.start(t0);
    src.stop(t0 + a + d + 0.06);
  }

  /* ---------- «разбудить» звук (вызывается из жеста пользователя) ---------- */
  function ok() {
    try {
      if (muted) return false;
      const c = ensure();
      if (!c) return false;
      if (c.state === 'suspended') { try { c.resume().catch(() => {}); } catch (e) {} }
      if (SOUND_CONFIG.ambient && !ambStarted) startAmbient();
      return true;
    } catch (e) { return false; }
  }
  function unlock() { ok(); }

  /* ---------- фон: ветер + редкие колокольчики ---------- */
  function startAmbient() {
    if (!ctx || muted || !SOUND_CONFIG.ambient || ambStarted) return;
    ambStarted = true;
    ambGain = ctx.createGain();
    ambGain.gain.value = ducked ? 0.3 : 1;
    ambGain.connect(master);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 430;
    lp.Q.value = 0.55;
    const wg = ctx.createGain();
    wg.gain.value = 0.055;

    /* медленные «порывы» ветра */
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.028;
    lfo.connect(lfoG);
    lfoG.connect(wg.gain);

    const lfo2 = ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.05;
    const lfo2G = ctx.createGain();
    lfo2G.gain.value = 170;
    lfo2.connect(lfo2G);
    lfo2G.connect(lp.frequency);

    src.connect(lp);
    lp.connect(wg);
    panned(wg, 0.12).connect(ambGain);
    src.start();
    lfo.start();
    lfo2.start();
    scheduleTwinkle();
  }

  function scheduleTwinkle() {
    clearTimeout(twinkleTimer);
    if (!ambStarted || muted) return;
    twinkleTimer = setTimeout(() => {
      if (!ambStarted || muted || !ctx) return;
      const notes = [880, 987.77, 1046.5, 1174.66, 1318.51, 1567.98];
      const n = notes[(Math.random() * notes.length) | 0];
      bell(n, 0, 0.026 + Math.random() * 0.012, 2.2 + Math.random(), Math.random() * 1.4 - 0.7, ambGain);
      scheduleTwinkle();
    }, 2600 + Math.random() * 3800);
  }

  /* ---------- кнопка 🔊 ---------- */
  function updateBtn() {
    const btn = document.getElementById('soundBtn');
    if (!btn) return;
    btn.textContent = muted ? '🔇' : '🔊';
    btn.classList.toggle('off', muted);
    btn.setAttribute('aria-pressed', String(!muted));
    btn.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
    btn.title = muted ? 'Звук выключен — нажми, чтобы включить' : 'Звук включён — нажми, чтобы выключить';
  }

  function setMuted(v) {
    muted = !!v;
    try { localStorage.setItem(STORE, muted ? '1' : '0'); } catch (e) {}
    if (ctx) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(muted ? 0 : SOUND_CONFIG.volume, t, 0.04);
    }
    if (!muted) {
      const c = ensure();
      if (c && c.state === 'suspended') { try { c.resume().catch(() => {}); } catch (e) {} }
      if (!ambStarted) startAmbient(); else scheduleTwinkle();
    } else {
      clearTimeout(twinkleTimer);
    }
    updateBtn();
  }

  function init() {
    const btn = document.getElementById('soundBtn');
    if (!SOUND_CONFIG.enabled) { if (btn) btn.hidden = true; return; }
    if (btn && !btnBound) {
      btnBound = true;
      btn.addEventListener('click', () => {
        if (muted) {
          setMuted(false);
          publicApi.uiOn();
        } else {
          publicApi.uiOff();
          setTimeout(() => setMuted(true), 100);
        }
      });
    }
    /* первый жест на странице запускает звук и тихий фон */
    if (!init._bound) {
      init._bound = true;
      const wake = () => { if (!muted) unlock(); };
      ['pointerdown', 'mousedown', 'touchstart', 'keydown'].forEach((ev) => {
        window.addEventListener(ev, wake, { passive: true, capture: true });
      });
    }
    updateBtn();
  }

  /* ---------- звуки для app.js ---------- */
  const publicApi = {
    init,
    unlock,
    setMuted,
    isMuted: () => muted,
    /* состояние звука — удобно для проверки (в консоли браузера: Sound.info()) */
    info: () => ({ state: ctx ? ctx.state : 'none', muted, ambient: ambStarted, vol: SOUND_CONFIG.volume }),
    duck(v) {
      ducked = !!v;
      if (ambGain && ctx) {
        try { ambGain.gain.setTargetAtTime(ducked ? 0.3 : 1, ctx.currentTime, 0.15); } catch (e) {}
      }
    },

    /* открылось окно-домик */
    openWindow() {
      if (!ok()) return;
      bell(659.25, 0.02, 0.10, 0.9);          // E5
      bell(987.77, 0.11, 0.07, 1.0);          // B5
      noise({ t: 0, dur: 0.22, gain: 0.028, type: 'highpass', f: 5000 });
    },

    /* закрылось окно */
    closeWindow() {
      if (!ok()) return;
      tone({ t: 0, f: 540, f2: 330, type: 'sine', gain: 0.06, a: 0.005, d: 0.16 });
    },

    /* замороженное «Её окно» */
    locked() {
      if (!ok()) return;
      bell(220, 0.02, 0.09, 1.2);
      bell(164.81, 0.17, 0.07, 1.4);
      noise({ t: 0, dur: 0.5, gain: 0.03, type: 'highpass', f: 4200 });
    },

    /* поймана снежинка: index — номер слова (0..6), у каждой свой тон */
    catchWord(index) {
      if (!ok()) return;
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66]; // C5 D5 E5 G5 A5 C6 D6
      const i = Math.max(0, Math.min(scale.length - 1, index | 0));
      const f = scale[i];
      bell(f, 0, 0.16, 1.1);
      bell(f * 2, 0.03, 0.045, 0.7);
      noise({ t: 0, dur: 0.2, gain: 0.035, type: 'highpass', f: 6000 });
      if (i > 0) bell(scale[i - 1], 0.09, 0.045, 0.6);
    },

    /* собрана вся снежная фраза */
    secretDone() {
      if (!ok()) return;
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, k) => bell(f, 0.07 * k, 0.105, 1.5));
      noise({ t: 0, dur: 0.6, gain: 0.03, type: 'highpass', f: 5200 });
    },

    /* листание галереи */
    swipe(dir) {
      if (!ok()) return;
      noise(dir < 0
        ? { t: 0, dur: 0.09, gain: 0.045, type: 'bandpass', f: 2600, f2: 1500, q: 0.9 }
        : { t: 0, dur: 0.09, gain: 0.045, type: 'bandpass', f: 1900, f2: 3200, q: 0.9 });
    },

    /* нажатия-подтверждения */
    uiOn() {
      if (!ok()) return;
      bell(783.99, 0, 0.10, 0.7);
      bell(1046.5, 0.08, 0.08, 0.9);
    },
    uiOff() {
      if (!ok()) return;
      tone({ t: 0, f: 620, f2: 360, type: 'sine', gain: 0.07, a: 0.004, d: 0.14 });
    },

    /* один залп салюта; delay — задержка в секундах от «сейчас» */
    firework(pan = 0, delay = 0) {
      if (!ctx || muted) return;
      const p = Math.max(-1, Math.min(1, pan));
      /* глухой «бум» */
      tone({ t: delay + 0.02, f: 118, f2: 44, type: 'sine', gain: 0.2, a: 0.01, d: 0.45 });
      noise({ t: delay, dur: 0.5, gain: 0.15, type: 'lowpass', f: 420, f2: 140, q: 0.6, pan: p * 0.5 });
      /* хлопок */
      noise({ t: delay + 0.02, dur: 0.22, gain: 0.085, type: 'bandpass', f: 1700, f2: 600, q: 0.8, pan: p });
      /* потрескивание искр */
      for (let k = 0; k < 6; k++) {
        noise({
          t: delay + 0.12 + Math.random() * 0.55,
          dur: 0.05 + Math.random() * 0.05,
          gain: 0.025 + Math.random() * 0.025,
          type: 'highpass',
          f: 4200 + Math.random() * 2500,
          q: 0.7,
          pan: p
        });
      }
    },

    /* серия залпов на ms миллисекунд */
    fireworksShow(ms = 6000) {
      if (!ok()) return;
      const total = Math.min(ms, 6500);
      let t = 0;
      while (t < total) {
        publicApi.firework(Math.random() * 1.6 - 0.8, t / 1000);
        t += 480 + Math.random() * 360;
      }
    },

    /* фанфары в полночь */
    fanfare() {
      if (!ok()) return;
      const seq = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51]; // G4 C5 E5 G5 C6 E6
      seq.forEach((f, k) => bell(f, 0.02 + k * 0.12, 0.105, 1.6));
      [523.25, 659.25, 783.99, 1046.5].forEach((f) => bell(f, 0.98, 0.05, 2.2));
      [2093.0, 2637.0, 3136.0].forEach((f, k) => bell(f, 1.08 + k * 0.07, 0.028, 1.2, 0.3 - k * 0.3));
    }
  };

  return publicApi;
})();
