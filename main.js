/* ===========================================
   HISTORY OF MEMES: deck runtime
   Fixed 1920x1080 stage, keyboard/click/swipe nav, click steps,
   URL hash, progress bar, local audio/video, ambient canvas.
   =========================================== */

/* === CONSTANTS === */
const STAGE_W = 1920;
const STAGE_H = 1080;
const FLIP_MS = 400;
const KEEP_SLIDE_COUNT = 2;
const SWIPE_PX = 50;
const RICK_CLICKS = 3;
const RICK_ID = 'dQw4w9WgXcQ';
/* Local media (works offline). Keys are the clip IDs used in data-audio and data-clip. */
const MEDIA = {
    'IUNOCi0RxhA': './media/bruh.mp3',
    '-BqVKDB9sDw': './media/faaah.mp3',
    'ioE_O7Lm0I4': './media/ominous.mp3',
    [RICK_ID]: './media/rick.mp4',
};
const VIDEO_EXT = '.mp4';
/* DVD-style logo: heavy italic word on top, a disc (ellipse) below with a cut-out word */
const LOGO_TOP = 'MEMES';
const LOGO_DISC = 'LOL';
const LOGO_FONT = "'Arial Black', 'Helvetica Neue', Impact, sans-serif";
const LOGO_COMIC = "'Comic Sans MS', 'Comic Sans', 'Chalkboard SE', cursive";
const LOGO_COLORS = ['#ffd400', '#3ee6ff', '#ff5fd2', '#7dff6a', '#ff3b3b', '#b44bff'];
const LOGO_W = 380;
const LOGO_H = 250;
const DISC_RY = 48;
const DISC_FONT_SIZE = 56;
const TOP_CENTER_Y = 82;
const FIT_PROBE_SIZE = 100;
/* Main logo moves in straight lines and hits a corner every MAIN_CYCLE_S seconds.
   MAIN_X_TRIPS / MAIN_Y_TRIPS = full wall-to-wall trips per cycle (no shared factor). */
const MAIN_CYCLE_S = 240;
const MAIN_X_TRIPS = 13;
const MAIN_Y_TRIPS = 25;
const MAIN_START_FRAC = 0.4;
const CORNER_MS = 2200;
const CORNER_SIZE = 90;
const CORNER_CENTER_SIZE = 220;
const CORNER_PAD_X = 260;
/* Last slide only: a crowd of smaller logos (px per second) */
const FINALE_LOGOS = [
    { scale: 0.9, vx: 210, vy: 150 },
    { scale: 0.7, vx: -180, vy: 230 },
    { scale: 0.6, vx: 250, vy: -170 },
    { scale: 0.5, vx: -220, vy: -200 },
    { scale: 0.8, vx: 160, vy: -190 },
];
const NEXT_KEYS = ['ArrowRight', 'ArrowDown', ' ', 'Enter', 'PageDown'];
const PREV_KEYS = ['ArrowLeft', 'ArrowUp', 'Backspace', 'PageUp'];

/* === STATE === */
const stage = document.querySelector('.deck-stage');
const slides = [...document.querySelectorAll('.slide')];
const bar = document.querySelector('.progress-bar');
let idx = 0;
let step = 0;
let audioFrame = null;
const KEEP_SLIDE = slides.findIndex(s => s.hasAttribute('data-audio-keep'));

/* === STAGE SCALING === */
function fit() {
    const s = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H);
    const x = (innerWidth - STAGE_W * s) / 2;
    const y = (innerHeight - STAGE_H * s) / 2;
    stage.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}
addEventListener('resize', fit);
fit();

/* === MEDIA (audio only, or visible video) === */
function mountFrame(parent, id, cls) {
    const src = MEDIA[id];
    const f = document.createElement(src.endsWith(VIDEO_EXT) ? 'video' : 'audio');
    f.src = src;
    f.autoplay = true;
    f.playsInline = true;
    f.className = cls;
    f.dataset.id = id;
    parent.appendChild(f);
    return f;
}
function stopAudio() { audioFrame?.remove(); audioFrame = null; }
function setAudio(id) {
    if (audioFrame && audioFrame.dataset.id === id) return;
    stopAudio();
    if (id) audioFrame = mountFrame(stage, id, 'audio-frame');
}
function resetRick() {
    document.querySelectorAll('.rick-frame').forEach(f => f.remove());
    document.querySelectorAll('.play-btn').forEach(b => { b.hidden = false; });
}
/* The play button only shakes for steps 1-2. Step 3 (click or key) plays the video. */
function syncRick(cur) {
    const slot = cur.querySelector('.rick-slot');
    if (!slot) return;
    const btn = slot.querySelector('.play-btn');
    const frame = slot.querySelector('.rick-frame');
    if (step >= RICK_CLICKS) {
        btn.hidden = true;
        if (!frame) mountFrame(slot, RICK_ID, 'rick-frame');
        return;
    }
    frame?.remove();
    btn.hidden = false;
    if (step > 0) {
        btn.classList.remove('nope');
        void btn.offsetWidth;
        btn.classList.add('nope');
    }
}
/* A video with data-autoplay plays when its panel shows, and rewinds when it hides */
function syncAutoplay(cur) {
    document.querySelectorAll('video[data-autoplay]').forEach(v => {
        const on = cur.contains(v) && v.closest('[data-show]').classList.contains('shown');
        if (!on) { v.pause(); v.currentTime = 0; }
        else if (v.paused && v.currentTime === 0) v.play().catch(() => {});
    });
}
document.querySelector('.play-btn')?.addEventListener('click', () => next());

/* Sound slide: each button replays its own clip on click */
document.querySelectorAll('.clip-btn').forEach(b => b.addEventListener('click', () => {
    stopAudio();
    audioFrame = mountFrame(stage, b.dataset.clip, 'audio-frame');
}));

/* === RENDER + NAVIGATION === */
function maxStep(s) { return +s.dataset.steps || 0; }
function render() {
    slides.forEach((s, i) => s.classList.toggle('active', i === idx));
    const cur = slides[idx];
    cur.querySelectorAll('[data-step]').forEach(el => el.classList.toggle('shown', step >= +el.dataset.step));
    bar.style.width = `${((idx + 1) / slides.length) * 100}%`;
    /* Merged slides: each panel shows for a step range such as "0", "1-2" */
    cur.querySelectorAll('[data-show]').forEach(el => {
        const [from, to = from] = el.dataset.show.split('-').map(Number);
        el.classList.toggle('shown', step >= from && step <= to);
    });
    let wantAudio = cur.dataset.audio && step >= (+cur.dataset.audioStep || 0) ? cur.dataset.audio : null;
    /* A data-audio-keep slide keeps its audio playing until KEEP_SLIDE_COUNT slides have passed, counting itself */
    if (!wantAudio && KEEP_SLIDE >= 0 && idx > KEEP_SLIDE && idx < KEEP_SLIDE + KEEP_SLIDE_COUNT) wantAudio = slides[KEEP_SLIDE].dataset.audio;
    setAudio(wantAudio);
    syncRick(cur);
    syncAutoplay(cur);
}
function show(i, s = 0, push = true) {
    const target = Math.max(0, Math.min(slides.length - 1, i));
    const flipping = (idx === 0 && target === 1) || (idx === 1 && target === 0);
    stage.classList.toggle('cut', flipping);
    if (flipping) {
        stage.classList.add('flip');
        setTimeout(() => stage.classList.remove('flip'), FLIP_MS);
    }
    if (target !== idx) resetRick();
    idx = target;
    step = s;
    render();
    if (push) history.pushState(null, '', `#${idx + 1}`);
}
function next() {
    if (step < maxStep(slides[idx])) { step++; render(); return; }
    if (idx < slides.length - 1) show(idx + 1);
}
function prev() {
    if (step > 0) { step--; render(); return; }
    if (idx > 0) show(idx - 1, maxStep(slides[idx - 1]));
}
window.deck = { show, next, prev };

addEventListener('keydown', e => {
    if (NEXT_KEYS.includes(e.key)) { e.preventDefault(); next(); }
    else if (PREV_KEYS.includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key === 'Home') show(0);
    else if (e.key === 'End') show(slides.length - 1);
});
addEventListener('click', e => {
    if (e.target.closest('a, button, video')) return;
    next();
});
let touchX = null;
addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
addEventListener('touchend', e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) < SWIPE_PX) return;
    if (dx < 0) next(); else prev();
});
addEventListener('popstate', () => show(hashIndex(), 0, false));

function hashIndex() { return (parseInt(location.hash.slice(1), 10) || 1) - 1; }
show(hashIndex(), 0, false);

/* === AMBIENT BACKGROUND: DVD-style bouncing MEMES logo === */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = document.querySelector('.matrix-canvas');
const cx = cv.getContext('2d');
const finaleCv = document.querySelector('.finale-canvas');
const fx = finaleCv?.getContext('2d');

/* Size the top word so it spans the logo width */
cx.font = `italic 900 ${FIT_PROBE_SIZE}px ${LOGO_FONT}`;
const TOP_SIZE = Math.floor((FIT_PROBE_SIZE * LOGO_W) / cx.measureText(LOGO_TOP).width);

function drawLogo(c, x, y, scale, color) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `italic 900 ${TOP_SIZE}px ${LOGO_FONT}`;
    c.fillText(LOGO_TOP, LOGO_W / 2, TOP_CENTER_Y);
    c.beginPath();
    c.ellipse(LOGO_W / 2, LOGO_H - DISC_RY, LOGO_W / 2, DISC_RY, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.font = `italic 900 ${DISC_FONT_SIZE}px ${LOGO_FONT}`;
    c.fillText(LOGO_DISC, LOGO_W / 2, LOGO_H - DISC_RY + 3);
    c.restore();
}

/* Triangle wave: position of a point bouncing between 0 and len */
function tri(u, len) {
    const m = ((u % (2 * len)) + 2 * len) % (2 * len);
    return m <= len ? m : 2 * len - m;
}

const RANGE_X = STAGE_W - LOGO_W;
const RANGE_Y = STAGE_H - LOGO_H;
const MAIN_VX = (MAIN_X_TRIPS * RANGE_X) / MAIN_CYCLE_S;
const MAIN_VY = (MAIN_Y_TRIPS * RANGE_Y) / MAIN_CYCLE_S;
let colorIdx = 0;
let hitsX = null;
let hitsY = null;
let cornerUntil = 0;
let cornerAt = [0, 0];

function drawMain(ts, centerFlash = false) {
    cx.clearRect(0, 0, STAGE_W, STAGE_H);
    const t = (REDUCED ? 0 : ts) / 1000 + MAIN_START_FRAC * MAIN_CYCLE_S;
    const u = MAIN_VX * t;
    const v = MAIN_VY * t;
    const nx = Math.floor(u / RANGE_X);
    const ny = Math.floor(v / RANGE_Y);
    const x = tri(u, RANGE_X);
    const y = tri(v, RANGE_Y);
    if (hitsX !== null && (nx !== hitsX || ny !== hitsY)) {
        colorIdx = (colorIdx + 1) % LOGO_COLORS.length;
        if (nx !== hitsX && ny !== hitsY) { cornerUntil = ts + CORNER_MS; cornerAt = [x + LOGO_W / 2, y + LOGO_H / 2]; }
    }
    hitsX = nx;
    hitsY = ny;
    drawLogo(cx, x, y, 1, LOGO_COLORS[colorIdx]);
    if (ts < cornerUntil) {
        cx.font = `700 ${centerFlash ? CORNER_CENTER_SIZE : CORNER_SIZE}px ${LOGO_COMIC}`;
        cx.fillStyle = LOGO_COLORS[colorIdx];
        cx.textAlign = 'center';
        if (centerFlash) {
            cx.textBaseline = 'middle';
            cx.fillText('CORNER!', STAGE_W / 2, STAGE_H / 2);
        } else {
            cx.fillText('CORNER!', Math.min(Math.max(cornerAt[0], CORNER_PAD_X), STAGE_W - CORNER_PAD_X), Math.min(Math.max(cornerAt[1], CORNER_SIZE), STAGE_H - CORNER_SIZE));
        }
    }
}

/* Last slide: several smaller logos, plain physics */
const crowd = FINALE_LOGOS.map((l, i) => ({
    ...l, w: LOGO_W * l.scale, h: LOGO_H * l.scale,
    x: 120 + i * 300, y: 100 + i * 140, ci: i % LOGO_COLORS.length,
}));
let lastTs = 0;
function drawFinale(ts) {
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
    lastTs = ts;
    if (!fx || !slides[idx].classList.contains('closing')) return;
    fx.clearRect(0, 0, STAGE_W, STAGE_H);
    crowd.forEach(l => {
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        let hit = false;
        if (l.x <= 0 || l.x + l.w >= STAGE_W) { l.vx *= -1; l.x = Math.max(0, Math.min(STAGE_W - l.w, l.x)); hit = true; }
        if (l.y <= 0 || l.y + l.h >= STAGE_H) { l.vy *= -1; l.y = Math.max(0, Math.min(STAGE_H - l.h, l.y)); hit = true; }
        if (hit) l.ci = (l.ci + 1) % LOGO_COLORS.length;
        drawLogo(fx, l.x, l.y, l.scale, LOGO_COLORS[l.ci]);
    });
}

/* === CONFETTI on a corner hit (content slides only) === */
const kx = document.querySelector('.confetti-canvas').getContext('2d');
const CONFETTI_COLORS = LOGO_COLORS.concat(['#ffffff']);
const BURST_COUNT = 200;
const RAIN_COUNT = 160;
const RAIN_MS = 2200;
const GRAVITY = 900;
const DRAG = 0.55;
const SPREAD_RAD = 1.3;
const BURST_SPEED = [350, 1500];
const CONFETTI_LIFE_S = 4;
const MAX_FRAME_S = 0.05;
const rnd = (a, b) => a + Math.random() * (b - a);
let confetti = [];
let lastCorner = 0;
let rainUntil = 0;
let confettiTs = 0;
function piece(x, y, vx, vy) {
    confetti.push({ x, y, vx, vy, rot: rnd(0, 6.28), vr: rnd(-9, 9), w: rnd(10, 22), h: rnd(6, 12), c: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)], life: CONFETTI_LIFE_S });
}
function burst(x, y) {
    /* Aim into the stage from whichever corner was hit */
    const base = Math.atan2(y < STAGE_H / 2 ? 1 : -1, x < STAGE_W / 2 ? 1 : -1);
    for (let i = 0; i < BURST_COUNT; i++) {
        const a = base + rnd(-SPREAD_RAD, SPREAD_RAD);
        const s = rnd(BURST_SPEED[0], BURST_SPEED[1]);
        piece(x, y, Math.cos(a) * s, Math.sin(a) * s);
    }
}
function stepConfetti(ts) {
    if (cornerUntil !== lastCorner) {
        lastCorner = cornerUntil;
        if (cornerUntil > 0 && !REDUCED && slides[idx].classList.contains('content')) {
            burst(cornerAt[0], cornerAt[1]);
            rainUntil = ts + RAIN_MS;
        }
    }
    const dt = confettiTs ? Math.min((ts - confettiTs) / 1000, MAX_FRAME_S) : 0;
    confettiTs = ts;
    if (ts < rainUntil) {
        const n = Math.round((RAIN_COUNT * dt * 1000) / RAIN_MS);
        for (let i = 0; i < n; i++) piece(rnd(0, STAGE_W), -20, rnd(-80, 80), rnd(100, 320));
    }
    if (!confetti.length) return;
    kx.clearRect(0, 0, STAGE_W, STAGE_H);
    confetti = confetti.filter(p => p.life > 0 && p.y < STAGE_H + 40);
    confetti.forEach(p => {
        p.vy += GRAVITY * dt;
        p.vx -= p.vx * DRAG * dt;
        p.vy -= p.vy * DRAG * dt * 0.5;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.life -= dt;
        kx.save();
        kx.globalAlpha = Math.min(1, p.life);
        kx.translate(p.x, p.y);
        kx.rotate(p.rot);
        kx.fillStyle = p.c;
        kx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        kx.restore();
    });
}

function loopBackground(ts) {
    drawMain(ts);
    drawFinale(ts);
    stepConfetti(ts);
    if (!REDUCED) requestAnimationFrame(loopBackground);
}
requestAnimationFrame(loopBackground);
