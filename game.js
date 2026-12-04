/* =========================================================
   🐱 냥냥 수박 팝! — game.js  (v3.0.0)
   수박게임(Suika Game) 방식의 물리 기반 합체 퍼즐.
   외부 CDN 없이 자체 2D 원형 물리 엔진 + Canvas 2D 렌더러로 동작한다.
   ========================================================= */
(function () {
  'use strict';

  /* ==================== 데이터 ==================== */
  // 9단계 진화 도감 (r = 기준 반지름, 보드 폭 366px 기준)
  const TIERS = [
    { name: '아기냥',    r: 15,   bA: '#FFFEF9', bB: '#FBEFD8', bC: '#EFD9B4', ear: 'tri',    earC: '#FFF6E4', earIn: '#FFD3DE', eye: 'shiny',  acc: 'none',    ink: '#6B503A' },
    { name: '멍냥',      r: 20.5, bA: '#FFF4E3', bB: '#FBD9AE', bC: '#EFBC82', ear: 'floppy', earC: '#F3C791', earIn: '#E7A96F', eye: 'shiny',  acc: 'nose',    ink: '#6B4A2A' },
    { name: '토냥',      r: 26,   bA: '#FFF4F9', bB: '#FFD3E4', bC: '#F8AECB', ear: 'long',   earC: '#FFDCEA', earIn: '#FFAFCB', eye: 'shiny',  acc: 'none',    ink: '#7A4A5C' },
    { name: '말차냥',    r: 32,   bA: '#F4FDE8', bB: '#C8E9A2', bC: '#9BC96F', ear: 'tri',    earC: '#D6F0B4', earIn: '#A9D57E', eye: 'happy',  acc: 'leaf',    ink: '#4E6B34' },
    { name: '딸기냥',    r: 39,   bA: '#FFE7E7', bB: '#FFA9AE', bC: '#F0727F', ear: 'tri',    earC: '#FFBFC4', earIn: '#FF8E97', eye: 'shiny',  acc: 'seeds',   ink: '#7A3B40' },
    { name: '치즈냥',    r: 46.5, bA: '#FFFDEC', bB: '#FFE79A', bC: '#F7CB53', ear: 'tri',    earC: '#FFF0B4', earIn: '#F7C86A', eye: 'wink',   acc: 'cheese',  ink: '#7A5B1E' },
    { name: '고등어냥',  r: 55,   bA: '#EFF6FD', bB: '#C4D6EA', bC: '#93AEC9', ear: 'tri',    earC: '#D8E6F4', earIn: '#A9C1D8', eye: 'sleepy', acc: 'stripes', ink: '#3F5568' },
    { name: '곰냥',      r: 65,   bA: '#F8F3FF', bB: '#D8C6F4', bC: '#B49BE0', ear: 'round',  earC: '#CBB5EE', earIn: '#B29AE6', eye: 'happy',  acc: 'muzzle',  ink: '#54407A' },
    { name: '왕관냥',    r: 76,   bA: '#FFFCE6', bB: '#FFE27A', bC: '#F5B93A', ear: 'tri',    earC: '#FFEFA8', earIn: '#F6C258', eye: 'shiny',  acc: 'crown',   ink: '#7A5210' }
  ];
  const MAX_LEVEL = TIERS.length;
  // 새로 태어난 단계 기준 점수
  const SCORE_BY_LEVEL = [0, 10, 24, 46, 80, 132, 210, 330, 520, 900];
  const KING_BONUS = 3000;

  const STORE = {
    best: 'nyang.suika.best',
    bestLevel: 'nyang.suika.bestLevel',
    played: 'nyang.suika.played'
  };

  const PHYS = {
    gravity: 2350,
    restitution: 0.10,
    wallRestitution: 0.24,
    friction: 0.07,
    airDrag: 0.9993,
    maxSpeed: 2500,
    iterations: 4,
    slop: 0.35,
    fixed: 1 / 120,
    maxBodies: 90
  };

  const FIXED = PHYS.fixed;
  const DROP_COOLDOWN = 360;      // ms
  const GAME_OVER_SECONDS = 2.0;  // 점선 위 체류 시간
  const COMBO_WINDOW = 620;       // ms
  const SPRITE_MARGIN = 1.36;     // 스프라이트 여백(귀·왕관)

  const DEFAULT_ITEMS = { hammer: 3, shake: 2, evolve: 2 };
  const SPAWN_TABLE = [1, 1, 1, 1, 2, 2, 3];

  /* ==================== DOM ==================== */
  const $ = function (id) { return document.getElementById(id); };
  const clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  const randPick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };
  const nowMs = function () { return performance.now(); };

  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d');
  const boardWrap = $('boardWrap');

  let dpr = Math.min(window.devicePixelRatio || 1, 2.5);

  /* ==================== 상태 ==================== */
  const state = {
    running: false,
    paused: false,
    over: false,
    score: 0,
    best: 0,
    bestLevel: 1,
    maxLevel: 1,
    bodies: [],
    nextId: 1,
    curLevel: 1,
    nextLevel: 1,
    aimX: 0,
    dragging: false,
    pointerId: null,
    moveAim: 0,
    readyAt: 0,
    combo: 0,
    lastMergeAt: 0,
    merges: 0,
    drops: 0,
    items: Object.assign({}, DEFAULT_ITEMS),
    pendingItem: null,
    revived: false,
    danger: false,
    noMerge: false,   // 테스트 전용(게임오버 검증): 합체 비활성
    overReason: '',
    fx: [],
    texts: [],
    flash: 0,
    metrics: { fps: 60, frames: 0, fpsAt: 0 }
  };

  const geo = {
    W: 366, H: 500, unit: 1,
    left: 5, right: 361, bottom: 495,
    spawnY: 46, deadlineY: 100
  };

  let rafId = 0;
  let lastT = 0;
  let acc = 0;
  let shakeT = 0;
  let shakeDir = 1;

  /* ==================== 스프라이트 ==================== */
  const spriteCache = new Map();

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---- 냥이 그리기 (원점 중심, R = 몸통 반지름) ---- */
  function earTri(c, R, side, fill, inner) {
    c.beginPath();
    c.moveTo(side * R * 0.16, -R * 0.78);
    c.quadraticCurveTo(side * R * 0.42, -R * 1.22, side * R * 0.84, -R * 0.96);
    c.quadraticCurveTo(side * R * 0.64, -R * 0.56, side * R * 0.30, -R * 0.50);
    c.closePath();
    c.fillStyle = fill; c.fill();
    c.lineWidth = R * 0.035; c.strokeStyle = 'rgba(120,85,55,.14)'; c.stroke();

    c.beginPath();
    c.moveTo(side * R * 0.31, -R * 0.76);
    c.quadraticCurveTo(side * R * 0.45, -R * 1.02, side * R * 0.69, -R * 0.89);
    c.quadraticCurveTo(side * R * 0.55, -R * 0.66, side * R * 0.39, -R * 0.62);
    c.closePath();
    c.fillStyle = inner; c.fill();
  }
  function earFloppy(c, R, side, fill, inner) {
    c.save();
    c.translate(side * R * 0.80, -R * 0.26);
    c.rotate(side * 0.30);
    c.beginPath(); c.ellipse(0, 0, R * 0.30, R * 0.47, 0, 0, Math.PI * 2);
    c.fillStyle = fill; c.fill();
    c.lineWidth = R * 0.035; c.strokeStyle = 'rgba(120,85,55,.15)'; c.stroke();
    c.beginPath(); c.ellipse(side * R * 0.03, R * 0.04, R * 0.16, R * 0.30, 0, 0, Math.PI * 2);
    c.fillStyle = inner; c.fill();
    c.restore();
  }
  function earLong(c, R, side, fill, inner) {
    c.save();
    c.translate(side * R * 0.35, -R * 0.94);
    c.rotate(side * 0.13);
    c.beginPath(); c.ellipse(0, 0, R * 0.19, R * 0.47, 0, 0, Math.PI * 2);
    c.fillStyle = fill; c.fill();
    c.lineWidth = R * 0.035; c.strokeStyle = 'rgba(140,80,110,.15)'; c.stroke();
    c.beginPath(); c.ellipse(0, R * 0.05, R * 0.10, R * 0.31, 0, 0, Math.PI * 2);
    c.fillStyle = inner; c.fill();
    c.restore();
  }
  function earRound(c, R, side, fill, inner) {
    c.beginPath(); c.arc(side * R * 0.66, -R * 0.62, R * 0.31, 0, Math.PI * 2);
    c.fillStyle = fill; c.fill();
    c.lineWidth = R * 0.035; c.strokeStyle = 'rgba(90,60,120,.14)'; c.stroke();
    c.beginPath(); c.arc(side * R * 0.66, -R * 0.62, R * 0.19, 0, Math.PI * 2);
    c.fillStyle = inner; c.fill();
  }

  function star(c, x, y, r, fill) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = fill; c.fill();
  }

  function darken(hex, k) {
    const h = hex.replace('#', '');
    const r = Math.round(parseInt(h.slice(0, 2), 16) * k);
    const g = Math.round(parseInt(h.slice(2, 4), 16) * k);
    const b = Math.round(parseInt(h.slice(4, 6), 16) * k);
    return 'rgb(' + Math.min(255, r) + ',' + Math.min(255, g) + ',' + Math.min(255, b) + ')';
  }

  function paintCat(c, lv, R) {
    const t = TIERS[lv - 1];
    const ink = t.ink;
    const mini = R < 13.5;   // 도감 바 등 아주 작은 크기: 대비 강화

    // ---- 귀 ----
    if (t.ear === 'tri') {
      earTri(c, R, -1, t.earC, t.earIn);
      earTri(c, R, 1, t.earC, t.earIn);
    } else if (t.ear === 'floppy') {
      earFloppy(c, R, -1, t.earC, t.earIn);
      earFloppy(c, R, 1, t.earC, t.earIn);
    } else if (t.ear === 'long') {
      earLong(c, R, -1, t.earC, t.earIn);
      earLong(c, R, 1, t.earC, t.earIn);
    } else {
      earRound(c, R, -1, t.earC, t.earIn);
      earRound(c, R, 1, t.earC, t.earIn);
    }

    // ---- 몸통 ----
    const g = c.createRadialGradient(-R * 0.34, -R * 0.42, R * 0.10, 0, R * 0.10, R * 1.12);
    if (mini) {
      g.addColorStop(0, t.bA);
      g.addColorStop(0.50, t.bB);
      g.addColorStop(1, darken(t.bC, 0.92));
    } else {
      g.addColorStop(0, t.bA);
      g.addColorStop(0.58, t.bB);
      g.addColorStop(1, t.bC);
    }
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = R * (mini ? 0.055 : 0.04);
    c.strokeStyle = mini ? 'rgba(90,60,35,.42)' : 'rgba(100,72,45,.20)';
    c.stroke();

    // 아래쪽 음영
    const sh = c.createRadialGradient(0, R * 0.55, R * 0.15, 0, R * 0.45, R * 1.05);
    sh.addColorStop(0, 'rgba(120,80,40,.14)');
    sh.addColorStop(1, 'rgba(120,80,40,0)');
    c.beginPath(); c.arc(0, 0, R * 0.99, 0, Math.PI * 2); c.fillStyle = sh; c.fill();

    // 광택
    c.save();
    c.beginPath(); c.arc(0, 0, R * 0.99, 0, Math.PI * 2); c.clip();
    c.beginPath();
    c.ellipse(-R * 0.36, -R * 0.52, R * 0.34, R * 0.20, -0.55, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,' + (mini ? 0.13 : 0.42) + ')';
    c.fill();
    c.restore();

    // ---- 단계별 무늬 ----
    if (t.acc === 'seeds') {
      c.fillStyle = 'rgba(255,246,214,.92)';
      const pts = [[-0.52, -0.30], [-0.22, -0.52], [0.20, -0.50], [0.52, -0.26], [-0.58, 0.16], [0.58, 0.14], [-0.34, 0.48], [0.34, 0.46]];
      for (let i = 0; i < pts.length; i++) {
        c.beginPath();
        c.ellipse(pts[i][0] * R, pts[i][1] * R, R * 0.045, R * 0.065, pts[i][0] * 0.6, 0, Math.PI * 2);
        c.fill();
      }
    } else if (t.acc === 'cheese') {
      c.fillStyle = 'rgba(233,178,44,.55)';
      const holes = [[-0.46, -0.30, 0.13], [0.44, -0.38, 0.10], [-0.30, 0.46, 0.11], [0.40, 0.42, 0.08]];
      for (let i = 0; i < holes.length; i++) {
        c.beginPath(); c.arc(holes[i][0] * R, holes[i][1] * R, holes[i][2] * R, 0, Math.PI * 2); c.fill();
      }
    } else if (t.acc === 'stripes') {
      c.strokeStyle = 'rgba(96,124,152,.62)';
      c.lineWidth = R * 0.115;
      c.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.arc(i * R * 0.42, -R * 0.62, R * 0.30, Math.PI * 0.15, Math.PI * 0.85);
        c.stroke();
      }
      c.beginPath();
      c.arc(-R * 0.02, -R * 0.34, R * 0.72, Math.PI * 1.16, Math.PI * 1.42);
      c.stroke();
    } else if (t.acc === 'muzzle') {
      c.beginPath();
      c.ellipse(0, R * 0.30, R * 0.40, R * 0.28, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.fill();
    }

    // ---- 얼굴 ----
    const eyeY = -R * 0.06;
    const eyeX = R * (mini ? 0.33 : 0.35);
    const eyeR = R * (mini ? 0.165 : 0.125);

    function drawEye(x, mode) {
      if (mode === 'happy') {
        c.beginPath();
        c.arc(x, eyeY + R * 0.05, R * 0.135, Math.PI * 1.12, Math.PI * 1.88);
        c.lineWidth = R * 0.055; c.strokeStyle = ink; c.lineCap = 'round'; c.stroke();
      } else if (mode === 'sleepy') {
        c.beginPath();
        c.moveTo(x - R * 0.15, eyeY);
        c.quadraticCurveTo(x, eyeY + R * 0.10, x + R * 0.15, eyeY);
        c.lineWidth = R * 0.05; c.strokeStyle = ink; c.lineCap = 'round'; c.stroke();
      } else {
        c.beginPath(); c.ellipse(x, eyeY, eyeR, eyeR * 1.18, 0, 0, Math.PI * 2);
        c.fillStyle = ink; c.fill();
        c.beginPath(); c.arc(x - eyeR * 0.34, eyeY - eyeR * 0.42, eyeR * 0.36, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,.95)'; c.fill();
        c.beginPath(); c.arc(x + eyeR * 0.34, eyeY + eyeR * 0.34, eyeR * 0.20, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,.6)'; c.fill();
      }
    }

    if (t.eye === 'wink') { drawEye(-eyeX, 'shiny'); drawEye(eyeX, 'happy'); }
    else if (t.eye === 'sleepy') { drawEye(-eyeX, 'sleepy'); drawEye(eyeX, 'sleepy'); }
    else if (t.eye === 'happy') { drawEye(-eyeX, 'happy'); drawEye(eyeX, 'happy'); }
    else { drawEye(-eyeX, 'shiny'); drawEye(eyeX, 'shiny'); }

    // 코
    if (t.acc === 'nose' || t.acc === 'muzzle') {
      c.beginPath();
      c.moveTo(0, R * 0.06);
      c.lineTo(R * 0.075, R * 0.13);
      c.lineTo(-R * 0.075, R * 0.13);
      c.closePath();
      c.fillStyle = ink; c.fill();
    }

    // 입 (ω)
    const my = t.acc === 'nose' || t.acc === 'muzzle' ? R * 0.28 : R * 0.20;
    c.beginPath();
    c.moveTo(-R * 0.130, my);
    c.quadraticCurveTo(-R * 0.065, my + R * 0.105, 0, my);
    c.quadraticCurveTo(R * 0.065, my + R * 0.105, R * 0.130, my);
    c.lineWidth = R * 0.05;
    c.strokeStyle = ink;
    c.lineCap = 'round';
    c.stroke();

    // 볼터치
    c.fillStyle = 'rgba(255,138,164,.42)';
    c.beginPath(); c.ellipse(-R * 0.60, R * 0.20, R * 0.155, R * 0.095, -0.15, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(R * 0.60, R * 0.20, R * 0.155, R * 0.095, 0.15, 0, Math.PI * 2); c.fill();

    // 수염
    if (lv >= 7 && !mini) {
      c.strokeStyle = 'rgba(255,255,255,.85)';
      c.lineWidth = R * 0.026;
      c.lineCap = 'round';
      for (let s = -1; s <= 1; s += 2) {
        for (let i = 0; i < 2; i++) {
          c.beginPath();
          c.moveTo(s * R * 0.66, R * 0.10 + i * R * 0.13);
          c.lineTo(s * R * (1.02 + i * 0.02), R * (0.02 + i * 0.17));
          c.stroke();
        }
      }
    }

    // 잎 (말차냥)
    if (t.acc === 'leaf') {
      c.save();
      c.translate(0, -R * 0.96);
      c.strokeStyle = '#4E8C36'; c.lineWidth = R * 0.045; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, R * 0.06); c.lineTo(0, -R * 0.10); c.stroke();
      for (let s = -1; s <= 1; s += 2) {
        c.save();
        c.rotate(s * 0.72);
        c.beginPath(); c.ellipse(0, -R * 0.05, R * 0.075, R * 0.17, 0, 0, Math.PI * 2);
        c.fillStyle = s < 0 ? '#8BD65C' : '#6FBF4A'; c.fill();
        c.restore();
      }
      c.restore();
    }

    // 왕관 (왕관냥)
    if (t.acc === 'crown') {
      c.save();
      c.translate(0, -R * 0.98);
      const cw = R * 0.62, chh = R * 0.34;
      const cg = c.createLinearGradient(0, -chh, 0, chh * 0.4);
      cg.addColorStop(0, '#FFF4B0');
      cg.addColorStop(0.55, '#FFD54A');
      cg.addColorStop(1, '#E8A61E');
      c.beginPath();
      c.moveTo(-cw, chh * 0.35);
      c.lineTo(-cw, -chh * 0.45);
      c.lineTo(-cw * 0.48, chh * 0.02);
      c.lineTo(0, -chh * 0.92);
      c.lineTo(cw * 0.48, chh * 0.02);
      c.lineTo(cw, -chh * 0.45);
      c.lineTo(cw, chh * 0.35);
      c.closePath();
      c.fillStyle = cg; c.fill();
      c.lineWidth = R * 0.028; c.strokeStyle = 'rgba(150,100,10,.55)'; c.stroke();
      const gems = [[-cw * 0.52, 0.03, '#FF7EA8'], [0, 0.00, '#7FD8FF'], [cw * 0.52, 0.03, '#8CE79E']];
      for (let i = 0; i < gems.length; i++) {
        c.beginPath();
        c.arc(gems[i][0], chh * gems[i][1] + chh * 0.10, R * 0.055, 0, Math.PI * 2);
        c.fillStyle = gems[i][2]; c.fill();
      }
      c.restore();
      star(c, -R * 0.86, -R * 0.62, R * 0.10, 'rgba(255,255,255,.9)');
      star(c, R * 0.88, -R * 0.56, R * 0.08, 'rgba(255,255,255,.85)');
    }

    // 안쪽 림
    c.beginPath();
    c.arc(0, 0, R * 0.985, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(255,255,255,' + (mini ? 0.22 : 0.42) + ')';
    c.lineWidth = R * 0.028;
    c.stroke();
  }

  function getSprite(level, R) {
    const rr = Math.round(R * 2) / 2;
    const key = level + '|' + rr + '|' + dpr.toFixed(2);
    let hit = spriteCache.get(key);
    if (hit) return hit;

    const side = Math.max(8, Math.ceil(rr * 2 * SPRITE_MARGIN * dpr));
    const cv = document.createElement('canvas');
    cv.width = side; cv.height = side;
    const c = cv.getContext('2d');
    c.translate(side / 2, side / 2);
    c.scale(dpr, dpr);
    paintCat(c, level, rr);
    const out = { c: cv, css: side / dpr };
    if (spriteCache.size > 160) spriteCache.clear();
    spriteCache.set(key, out);
    return out;
  }

  let shadowSprite = null;
  function getShadow() {
    if (shadowSprite) return shadowSprite;
    const S = 64;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(110,80,45,.30)');
    g.addColorStop(0.55, 'rgba(110,80,45,.16)');
    g.addColorStop(1, 'rgba(110,80,45,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    shadowSprite = cv;
    return cv;
  }

  /* ==================== 레이아웃 ==================== */
  function layout() {
    const W = Math.max(220, boardWrap.clientWidth);
    const H = Math.max(240, boardWrap.clientHeight);
    const unit = Math.min(W / 366, H / 470);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';

    const prevW = geo.W, prevH = geo.H;
    const scale = unit / (geo.unit || unit);

    geo.W = W; geo.H = H; geo.unit = unit;
    geo.left = Math.round(5 * Math.min(1.4, unit));
    geo.right = W - geo.left;
    geo.bottom = H - Math.round(5 * Math.min(1.4, unit));
    geo.spawnY = 46 * unit;
    geo.deadlineY = Math.max(geo.spawnY + 26 * unit + 12, 96 * unit);

    if (state.bodies.length && (prevW !== W || prevH !== H)) {
      for (const b of state.bodies) {
        b.r = TIERS[b.level - 1].r * unit;
        b.x = (b.x / prevW) * W;
        b.y = (b.y / prevH) * H;
      }
    }
    state.aimX = clamp(state.aimX || W / 2, geo.left + 20, geo.right - 20);
    spriteCache.clear();
  }

  /* ==================== 물리 ==================== */
  function makeBody(level, x, y, vx, vy) {
    const r = TIERS[level - 1].r * geo.unit;
    return {
      id: state.nextId++,
      level: level,
      r: r,
      x: x, y: y,
      vx: vx || 0, vy: vy || 0,
      ang: (Math.random() * 2 - 1) * 0.16,
      age: 0,
      overT: 0,
      contacts: 0,
      squash: 0,
      born: nowMs()
    };
  }

  function bodyMass(b) { return b.r * b.r; }

  function wallCollide(b) {
    const e = PHYS.wallRestitution;
    if (b.x - b.r < geo.left) {
      b.x = geo.left + b.r;
      if (b.vx < 0) { b.vx = -b.vx * e; b.vy *= 0.99; }
    }
    if (b.x + b.r > geo.right) {
      b.x = geo.right - b.r;
      if (b.vx > 0) { b.vx = -b.vx * e; b.vy *= 0.99; }
    }
    if (b.y + b.r > geo.bottom) {
      b.y = geo.bottom - b.r;
      if (b.vy > 0) {
        if (b.vy > 260 * geo.unit) b.squash = Math.min(0.22, b.vy / (4200 * geo.unit));
        b.vy = -b.vy * 0.14;
        b.vx *= 0.90;
      }
    }
    if (b.y < -b.r * 14) { b.y = -b.r * 13; b.vy = 0; }
  }

  function resolvePair(a, b, collect) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const rr = a.r + b.r;
    let d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr || d2 === 0) return;
    const d = Math.sqrt(d2);
    const overlap = rr - d;
    if (overlap <= 0) return;

    if (collect && a.level === b.level && !state.noMerge) {
      state.mergeQueue.push(a.id, b.id);
    }

    const nx = dx / d, ny = dy / d;
    const ma = bodyMass(a), mb = bodyMass(b);
    const invA = 1 / ma, invB = 1 / mb;
    const invSum = invA + invB;

    // 위치 보정
    const corr = Math.max(overlap - PHYS.slop, 0) * 0.6 / invSum;
    a.x -= nx * corr * invA;
    a.y -= ny * corr * invA;
    b.x += nx * corr * invB;
    b.y += ny * corr * invB;

    // 상대 속도
    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      // 느린 접촉은 반발 없이 흡수 (쌓인 냥이가 떨지 않도록)
      const e = (-vn < 90 * geo.unit) ? 0 : PHYS.restitution;
      const jn = -(1 + e) * vn / invSum;
      a.vx -= jn * nx * invA;
      a.vy -= jn * ny * invA;
      b.vx += jn * nx * invB;
      b.vy += jn * ny * invB;

      // 접선 마찰
      const tx = -ny, ty = nx;
      const vt = rvx * tx + rvy * ty;
      let jt = -vt * PHYS.friction / invSum;
      const maxJt = Math.abs(jn) * 0.85;
      jt = clamp(jt, -maxJt, maxJt);
      a.vx -= jt * tx * invA;
      a.vy -= jt * ty * invA;
      b.vx += jt * tx * invB;
      b.vy += jt * ty * invB;
    }
    a.contacts++; b.contacts++;
  }

  function physicsStep(dt) {
    const g = PHYS.gravity * geo.unit;
    const bodies = state.bodies;
    state.mergeQueue = [];

    // 적분
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.age += dt;
      b.contacts = 0;
      b.vy += g * dt;
      b.vx *= PHYS.airDrag;
      b.vy *= PHYS.airDrag;
      const sp2 = b.vx * b.vx + b.vy * b.vy;
      const mx = PHYS.maxSpeed * geo.unit;
      if (sp2 > mx * mx) {
        const k = mx / Math.sqrt(sp2);
        b.vx *= k; b.vy *= k;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.ang += (b.vx / b.r) * dt * 0.75;
      if (b.squash > 0) b.squash *= Math.pow(0.0001, dt);
      wallCollide(b);
    }

    // 접촉 해소
    for (let it = 0; it < PHYS.iterations; it++) {
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const rr = a.r + b.r;
          if (dx * dx + dy * dy >= rr * rr) continue;
          resolvePair(a, b, it === 0);
        }
      }
    }

    // 접촉 후 벽 재보정
    for (let i = 0; i < bodies.length; i++) wallCollide(bodies[i]);

    // 가라앉은 몸통 감쇄 (떨림 방지)
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const sp = Math.hypot(b.vx, b.vy);
      if (b.contacts > 0) {
        if (sp < 45 * geo.unit) {
          b.vx *= 0.72; b.vy *= 0.72;
          if (Math.abs(b.vx) < 1.2) b.vx = 0;
          if (Math.abs(b.vy) < 1.2) b.vy = 0;
        } else if (sp < 320 * geo.unit) {
          b.vx *= 0.985; b.vy *= 0.985;
        }
      }
      if (b.y - b.r > geo.bottom + 40) b.dead = true;
    }

    processMerges();
    checkGameOver(dt);
  }

  /* ==================== 합체 ==================== */
  function processMerges() {
    const q = state.mergeQueue;
    state.mergeQueue = [];
    if (!q.length) return;

    const used = Object.create(null);
    const pairs = [];
    for (let i = 0; i + 1 < q.length; i += 2) {
      const a = q[i], b = q[i + 1];
      if (a === b) continue;
      pairs.push([a, b]);
    }
    if (!pairs.length) return;

    const byId = Object.create(null);
    for (const b of state.bodies) byId[b.id] = b;

    for (let i = 0; i < pairs.length; i++) {
      const idA = pairs[i][0], idB = pairs[i][1];
      if (used[idA] || used[idB]) continue;
      const a = byId[idA], b = byId[idB];
      if (!a || !b) continue;
      if (a.level !== b.level) continue;
      const dd = Math.hypot(b.x - a.x, b.y - a.y);
      if (dd > (a.r + b.r) * 1.15) continue;
      used[idA] = true; used[idB] = true;
      mergeBodies(a, b);
    }

    if (Object.keys(used).length) {
      state.bodies = state.bodies.filter(function (b) { return !used[b.id]; });
    }
  }

  function mergeBodies(a, b) {
    const level = a.level;
    const ma = bodyMass(a), mb = bodyMass(b);
    const mt = ma + mb;
    const mx = (a.x * ma + b.x * mb) / mt;
    const my = (a.y * ma + b.y * mb) / mt;
    const mvx = (a.vx * ma + b.vx * mb) / mt;
    const mvy = (a.vy * ma + b.vy * mb) / mt;

    // 콤보
    const t = nowMs();
    state.combo = (t - state.lastMergeAt < COMBO_WINDOW) ? state.combo + 1 : 1;
    state.lastMergeAt = t;
    state.merges++;

    if (level >= MAX_LEVEL) {
      // 왕관냥 + 왕관냥 → 대왕 팝!
      const bonus = KING_BONUS;
      addScore(bonus);
      burst(mx, my, 46, ['#FFD54A', '#FFF3B0', '#FF9EC4', '#8CE7D8'], 1.5);
      floatText(mx, my - 10, '+' + bonus, '#FF8A3C', 26);
      showCombo('대왕 팝!', true);
      if (S && S.king) S.king();
      state.flash = 0.45;
      return;
    }

    const newLevel = level + 1;
    const nb = makeBody(newLevel, mx, my, mvx * 0.42, mvy * 0.42 - 42 * geo.unit);
    nb.ang = (a.ang + b.ang) / 2;
    nb.squash = 0.16;
    state.bodies.push(nb);

    const comboMul = 1 + 0.3 * Math.min(6, state.combo - 1);
    const pts = Math.round(SCORE_BY_LEVEL[newLevel] * comboMul);
    addScore(pts);

    burst(mx, my, 12 + newLevel * 2, colorRamp(newLevel), 1 + newLevel * 0.06);
    floatText(mx, my - nb.r * 0.3, '+' + pts, state.combo > 1 ? '#FF8A3C' : '#2F8C68', 15 + newLevel * 0.7);

    if (state.combo >= 2) showCombo('콤보 x' + state.combo, false);
    if (S && S.merge) S.merge(newLevel);
    if (newLevel > state.maxLevel) {
      state.maxLevel = newLevel;
      updateHUD(true);
      if (newLevel >= MAX_LEVEL) {
        floatText(geo.W / 2, geo.H * 0.42, '👑 대왕 왕관냥 탄생!', '#E8781E', 21);
        if (S && S.fever) S.fever();
        state.flash = 0.35;
      }
    }
  }

  function colorRamp(level) {
    const t = TIERS[Math.min(MAX_LEVEL, level) - 1];
    return [t.bB, t.bC, '#FFFFFF', '#FFD54A', '#FFB6C9'];
  }

  /* ==================== 점수 / HUD ==================== */
  function addScore(n) {
    state.score += n;
    if (state.score > state.best) {
      state.best = state.score;
      safeSet(STORE.best, String(state.best));
    }
    updateHUD(false);
  }

  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function updateHUD(newLevelPulse) {
    $('scoreValue').textContent = fmtNum(state.score);
    $('bestValue').textContent = fmtNum(state.best);
    drawMini($('nextCanvas'), state.nextLevel, true);
    $('nextName').textContent = TIERS[state.nextLevel - 1].name;
    updateEvoBar(newLevelPulse);
  }

  function fmtNum(n) {
    try { return Number(n).toLocaleString('ko-KR'); } catch (e) { return String(n); }
  }

  function buildIntroEvo() {
    const box = $('introEvo');
    if (!box) return;
    box.innerHTML = '';
    [1, 3, 5, 7, 9].forEach(function (lv, i) {
      if (i) {
        const a = document.createElement('span');
        a.className = 'ie-arrow';
        a.textContent = '›';
        box.appendChild(a);
      }
      const cv = document.createElement('canvas');
      const px = Math.round(30 * dpr);
      cv.width = px; cv.height = px;
      box.appendChild(cv);
      drawMini(cv, lv, true, true);
    });
  }

  let evoBuilt = false;
  const evoEls = [];
  function buildEvoBar() {
    const bar = $('evoBar');
    bar.innerHTML = '';
    for (let i = 1; i <= MAX_LEVEL; i++) {
      const step = document.createElement('span');
      step.className = 'evo-step';
      const cv = document.createElement('canvas');
      const px = Math.round(22 * dpr);
      cv.width = px; cv.height = px;
      step.appendChild(cv);
      bar.appendChild(step);
      evoEls.push({ el: step, cv: cv });
      drawMini(cv, i, true, true);
      if (i < MAX_LEVEL) {
        const ar = document.createElement('span');
        ar.className = 'evo-arrow';
        ar.textContent = '›';
        bar.appendChild(ar);
      }
    }
    evoBuilt = true;
    updateEvoBar(false);
  }

  function updateEvoBar(pulseNew) {
    if (!evoBuilt) return;
    for (let i = 0; i < evoEls.length; i++) {
      const on = (i + 1) <= state.maxLevel;
      const el = evoEls[i].el;
      el.classList.toggle('on', on);
      if (pulseNew && (i + 1) === state.maxLevel) {
        el.classList.remove('new');
        void el.offsetWidth;
        el.classList.add('new');
        setTimeout(function () { el.classList.remove('new'); }, 700);
      }
    }
  }

  function drawMini(cv, level, sameSize, chip) {
    if (!cv) return;
    const S = cv.width;
    const cssS = S / dpr;
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S, S);
    c.translate(S / 2, S / 2);
    c.scale(dpr, dpr);

    // 도감 바는 같은 크기로, NEXT 미리보기는 실제 크기 비율로
    const base = TIERS[Math.min(3, MAX_LEVEL) - 1].r;
    const R = sameSize
      ? cssS * 0.29
      : cssS * 0.30 * (TIERS[level - 1].r / base);

    if (chip) {
      c.save();
      c.globalAlpha = 0.55;
      c.beginPath(); c.arc(0, 0, R * 1.24, 0, Math.PI * 2);
      c.fillStyle = TIERS[level - 1].bB; c.fill();
      c.restore();
      c.beginPath(); c.arc(0, 0, R * 1.24, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = cssS * 0.035; c.stroke();
    }

    paintCat(c, level, R);
  }

  /* ==================== 연출 ==================== */
  function burst(x, y, n, colors, power) {
    for (let i = 0; i < n; i++) {
      if (state.fx.length > 220) break;
      const a = Math.random() * Math.PI * 2;
      const sp = (60 + Math.random() * 260) * (power || 1) * geo.unit;
      state.fx.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60 * geo.unit,
        life: 0.55 + Math.random() * 0.45,
        max: 1,
        size: (2 + Math.random() * 4) * geo.unit,
        color: colors[(Math.random() * colors.length) | 0],
        shape: Math.random() < 0.3 ? 'star' : 'dot',
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 10
      });
    }
  }

  function floatText(x, y, text, color, size) {
    state.texts.push({ x: x, y: y, vy: -52 * geo.unit, life: 1.0, max: 1.0, text: text, color: color || '#2F8C68', size: (size || 16) * geo.unit });
  }

  function updateFx(dt) {
    for (let i = state.fx.length - 1; i >= 0; i--) {
      const p = state.fx[i];
      p.life -= dt;
      if (p.life <= 0) { state.fx.splice(i, 1); continue; }
      p.vy += 900 * geo.unit * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.y > geo.bottom - 2) { p.y = geo.bottom - 2; p.vy *= -0.4; p.vx *= 0.8; }
    }
    for (let i = state.texts.length - 1; i >= 0; i--) {
      const t = state.texts[i];
      t.life -= dt;
      if (t.life <= 0) { state.texts.splice(i, 1); continue; }
      t.y += t.vy * dt;
      t.vy *= 0.965;
    }
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.6);
  }

  function drawFx() {
    for (let i = 0; i < state.fx.length; i++) {
      const p = state.fx[i];
      const a = Math.max(0, Math.min(1, p.life / 0.6));
      ctx.globalAlpha = a;
      if (p.shape === 'star') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        star(ctx, 0, 0, p.size * 1.7, p.color);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < state.texts.length; i++) {
      const t = state.texts[i];
      const k = t.life / t.max;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.font = '900 ' + t.size.toFixed(1) + 'px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, t.size * 0.17);
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  let comboTimer = 0;
  function showCombo(text, king) {
    const el = $('comboBanner');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    el.style.fontSize = king ? '30px' : '';
    clearTimeout(comboTimer);
    comboTimer = setTimeout(function () { el.classList.remove('show'); }, 1100);
  }

  let toastTimer = 0;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1700);
  }

  /* ==================== 게임 오버 ==================== */
  function checkGameOver(dt) {
    if (state.over || !state.running) return;
    let danger = false;
    let deadly = false;
    for (let i = 0; i < state.bodies.length; i++) {
      const b = state.bodies[i];
      const above = (b.y - b.r) < geo.deadlineY;
      // 떨어지는 중(무접촉·상승 중)이 아닌, 무언가에 받쳐진 냥이만 위험으로 센다
      const resting = b.contacts > 0 && b.vy > -160 * geo.unit;
      if (above && b.age > 0.7 && resting) {
        b.overT += dt;
      } else {
        b.overT = Math.max(0, b.overT - dt * 2.2);
      }
      if (b.overT > 0.12) danger = true;
      if (b.overT >= GAME_OVER_SECONDS) deadly = true;
    }
    if (danger !== state.danger) {
      state.danger = danger;
      boardWrap.classList.toggle('danger', danger);
      if (danger && S && S.warn) S.warn();
    }
    if (deadly) triggerGameOver('line');
  }

  function triggerGameOver(reason) {
    if (state.over) return;
    state.over = true;
    state.running = false;
    state.danger = false;
    boardWrap.classList.remove('danger');
    state.overReason = reason || 'line';
    if (S && S.gameover) S.gameover();

    if (state.maxLevel > state.bestLevel) {
      state.bestLevel = state.maxLevel;
      safeSet(STORE.bestLevel, String(state.bestLevel));
    }
    if (state.score > state.best) {
      state.best = state.score;
      safeSet(STORE.best, String(state.best));
    }
    $('finalScore').textContent = fmtNum(state.score);
    $('finalBest').textContent = '최고 점수 ' + fmtNum(state.best);
    $('overSub').textContent = state.overReason === 'line'
      ? '점선 위로 냥이가 넘쳤어요'
      : '더 이상 놓을 곳이 없어요';
    $('continueBtn').disabled = state.revived;
    $('continueNote').textContent = state.revived
      ? '이번 판은 이미 한 번 부활했어요'
      : '부활하면 위쪽 냥이를 정리하고 이어가요';
    showScreen('gameOverScreen');
    updateHUD(false);
  }

  /* ==================== 낙하 / 조준 ==================== */
  function clampAim(x) {
    const r = TIERS[state.curLevel - 1].r * geo.unit;
    return clamp(x, geo.left + r + 1, geo.right - r - 1);
  }

  function dropAt(x) {
    if (!state.running || state.over || state.paused) return false;
    const t = nowMs();
    if (t < state.readyAt) return false;
    if (state.bodies.length >= PHYS.maxBodies) { toast('상자가 너무 꽉 찼어요!'); return false; }

    const level = state.curLevel;
    const r = TIERS[level - 1].r * geo.unit;
    const px = clamp(x, geo.left + r + 1, geo.right - r - 1);
    const b = makeBody(level, px, geo.spawnY + r * 0.1, 0, 90 * geo.unit);
    b.ang = (Math.random() * 2 - 1) * 0.3;
    state.bodies.push(b);
    state.drops++;
    state.readyAt = t + DROP_COOLDOWN;
    state.curLevel = state.nextLevel;
    state.nextLevel = randPick(SPAWN_TABLE);
    state.aimX = clampAim(px);
    if (S && S.drop) S.drop();
    updateHUD(false);
    return true;
  }

  /* ==================== 아이템 ==================== */
  function bodyAt(x, y) {
    let best = null, bestD = Infinity;
    for (const b of state.bodies) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < b.r + 14 * geo.unit && d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  function setPendingItem(kind) {
    state.pendingItem = kind;
    const hint = $('itemHint');
    if (kind) {
      hint.hidden = false;
      hint.textContent = kind === 'hammer' ? '🔨 없앨 냥이를 콕! (빈 곳을 누르면 취소)' : '✨ 키울 냥이를 콕! (빈 곳을 누르면 취소)';
    } else {
      hint.hidden = true;
    }
    updateItemButtons();
  }

  function updateItemButtons() {
    $('hammerCount').textContent = String(state.items.hammer);
    $('shakeCount').textContent = String(state.items.shake);
    $('evolveCount').textContent = String(state.items.evolve);
    [['hammer', 'hammerBtn'], ['shake', 'shakeBtn'], ['evolve', 'evolveBtn']].forEach(function (p) {
      const el = $(p[1]);
      el.classList.toggle('depleted', state.items[p[0]] <= 0);
      el.classList.toggle('active', state.pendingItem === p[0]);
    });
  }

  function useItem(kind) {
    if (!state.running || state.over) { toast('게임 중에만 쓸 수 있어요'); return; }
    if (state.pendingItem === kind) { setPendingItem(null); return; }
    if (state.items[kind] <= 0) {
      openAd({ type: 'item', item: kind });
      return;
    }
    if (S && S.tap) S.tap();
    if (kind === 'shake') {
      doShake();
    } else {
      setPendingItem(kind);
    }
  }

  function doShake() {
    state.items.shake--;
    updateItemButtons();
    boardWrap.classList.remove('shake');
    void boardWrap.offsetWidth;
    boardWrap.classList.add('shake');
    setTimeout(function () { boardWrap.classList.remove('shake'); }, 600);
    shakeT = 0.5;
    shakeDir = -1;
    for (const b of state.bodies) {
      b.vx += (Math.random() * 2 - 1) * 190 * geo.unit + (b.x < geo.W / 2 ? 120 : -120) * geo.unit;
      b.vy -= (70 + Math.random() * 110) * geo.unit;
      b.overT = 0;
    }
    if (S && S.shake) S.shake();
    toast('흔들흔들! 틈을 메워요');
  }

  function applyItemTo(kind, b) {
    if (kind === 'hammer') {
      state.items.hammer--;
      burst(b.x, b.y, 16, ['#FFD54A', '#FFFFFF', '#FFB0C8'], 1.1);
      floatText(b.x, b.y - b.r * 0.4, '뿅!', '#E8781E', 18);
      state.bodies = state.bodies.filter(function (x) { return x.id !== b.id; });
      if (S && S.hammer) S.hammer();
    } else if (kind === 'evolve') {
      if (b.level >= MAX_LEVEL) { toast('이미 대왕 왕관냥이에요!'); return; }
      state.items.evolve--;
      const nl = b.level + 1;
      const nb = makeBody(nl, b.x, b.y, b.vx * 0.4, b.vy - 40 * geo.unit);
      nb.ang = b.ang;
      nb.squash = 0.2;
      state.bodies = state.bodies.filter(function (x) { return x.id !== b.id; });
      state.bodies.push(nb);
      burst(b.x, b.y, 18, ['#FFF3B0', '#8CE7D8', '#FFD54A', '#FFFFFF'], 1.15);
      floatText(b.x, b.y - b.r * 0.5, '✨ 진화!', '#7A5BD6', 17);
      if (nl > state.maxLevel) { state.maxLevel = nl; updateHUD(true); }
      if (S && S.evolve) S.evolve();
    }
    setPendingItem(null);
  }

  /* ==================== 광고 ==================== */
  let pendingReward = null;
  let adTimer = 0;
  let adInterval = 0;

  function openAd(reward) {
    pendingReward = reward;
    state.paused = true;
    const modal = $('adModal');
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    const claim = $('adClaimBtn');
    claim.disabled = true;
    $('adEmoji').textContent = reward.type === 'revive' ? '💖' : '🎁';
    $('adTitle').textContent = reward.type === 'revive' ? '광고 보고 부활하기' : '광고 보고 아이템 받기';
    $('adBarFill').style.width = '0%';
    const bar = $('adBarFill');

    const secs = (window.NyangAds && NyangAds.rewardSeconds) ? NyangAds.rewardSeconds() : 3;
    let left = Math.ceil(secs);
    $('adCount').textContent = String(left);

    let started = false;
    const start = function () {
      if (started) return;
      started = true;
      clearInterval(adInterval);
      clearTimeout(adTimer);
      bar.style.transition = 'none';
      bar.style.width = '0%';
      void bar.offsetWidth;
      bar.style.transition = 'width ' + secs + 's linear';
      bar.style.width = '100%';
      left = Math.ceil(secs);
      $('adCount').textContent = String(left);
      adInterval = setInterval(function () {
        left--;
        $('adCount').textContent = String(Math.max(0, left));
        if (left <= 0) clearInterval(adInterval);
      }, 1000);
      adTimer = setTimeout(function () {
        claim.disabled = false;
        $('adCount').textContent = '0';
        if (S && S.reward) S.reward();
      }, secs * 1000);
    };

    if (window.NyangAds && NyangAds.showRewarded) {
      try {
        NyangAds.showRewarded({ onStart: function () { start(); }, onGrant: function () { claim.disabled = false; } });
      } catch (err) {}
      setTimeout(function () { start(); }, 80);
    } else {
      start();
    }
  }

  function closeAd() {
    clearInterval(adInterval);
    clearTimeout(adTimer);
    const modal = $('adModal');
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    pendingReward = null;
    if (state.running) state.paused = false;
  }

  function claimAd() {
    const r = pendingReward;
    closeAd();
    if (!r) return;
    if (r.type === 'item') {
      state.items[r.item] = DEFAULT_ITEMS[r.item];
      updateItemButtons();
      toast('아이템 충전 완료! ' + itemLabel(r.item));
      if (S && S.item) S.item();
    } else if (r.type === 'revive') {
      doRevive();
    }
  }

  function itemLabel(k) {
    return k === 'hammer' ? '🔨 뿅망치' : k === 'shake' ? '🌪️ 흔들기' : '✨ 진화';
  }

  function doRevive() {
    state.revived = true;
    state.noMerge = false;
    // 위험한(위쪽) 냥이부터 최대 6마리 정리
    const sorted = state.bodies.slice().sort(function (a, b) { return (a.y - a.r) - (b.y - b.r); });
    const kill = sorted.slice(0, Math.min(6, sorted.length));
    const killIds = Object.create(null);
    kill.forEach(function (b) { killIds[b.id] = true; burst(b.x, b.y, 10, ['#FFD54A', '#FFB6C9', '#FFFFFF'], 0.9); });
    state.bodies = state.bodies.filter(function (b) { return !killIds[b.id]; });
    for (const b of state.bodies) b.overT = 0;
    state.over = false;
    state.running = true;
    state.paused = false;
    state.danger = false;
    state.readyAt = nowMs() + 600;
    boardWrap.classList.remove('danger');
    hideScreen('gameOverScreen');
    updateHUD(false);
    if (S && S.reward) S.reward();
    toast('부활! 정리하고 이어가요 💖');
  }

  /* ==================== 화면 ==================== */
  function showScreen(id) { $(id).classList.add('show'); }
  function hideScreen(id) { $(id).classList.remove('show'); }

  function startGame(reset) {
    state.noMerge = false;
    if (reset !== false) {
      state.bodies = [];
      state.score = 0;
      state.maxLevel = 1;
      state.merges = 0;
      state.drops = 0;
      state.combo = 0;
      state.revived = false;
      state.items = Object.assign({}, DEFAULT_ITEMS);
      state.curLevel = randPick(SPAWN_TABLE);
      state.nextLevel = randPick(SPAWN_TABLE);
      state.aimX = geo.W / 2;
      state.fx = [];
      state.texts = [];
      state.pendingItem = null;
      setPendingItem(null);
    }
    state.over = false;
    state.paused = false;
    state.running = true;
    state.readyAt = nowMs() + 250;
    state.mergeQueue = [];
    state.danger = false;
    boardWrap.classList.remove('danger');
    hideScreen('introScreen');
    hideScreen('gameOverScreen');
    updateHUD(false);
    updateItemButtons();
    acc = 0;
    lastT = 0;
    safeSet(STORE.played, '1');
  }

  function goHome() {
    state.running = false;
    state.paused = false;
    state.over = false;
    hideScreen('gameOverScreen');
    $('introBest').textContent = fmtNum(state.best);
    $('introTopCat').textContent = state.bestLevel + '단계 ' + TIERS[state.bestLevel - 1].name;
    showScreen('introScreen');
    updateItemButtons();
  }

  /* ==================== 렌더 ==================== */
  function drawBoardBg(t) {
    const W = geo.W, H = geo.H;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,247,224,.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 드롭존(점선 위쪽) 옅은 색
    ctx.fillStyle = 'rgba(155,239,205,.13)';
    ctx.fillRect(0, 0, W, geo.deadlineY);

    // 발바닥 도트 패턴
    ctx.fillStyle = 'rgba(190,170,130,.16)';
    const step = 42 * Math.max(0.9, geo.unit);
    for (let y = geo.deadlineY + step; y < H; y += step) {
      for (let x = step / 2; x < W; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 좌우 벽
    ctx.strokeStyle = 'rgba(205,180,135,.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(geo.left, geo.deadlineY * 0.4);
    ctx.lineTo(geo.left, geo.bottom);
    ctx.moveTo(geo.right, geo.deadlineY * 0.4);
    ctx.lineTo(geo.right, geo.bottom);
    ctx.stroke();

    // 바닥
    const fg = ctx.createLinearGradient(0, geo.bottom - 14, 0, geo.bottom);
    fg.addColorStop(0, 'rgba(224,198,150,.10)');
    fg.addColorStop(1, 'rgba(214,186,130,.42)');
    ctx.fillStyle = fg;
    ctx.fillRect(geo.left, geo.bottom - 14, geo.right - geo.left, 14);
    ctx.strokeStyle = 'rgba(200,172,120,.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(geo.left, geo.bottom);
    ctx.lineTo(geo.right, geo.bottom);
    ctx.stroke();
  }

  function drawDeadline(t) {
    const y = geo.deadlineY;
    const danger = state.danger;
    const blink = danger ? (0.45 + 0.55 * Math.abs(Math.sin(t * 0.008))) : 0.5;

    ctx.save();
    ctx.setLineDash([9, 7]);
    ctx.lineWidth = danger ? 2.6 : 1.6;
    ctx.strokeStyle = danger
      ? 'rgba(240,80,80,' + blink.toFixed(2) + ')'
      : 'rgba(214,150,150,.42)';
    ctx.beginPath();
    ctx.moveTo(geo.left + 2, y);
    ctx.lineTo(geo.right - 2, y);
    ctx.stroke();
    ctx.restore();

    if (danger) {
      ctx.font = '900 ' + (10 * geo.unit + 2).toFixed(1) + 'px -apple-system, "Noto Sans KR", sans-serif';
      ctx.fillStyle = 'rgba(235,70,70,' + (0.55 + 0.45 * Math.abs(Math.sin(t * 0.01))).toFixed(2) + ')';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('⚠ 데드라인', geo.W / 2, y - 4);
    }
  }

  function drawGuide(t) {
    if (!state.running || state.over) return;
    const x = state.aimX;
    const r = TIERS[state.curLevel - 1].r * geo.unit;
    const top = geo.spawnY;
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(70,150,120,.42)';
    ctx.beginPath();
    ctx.moveTo(x, top + r * 0.6);
    ctx.lineTo(x, geo.bottom - 1);
    ctx.stroke();
    ctx.restore();

    // 낙하 지점 표시
    ctx.beginPath();
    ctx.ellipse(x, geo.bottom - 3, r * 0.55, 4 * geo.unit + 1, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(70,160,125,.22)';
    ctx.fill();
  }

  function drawAimCat(t) {
    if (!state.running || state.over) return;
    const r = TIERS[state.curLevel - 1].r * geo.unit;
    const bob = Math.sin(t * 0.005) * 2.4 * geo.unit;
    const ready = nowMs() >= state.readyAt;
    const sp = getSprite(state.curLevel, r);
    ctx.save();
    ctx.globalAlpha = ready ? 1 : 0.55;
    const scale = ready ? 1 : 0.92;
    const size = sp.css * scale;
    ctx.translate(state.aimX, geo.spawnY + bob);
    if (!ready) ctx.rotate(Math.sin(t * 0.03) * 0.02);
    ctx.drawImage(sp.c, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  function drawBody(b) {
    const sp = getSprite(b.level, b.r);
    const sh = getShadow();
    ctx.drawImage(sh, b.x - b.r * 1.05, b.y - b.r * 0.55, b.r * 2.1, b.r * 2.1);
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.squash > 0.004) {
      ctx.scale(1 + b.squash * 0.55, 1 - b.squash * 0.45);
    }
    ctx.rotate(b.ang);
    ctx.drawImage(sp.c, -sp.css / 2, -sp.css / 2, sp.css, sp.css);
    ctx.restore();
  }

  function render(t) {
    const W = geo.W, H = geo.H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    drawBoardBg(t);
    drawDeadline(t);
    drawGuide(t);

    for (let i = 0; i < state.bodies.length; i++) drawBody(state.bodies[i]);
    drawFx();
    drawAimCat(t);

    if (state.flash > 0) {
      ctx.fillStyle = 'rgba(255,240,180,' + (state.flash * 0.5).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    if (state.pendingItem) {
      // 선택 대기 중 보드 살짝 하이라이트
      ctx.strokeStyle = 'rgba(255,200,70,.55)';
      ctx.lineWidth = 2.5;
      roundRect(3, 3, W - 6, H - 6, 18);
      ctx.stroke();
    }
  }

  /* ==================== 루프 ==================== */
  function loop(t) {
    rafId = requestAnimationFrame(loop);
    if (!lastT) lastT = t;
    let frameDt = (t - lastT) / 1000;
    lastT = t;
    if (frameDt > 0.2) frameDt = 0.2;
    if (frameDt <= 0) frameDt = 1 / 60;

    if (state.running && !state.paused && !state.over) {
      acc += frameDt;
      let steps = 0;
      while (acc >= FIXED && steps < 10) {
        physicsStep(FIXED);
        acc -= FIXED;
        steps++;
        if (state.over) break;
      }
      if (steps >= 10) acc = 0;
    } else {
      acc = 0;
    }

    // 흔들기 잔격
    if (shakeT > 0) {
      shakeT -= frameDt;
      for (const b of state.bodies) {
        b.vx += shakeDir * 3200 * geo.unit * frameDt;
      }
      shakeDir *= -1;
    }

    updateFx(frameDt);
    render(t);

    state.metrics.frames++;
    if (!state.metrics.fpsAt) state.metrics.fpsAt = t;
    else if (t - state.metrics.fpsAt > 1000) {
      state.metrics.fps = Math.round(state.metrics.frames * 1000 / (t - state.metrics.fpsAt));
      state.metrics.frames = 0;
      state.metrics.fpsAt = t;
    }
  }

  /* ==================== 입력 ==================== */
  function localX(e) {
    const rect = canvas.getBoundingClientRect();
    return (e.clientX - rect.left) * (geo.W / rect.width);
  }
  function localY(e) {
    const rect = canvas.getBoundingClientRect();
    return (e.clientY - rect.top) * (geo.H / rect.height);
  }

  function onPointerDown(e) {
    if (!state.running || state.over || state.paused) return;
    if (S && S.unlock) S.unlock();
    const x = localX(e), y = localY(e);

    if (state.pendingItem) {
      const b = bodyAt(x, y);
      if (b) {
        applyItemTo(state.pendingItem, b);
      } else {
        setPendingItem(null);
        toast('취소했어요');
      }
      e.preventDefault();
      return;
    }

    state.dragging = true;
    state.pointerId = e.pointerId;
    state.aimX = clampAim(x);
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!state.dragging) return;
    if (state.pointerId != null && e.pointerId != null && e.pointerId !== state.pointerId) return;
    state.aimX = clampAim(localX(e));
    e.preventDefault();
  }

  function onPointerUp(e) {
    if (!state.dragging) return;
    if (state.pointerId != null && e.pointerId != null && e.pointerId !== state.pointerId) return;
    state.dragging = false;
    state.pointerId = null;
    if (!state.running || state.over || state.paused) return;
    dropAt(state.aimX);
    e.preventDefault();
  }

  /* ==================== 초기화 ==================== */
  let S = null;

  function init() {
    S = window.NyangSound || null;

    state.best = parseInt(safeGet(STORE.best) || '0', 10) || 0;
    state.bestLevel = clamp(parseInt(safeGet(STORE.bestLevel) || '1', 10) || 1, 1, MAX_LEVEL);

    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    layout();
    buildEvoBar();
    buildIntroEvo();
    state.curLevel = randPick(SPAWN_TABLE);
    state.nextLevel = randPick(SPAWN_TABLE);
    state.aimX = geo.W / 2;
    updateHUD(false);
    updateItemButtons();

    $('introBest').textContent = fmtNum(state.best);
    $('introTopCat').textContent = state.bestLevel + '단계 ' + TIERS[state.bestLevel - 1].name;

    if (window.NyangAds && NyangAds.mountBanner) NyangAds.mountBanner($('adBanner'));
    if (S && S.isMuted && S.isMuted()) {
      $('soundIcon').textContent = '🔇';
      $('soundBtn').classList.add('off');
      $('soundBtn').setAttribute('aria-pressed', 'false');
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    document.addEventListener('keydown', function (e) {
      if (!state.running || state.over) return;
      if (e.key === 'ArrowLeft') { state.aimX = clampAim(state.aimX - 16 * geo.unit); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { state.aimX = clampAim(state.aimX + 16 * geo.unit); e.preventDefault(); }
      else if (e.key === ' ' || e.key === 'Enter') { dropAt(state.aimX); e.preventDefault(); }
    });

    $('playBtn').addEventListener('click', function () { if (S && S.unlock) S.unlock(); startGame(true); });
    $('retryBtn').addEventListener('click', function () { startGame(true); });
    $('homeBtn').addEventListener('click', goHome);
    $('continueBtn').addEventListener('click', function () { openAd({ type: 'revive' }); });
    $('adClaimBtn').addEventListener('click', claimAd);
    $('adCloseBtn').addEventListener('click', closeAd);

    $('hammerBtn').addEventListener('click', function () { useItem('hammer'); });
    $('shakeBtn').addEventListener('click', function () { useItem('shake'); });
    $('evolveBtn').addEventListener('click', function () { useItem('evolve'); });

    $('helpBtn').addEventListener('click', function () {
      $('helpModal').classList.add('show');
      $('helpModal').setAttribute('aria-hidden', 'false');
      if (state.running) state.paused = true;
    });
    $('helpCloseBtn').addEventListener('click', function () {
      $('helpModal').classList.remove('show');
      $('helpModal').setAttribute('aria-hidden', 'true');
      if (!$('adModal').classList.contains('show')) state.paused = false;
    });

    $('soundBtn').addEventListener('click', function () {
      if (!S) return;
      const m = S.toggle ? S.toggle() : false;
      $('soundIcon').textContent = m ? '🔇' : '🔊';
      $('soundBtn').classList.toggle('off', m);
      $('soundBtn').setAttribute('aria-pressed', m ? 'false' : 'true');
    });

    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(function () { layout(); });
      ro.observe(boardWrap);
    } else {
      window.addEventListener('resize', layout);
    }
    window.addEventListener('orientationchange', function () { setTimeout(layout, 180); });

    document.addEventListener('visibilitychange', function () { lastT = 0; acc = 0; });

    // 서비스워커
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }

    showScreen('introScreen');
    rafId = requestAnimationFrame(loop);
  }

  /* ==================== 테스트/디버그 API ==================== */
  window.NyangSuika = {
    state: state,
    geo: geo,
    start: startGame,
    dropAt: dropAt,
    aimTo: function (x) { state.aimX = clampAim(x); return state.aimX; },
    spawnAt: function (level, x, y, vx, vy) {
      const b = makeBody(level, x, y, vx, vy);
      state.bodies.push(b);
      return b.id;
    },
    bodyAt: bodyAt,
    useItem: useItem,
    applyItemTo: applyItemTo,
    setLevels: function (cur, nxt) { state.curLevel = cur; state.nextLevel = nxt; updateHUD(false); },
    forceOverflow: function () {
      // 테스트용: 같은 단계 냥이를 벌집 모양으로 쌓아 점선 위까지 채운다.
      // (합체를 끄고 쌓기만 하므로 게임오버 판정 자체를 검증한다)
      state.noMerge = true;
      state.bodies = [];
      const level = 6;
      const r = TIERS[level - 1].r * geo.unit;
      const dx = r * 2 + 2;
      const rowH = r * 1.72;
      for (let row = 0; row < 9; row++) {
        const y = geo.bottom - r - row * rowH;
        const off = (row % 2) ? dx / 2 : 0;
        const span = geo.right - geo.left - off;
        const perRow = Math.max(1, Math.floor(span / dx));
        const pad = (span - perRow * dx) / 2;
        for (let i = 0; i < perRow; i++) {
          const x = geo.left + r + off + pad + i * dx;
          const b = makeBody(level, x, y, 0, 0);
          b.age = 5;
          state.bodies.push(b);
        }
        if (y - r < geo.deadlineY - 6 * geo.unit) break;
      }
    },
    revive: doRevive,
    goHome: goHome,
    gameOver: triggerGameOver,
    setNoMerge: function (v) { state.noMerge = !!v; },
    topCatName: function (lv) { return TIERS[lv - 1].name; },
    TIERS: TIERS
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
