/* Логика сайта. Все тексты, видео и настройки — в config.js */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s) => String(s ?? '').split('{name}').join(CONFIG.herName || '').split('{from}').join(CONFIG.fromName || '');
const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function paragraphs(text) {
  if (Array.isArray(text)) text = text.join('\n');
  return String(text ?? '').split(/\n+/).map((t) => t.trim()).filter(Boolean).map((t) => `<p>${esc(fmt(t))}</p>`).join('');
}

/* ---------------- Время: полночь по её городу ---------------- */
function tzNow(date = new Date()) {
  let f;
  try {
    f = new Intl.DateTimeFormat('en-GB', { timeZone: CONFIG.timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  } catch (e) {
    f = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  }
  const p = {};
  for (const x of f.formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}
function nyState() {
  const n = tzNow();
  const nowMs = Date.UTC(n.y, n.mo - 1, n.d, n.h, n.mi, n.s);
  const targetMs = (n.mo === 1 && n.d === 1) ? Date.UTC(n.y, 0, 1) : Date.UTC(n.y + 1, 0, 1);
  const preview = new URLSearchParams(location.search).has('ny');
  const unlocked = preview || nowMs >= targetMs;
  return { unlocked, remaining: Math.max(0, targetMs - nowMs) };
}
function fmtLeft(ms) {
  const total = Math.floor(ms / 1000);
  const d = Math.floor(total / 86400), h = Math.floor((total % 86400) / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return (d > 0 ? d + ' дн. ' : '') + pad(h) + ':' + pad(m) + ':' + pad(s);
}

let wasUnlocked = null;
function tick() {
  const st = nyState();
  const titleText = fmt(st.unlocked ? CONFIG.titleAfter : CONFIG.titleBefore);
  const hero = $('#heroTitle');
  if (hero && hero.textContent !== titleText) hero.textContent = titleText;
  document.title = titleText;
  const chip = $('#chip');
  if (chip) chip.hidden = st.unlocked;
  $$('[data-countdown], .countdown-live').forEach((el) => { el.textContent = fmtLeft(st.remaining); });
  if (window.__finalDoor) window.__finalDoor.setLocked(!st.unlocked);
  if (wasUnlocked === false && st.unlocked) celebrateUnlock();
  wasUnlocked = st.unlocked;
}

/* ---------------- Модалки ---------------- */
const modal = $('#modal');
const modalBody = $('#modalBody');
let lastFocus = null;

function posterFor(src) {
  return String(src || '').replace(/^assets\/video\//, 'assets/poster/').replace(/\.(mp4|webm|mov)(\?.*)?$/i, '.jpg');
}
function videoHTML(src) {
  const poster = posterFor(src);
  return `<div class="video-wrap">
    <video class="card-video" controls playsinline webkit-playsinline x5-playsinline preload="metadata" poster="${esc(poster)}" src="${esc(src)}"></video>
    <button type="button" class="video-play" aria-label="Воспроизвести видео">▶</button>
    <div class="video-err" hidden>Видео не запустилось. <a href="${esc(src)}" target="_blank" rel="noopener">Открыть видео напрямую</a></div>
  </div>`;
}
function mediaHTML(it) {
  if (it.video) return videoHTML(it.video);
  if (it.photo) return `<img class="card-photo" src="${esc(it.photo)}" alt="" loading="lazy">`;
  return '';
}
function galleryHTML(items) {
  if (!items.length) return '';
  if (items.length === 1) return `<div class="gallery">${mediaHTML(items[0])}${items[0].caption ? `<div class="slide-cap">${esc(items[0].caption)}</div>` : ''}</div>`;
  const slides = items.map((it, idx) => `<div class="slide${idx === 0 ? ' active' : ''}">${mediaHTML(it)}${it.caption ? `<div class="slide-cap">${esc(it.caption)}</div>` : ''}</div>`).join('');
  return `<div class="gallery" data-gallery>
      <div class="slides">${slides}</div>
      <div class="gal-nav">
        <button type="button" class="gal-btn" data-prev aria-label="Предыдущее">‹</button>
        <span class="gal-count"><span data-cur>1</span> / ${items.length}</span>
        <button type="button" class="gal-btn" data-next aria-label="Следующее">›</button>
      </div>
    </div>`;
}
function tracksHTML(tracks) {
  if (!tracks || !tracks.length) return '';
  return `<div class="tracklist">${tracks.map((t, i) => `<button type="button" class="track" data-track="${i}">
      <span class="track-ico">▶</span>
      <span class="track-name">${esc(t.name)}</span>
    </button>`).join('')}</div>`;
}

function openModal(inner) {
  lastFocus = document.activeElement;
  modalBody.innerHTML = inner;
  modal.hidden = false;
  requestAnimationFrame(() => modal.classList.add('open'));
  document.body.classList.add('modal-open');
  const closeBtn = modalBody.querySelector('.card-close');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  bindGallery();
  bindTracks();
  bindVideos();
  bindWishes();
  Sound.duck(true);
  setTimeout(() => { const c = modalBody.querySelector('.card-close'); if (c) c.focus({ preventScroll: true }); }, 80);
}
function closeModal() {
  if (modal.hidden) return;
  Sound.closeWindow();
  Sound.duck(false);
  modal.classList.remove('open');
  $$('video', modalBody).forEach((v) => { try { v.pause(); } catch (e) {} });
  stopTracks();
  document.body.classList.remove('modal-open');
  setTimeout(() => {
    if (!modal.classList.contains('open')) { modal.hidden = true; modalBody.innerHTML = ''; }
  }, 260);
  if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
}
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

function bindVideos() {
  $$('.video-wrap', modalBody).forEach((wrap) => {
    const v = wrap.querySelector('video');
    const btn = wrap.querySelector('.video-play');
    const err = wrap.querySelector('.video-err');
    if (!v || !btn) return;
    const showBtn = () => { btn.hidden = false; };
    const hideBtn = () => { btn.hidden = true; };
    const showErr = (why) => { if (err) err.hidden = false; try { console.warn('video play failed:', why); } catch (x) {} };
    btn.addEventListener('click', (e) => {
      try { e.preventDefault(); e.stopPropagation(); } catch (x) {}
      if (err) err.hidden = true;
      /* play() вызываем СРАЗУ, синхронно внутри тапа — иначе телефон может не разрешить звук */
      let p = null;
      try { p = v.play(); } catch (x) { showErr(x); }
      if (p && typeof p.then === 'function') {
        p.then(hideBtn).catch((x) => {
          hideBtn(); /* прячем большую кнопку, чтобы были видны родные кнопки плеера */
          if (x && x.name === 'NotAllowedError') { if (err) err.hidden = true; }
          else showErr(x);
        });
      } else {
        hideBtn();
      }
      try { Sound.uiOn(); } catch (x) {}
    });
    v.addEventListener('play', () => { hideBtn(); if (err) err.hidden = true; });
    v.addEventListener('playing', hideBtn);
    v.addEventListener('pause', () => { if (v.ended) showBtn(); });
    v.addEventListener('ended', showBtn);
    v.addEventListener('error', () => { showErr('error event'); showBtn(); });
    v.addEventListener('loadeddata', () => { /* keep play overlay */ });
  });
}

function bindGallery() {
  const gal = modalBody.querySelector('[data-gallery]');
  if (!gal) return;
  const slides = $$('.slide', gal);
  const curEl = gal.querySelector('[data-cur]');
  let idx = 0;
  function show(n) {
    const curVideo = slides[idx].querySelector('video');
    if (curVideo) { try { curVideo.pause(); } catch (e) {} }
    Sound.swipe(n > idx ? 1 : -1);
    slides[idx].classList.remove('active');
    idx = (n + slides.length) % slides.length;
    slides[idx].classList.add('active');
    curEl.textContent = idx + 1;
  }
  gal.querySelector('[data-prev]').addEventListener('click', () => show(idx - 1));
  gal.querySelector('[data-next]').addEventListener('click', () => show(idx + 1));
  let sx = 0, sy = 0;
  gal.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  gal.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) show(idx + (dx < 0 ? 1 : -1));
  }, { passive: true });
}

/* Плеер треков: обычный <audio controls> прямо в окне (его родная кнопка ▶
   работает на любом телефоне, даже если автозапуск из кода запрещён). */
let trackAudio = null, trackIndex = -1, trackList = [];
function bindTracks() {
  const wrap = modalBody.querySelector('.tracklist');
  if (!wrap) return;
  const card = modalBody.querySelector('.card');
  const idxMatch = card && card.dataset.trackList;
  trackList = (idxMatch !== undefined && idxMatch !== '' && CONFIG.memories[+idxMatch] && CONFIG.memories[+idxMatch].tracks) ? CONFIG.memories[+idxMatch].tracks : [];
  trackAudio = modalBody.querySelector('#nativeAudio');
  trackIndex = -1;
  if (trackAudio) {
    const mark = () => updateTrackUI();
    trackAudio.addEventListener('play', mark);
    trackAudio.addEventListener('playing', mark);
    trackAudio.addEventListener('pause', mark);
    trackAudio.addEventListener('ended', () => { stopTracks(); });
    trackAudio.addEventListener('error', () => { try { console.warn('audio error', trackAudio && trackAudio.error); } catch (e) {} mark(); });
  }
  $$('.track', wrap).forEach((btn) => {
    const i = +btn.dataset.track;
    if (!trackList[i] || !trackList[i].src) { btn.disabled = true; btn.classList.add('track--off'); return; }
    btn.addEventListener('click', () => toggleTrack(i));
  });
  const shuffle = modalBody.querySelector('#shufflePlaylist');
  if (shuffle) {
    shuffle.addEventListener('click', () => {
      const ok = trackList.map((t, i) => (t && t.src ? i : -1)).filter((i) => i >= 0);
      if (!ok.length) return;
      try { Sound.uiOn(); } catch (e) {}
      let pick = ok[(Math.random() * ok.length) | 0];
      if (ok.length > 1 && pick === trackIndex) pick = ok[(ok.indexOf(pick) + 1) % ok.length];
      toggleTrack(pick);
    });
  }
}
function updateTrackUI() {
  $$('.track', modalBody).forEach((btn, i) => {
    const playing = trackIndex === i && trackAudio && !trackAudio.paused;
    btn.classList.toggle('playing', playing);
    const ico = btn.querySelector('.track-ico');
    if (ico) ico.textContent = playing ? '❚❚' : '▶';
  });
}
function stopTracks() {
  if (trackAudio) { try { trackAudio.pause(); } catch (e) {} }
  trackIndex = -1;
  updateTrackUI();
}
function toggleTrack(i) {
  const t = trackList[i];
  if (!t || !t.src) return;
  if (!trackAudio) trackAudio = modalBody.querySelector('#nativeAudio');
  if (!trackAudio) return;
  if (trackIndex === i) {
    if (trackAudio.paused) {
      let p = null;
      try { p = trackAudio.play(); } catch (e) {}
      if (p && p.catch) p.catch(() => {});
    } else {
      try { trackAudio.pause(); } catch (e) {}
    }
    updateTrackUI();
    return;
  }
  try { trackAudio.pause(); } catch (e) {}
  const bg = $('#bgMusic');
  if (bg && !bg.paused) { try { bg.pause(); } catch (e) {} }
  trackIndex = i;
  if (trackAudio.getAttribute('src') !== t.src) {
    trackAudio.setAttribute('src', t.src);
    try { trackAudio.load(); } catch (e) {}
  }
  /* play() — синхронно внутри нажатия; если телефон всё равно не даст,
     ниже остаётся родной плеер с кнопкой ▶ */
  let p = null;
  try { p = trackAudio.play(); } catch (e) {}
  if (p && p.catch) p.catch(() => { updateTrackUI(); });
  updateTrackUI();
  $$('video', modalBody).forEach((v) => { try { v.pause(); } catch (e) {} });
}

function bindWishes() {
  const btn = modalBody.querySelector('#wishBtn');
  const out = modalBody.querySelector('#wishOut');
  if (!btn || !out) return;
  const wishes = (CONFIG.wishes && CONFIG.wishes.length) ? CONFIG.wishes : ['Пусть всё будет хорошо!'];
  let last = -1;
  btn.addEventListener('click', () => {
    Sound.uiOn();
    let idx = Math.floor(Math.random() * wishes.length);
    if (wishes.length > 1 && idx === last) idx = (idx + 1) % wishes.length;
    last = idx;
    out.classList.remove('pop');
    void out.offsetWidth;
    out.textContent = wishes[idx];
    out.classList.add('pop');
    burstAt(window.innerWidth / 2, window.innerHeight * 0.45, ['#ffd166', '#fff2b8', '#ff9f1c', '#ffffff']);
  });
}

function openMemory(i) {
  const m = CONFIG.memories[i];
  const items = (m.media || []).filter((x) => x && (x.video || x.photo));
  const wishBlock = (m.kind === 'wishes') ? `
      <div class="wish-box">
        <div class="wish-out" id="wishOut">Нажми кнопку — судьба (и мой рандом) скажут.</div>
        <button type="button" class="wish-btn" id="wishBtn">🎉 Хлопнуть хлопушку</button>
      </div>` : '';
  const playable = (m.tracks || []).filter((t) => t && t.src);
  const shuffleBlock = playable.length > 1 ? `<button type="button" class="playlist-shuffle" id="shufflePlaylist">🎲 Включить любую из любимых</button>` : '';
  const audioBlock = playable.length ? `<audio class="track-audio" id="nativeAudio" controls playsinline preload="none" src="${esc(playable[0].src)}"></audio>` : '';
  const playerBlock = playable.length ? shuffleBlock + audioBlock + tracksHTML(m.tracks) : '';
  const gallery = galleryHTML(items);
  const html = `<div class="card" data-track-list="${i}">
      <button class="card-close" type="button" aria-label="Закрыть">×</button>
      ${playable.length ? '' : gallery}
      <p class="card-kicker">${esc(m.label)}</p>
      <h2 class="card-title">${esc(fmt(m.title))}</h2>
      <div class="card-text">${paragraphs(m.text)}</div>
      ${wishBlock}
      ${playable.length ? playerBlock + gallery : playerBlock}
    </div>`;
  openModal(html);
  Sound.openWindow();
}

function openFinal() {
  const f = CONFIG.final;
  const video = f.video ? videoHTML(f.video) : '';
  const sign = CONFIG.fromName ? `<p class="card-sign">— ${esc(CONFIG.fromName)}</p>` : '';
  openModal(`<div class="card card--final">
      <button class="card-close" type="button" aria-label="Закрыть">×</button>
      ${video}
      <p class="card-kicker">${esc(f.label || 'Окно')}</p>
      <h2 class="card-title">${esc(fmt(f.heading || 'С Новым годом, {name}!'))}</h2>
      <div class="card-text">${paragraphs(f.text)}</div>
      ${sign}
    </div>`);
  Sound.openWindow();
}

function onFinalClick() {
  const st = nyState();
  if (st.unlocked) { openFinal(); return; }
  Sound.locked();
  openModal(`<div class="card card--locked">
      <button class="card-close" type="button" aria-label="Закрыть">×</button>
      <div class="lock-big">❄</div>
      <h2 class="card-title">Окно ещё заморожено</h2>
      <div class="card-text"><p>Оно откроется в полночь — когда в ${esc(CONFIG.cityIn || CONFIG.city)} наступит Новый год.</p></div>
      <div class="big-countdown countdown-live">${fmtLeft(st.remaining)}</div>
      <p class="card-hint">до Нового года в ${esc(CONFIG.cityIn || CONFIG.city)}</p>
    </div>`);
}

function openSecretModal() {
  openModal(`<div class="card card--secret">
      <button class="card-close" type="button" aria-label="Закрыть">×</button>
      <div class="secret-flake">⛄</div>
      <p class="card-kicker">${esc(CONFIG.secretKicker || 'Секрет')}</p>
      <h2 class="card-title">${esc(CONFIG.secretTitle || 'Секретная фраза')}</h2>
      <div class="secret-phrase">${esc((CONFIG.secretWords || []).join(' '))}</div>
      ${CONFIG.secretText ? `<div class="card-text"><p>${esc(CONFIG.secretText)}</p></div>` : ''}
    </div>`);
  Sound.secretDone();
}

function celebrateUnlock() {
  Sound.fanfare();
  Sound.fireworksShow(6500);
  fireworks(9000);
  setTimeout(() => { if (nyState().unlocked) openFinal(); }, 1300);
}

/* ---------------- Снеговики (игра) ---------------- */
let caught = 0;
const totalWords = (CONFIG.secretWords || []).length;
function renderCatchbar() {
  const c = $('#catchCount');
  if (c) c.textContent = caught + '/' + totalWords;
  const w = $('#catchWords');
  if (w) w.innerHTML = (CONFIG.secretWords || []).map((word, i) => (i < caught ? `<span class="word">${esc(word)}</span>` : '<span class="word word--empty">⛄</span>')).join('');
  const bar = $('#catchbar');
  if (bar) bar.classList.toggle('done', caught >= totalWords);
}
function showFloatWord(x, y, word) {
  const el = document.createElement('div');
  el.className = 'floatword';
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.textContent = word;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}
function collectSnowman(index, screenX, screenY) {
  if (index < 0 || index >= totalWords) return;
  if (window.__snowmen && window.__snowmen.collected[index]) return;
  if (window.__snowmen) window.__snowmen.collect(index);
  const word = CONFIG.secretWords[caught];
  Sound.catchWord(caught);
  caught++;
  burstAt(screenX, screenY, ['#ffffff', '#d6e9ff', '#ffe6a8', '#bfe9ff']);
  showFloatWord(screenX, screenY, word);
  renderCatchbar();
  if (caught >= totalWords) {
    setTimeout(() => { Sound.fireworksShow(2200); fireworks(2800); openSecretModal(); }, 500);
  }
}

/* ---------------- 2D FX (салют поверх 3D) ---------------- */
const fx = document.createElement('canvas');
fx.id = 'fx2d';
document.body.appendChild(fx);
const fxCtx = fx.getContext('2d');
let FW = 0, FH = 0, DPR = 1, parts = [], fwUntil = 0, lastBurst = 0;
const FW_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#ffffff', '#ff9f1c', '#c77dff'];
function resizeFx() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  FW = window.innerWidth; FH = window.innerHeight;
  fx.width = Math.round(FW * DPR); fx.height = Math.round(FH * DPR);
  fxCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
function burstAt(x, y, colors) {
  const cols = colors || FW_COLORS;
  const n = 30 + ((Math.random() * 18) | 0);
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, sp = 2.2 + Math.random() * 3.6;
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2, life: 50 + ((Math.random() * 20) | 0), max: 70, col: cols[(Math.random() * cols.length) | 0], r: 1.2 + Math.random() * 1.8, g: 0.045 });
  }
}
function fireworks(ms = 4000) { fwUntil = performance.now() + ms; }
function fxFrame(now) {
  fxCtx.clearRect(0, 0, FW, FH);
  if (now < fwUntil && now - lastBurst > 280) {
    lastBurst = now;
    burstAt(FW * (0.15 + Math.random() * 0.7), FH * (0.14 + Math.random() * 0.28), FW_COLORS);
    Sound.firework(Math.random() * 1.4 - 0.7, 0);
  }
  if (parts.length) {
    fxCtx.save();
    fxCtx.globalCompositeOperation = 'lighter';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vx *= 0.985; p.vy = p.vy * 0.985 + p.g; p.x += p.vx; p.y += p.vy; p.life--;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const t = p.life / p.max;
      fxCtx.globalAlpha = Math.max(0, Math.min(1, t * 1.2));
      fxCtx.fillStyle = p.col;
      fxCtx.beginPath(); fxCtx.arc(p.x, p.y, p.r * (0.5 + t * 0.7), 0, Math.PI * 2); fxCtx.fill();
    }
    fxCtx.restore();
  }
  requestAnimationFrame(fxFrame);
}

/* ---------------- Fallback (если WebGL не завёлся) ---------------- */
function initFallback() {
  const fb = document.getElementById('fallbackStreet');
  const scene = document.getElementById('scene');
  if (scene) scene.style.display = 'none';
  if (!fb) return;
  fb.hidden = false;
  fb.innerHTML = `
    <div class="fallback-inner">
      <p class="fallback-note">3D не завёлся на этом устройстве, но все окна и игра работают тут.</p>
      <div class="fallback-grid" id="fallbackGrid"></div>
      <h3 class="fallback-h">Снеговики (нажми, чтобы собрать)</h3>
      <div class="fallback-snowmen" id="fallbackSnowmen"></div>
    </div>`;
  const grid = fb.querySelector('#fallbackGrid');
  CONFIG.memories.forEach((m, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fallback-card';
    b.innerHTML = `<span class="fc-k">${esc(m.label)}</span><span class="fc-t">${esc(m.title)}</span>`;
    b.addEventListener('click', () => openMemory(i));
    grid.appendChild(b);
  });
  const fin = document.createElement('button');
  fin.type = 'button'; fin.className = 'fallback-card fallback-card--final';
  fin.innerHTML = `<span class="fc-k">Главное окно</span><span class="fc-t">${esc(CONFIG.final.label || 'Окно Васи')}</span><span class="fc-s" id="fallbackFinalState"></span>`;
  fin.addEventListener('click', onFinalClick);
  grid.appendChild(fin);

  const smWrap = fb.querySelector('#fallbackSnowmen');
  (CONFIG.secretWords || []).forEach((w, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fallback-sm'; b.textContent = '⛄';
    b.setAttribute('aria-label', 'Снеговик ' + (i + 1));
    b.addEventListener('click', (e) => {
      if (b.classList.contains('gone')) return;
      const r = b.getBoundingClientRect();
      collectSnowman(i, r.left + r.width / 2, r.top + r.height / 2);
      b.classList.add('gone');
      b.disabled = true;
    });
    smWrap.appendChild(b);
  });

  // patch final state
  const oldTick = tick;
  // handled in tick via __finalDoor absence; but also update fallback label
  window.__fallbackFinal = () => {
    const el = document.getElementById('fallbackFinalState');
    if (!el) return;
    const st = nyState();
    el.textContent = st.unlocked ? 'открыто ✦' : ('до полуночи: ' + fmtLeft(st.remaining));
  };
}

/* ---------------- Быстрый доступ к окнам ---------------- */
function initNav() {
  const box = document.getElementById('nav');
  if (!box) return;
  CONFIG.memories.forEach((m, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'nav-dot';
    b.textContent = String(i + 1);
    b.title = m.label + ' · ' + fmt(m.title);
    b.setAttribute('aria-label', 'Открыть: ' + b.title);
    b.addEventListener('click', () => openMemory(i));
    box.appendChild(b);
  });
  const f = document.createElement('button');
  f.type = 'button'; f.className = 'nav-dot nav-dot--final';
  f.textContent = '★';
  f.title = 'Главное окно — откроется в полночь';
  f.setAttribute('aria-label', 'Главное окно');
  f.addEventListener('click', onFinalClick);
  box.appendChild(f);
}

/* ---------------- Музыка ---------------- */
function playlistTracks() {
  const out = [];
  (CONFIG.memories || []).forEach((m) => (m.tracks || []).forEach((t) => { if (t && t.src) out.push(t); }));
  return out.filter((t, i, a) => a.findIndex((x) => x.src === t.src) === i);
}
function initMusic() {
  const btn = $('#musicBtn');
  const audio = $('#bgMusic');
  if (!btn || !audio) return;
  const playlist = playlistTracks();
  const fixed = CONFIG.music || '';
  if (!fixed && !playlist.length) { btn.hidden = true; return; }
  let cur = -1;
  if (fixed) audio.src = fixed;
  audio.loop = !!fixed;
  btn.hidden = false;
  btn.title = 'Включить любимую музыку';
  const playRandom = () => {
    if (!playlist.length) return;
    let idx = (Math.random() * playlist.length) | 0;
    if (playlist.length > 1 && idx === cur) idx = (idx + 1) % playlist.length;
    cur = idx;
    audio.src = playlist[idx].src;
    btn.title = 'Играет: ' + playlist[idx].name;
    audio.play().then(() => btn.classList.add('playing')).catch(() => {});
  };
  btn.addEventListener('click', () => {
    if (!audio.paused) { audio.pause(); return; }
    try { Sound.uiOn(); } catch (e) {}
    if (fixed) {
      if (audio.getAttribute('src') !== fixed) audio.src = fixed;
      const p = audio.play();
      if (p && p.catch) p.catch(() => btn.classList.remove('playing'));
    } else {
      playRandom();
    }
  });
  audio.addEventListener('ended', () => {
    if (!fixed) playRandom();
    else { try { audio.currentTime = 0; audio.play(); } catch (e) {} }
  });
  audio.addEventListener('play', () => {
    btn.classList.add('playing');
    if (trackAudio) { try { trackAudio.pause(); } catch (e) {} }
  });
  audio.addEventListener('pause', () => btn.classList.remove('playing'));
  audio.addEventListener('error', () => btn.classList.remove('playing'));
}

/* ---------------- Старт ---------------- */
function init() {
  $('#heroSub').textContent = CONFIG.subtitle || '';
  $('#chipCity').textContent = CONFIG.cityIn || CONFIG.city || '';
  renderCatchbar();
  resizeFx();
  window.addEventListener('resize', () => { clearTimeout(window.__rs2); window.__rs2 = setTimeout(resizeFx, 150); });
  requestAnimationFrame(fxFrame);

  const ok = init3D();
  if (!ok) initFallback();
  initNav();

  // wrap tick to also update fallback
  const baseTick = tick;
  const wrappedTick = () => { baseTick(); if (window.__fallbackFinal) window.__fallbackFinal(); };
  // replace tick reference by calling wrapped in interval and also calling once
  wrappedTick();
  setInterval(wrappedTick, 500);
  setTimeout(() => { const h = $('#hint'); if (h) h.classList.add('gone'); }, 12000);

  initMusic();
  Sound.init();
}
init();
