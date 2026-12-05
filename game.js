/* =========================================================
   🐱 냥냥 타워 팝! (Nyang Tower Pop) — game.js
   기우뚱 균형 물리 탑 쌓기 · Canvas 2D 자체 구현 (외부 라이브러리 없음)

   · 구름 크레인이 좌우로 흔들리며 모찌 냥이를 옮긴다 → 탭하면 낙하
   · 정중앙 PERFECT = 콤보 배수 + 탑 기울기 회복
   · 빗나간 낙하 = 무게중심(lean) 누적 → 탑이 기우뚱/출렁 → 한계 초과 시 붕괴
   · 층이 높아지면 카메라가 따라 올라가고 배경이 풀밭 → 구름 → 노을 → 우주로 변한다
   ========================================================= */
(function (global) {
  'use strict';

  /* ============================ 0. 유틸 ============================ */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const sgn = (v) => (v < 0 ? -1 : 1);
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  function hexRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(c1, c2, t) {
    return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
  }
  const SND = () => global.NyangSound || null;
  function sfx(name, a, b) {
    const s = SND();
    if (!s || !s[name]) return;
    try { s[name](a, b); } catch (e) {}
  }

  /* ============================ 1. 냥이 도감 ============================ */
  const CATS = [
    { id: 'cheese',  name: '치즈냥', body: '#FFDA92', shade: '#F5B94E', ear: '#F7C46A', inner: '#FFC9D4', patch: '#F2AC38', face: '#6E4B27', stripes: true },
    { id: 'milk',    name: '토냥',   body: '#FFFBF2', shade: '#EBE0CC', ear: '#FFE1E8', inner: '#FFC4D0', patch: '#F7E7D6', face: '#7C6A56', stripes: false },
    { id: 'dog',     name: '멍냥',   body: '#F8CFA6', shade: '#DC9E68', ear: '#CE8E5D', inner: '#F2BAB2', patch: '#C98A5A', face: '#6C4A2E', stripes: false },
    { id: 'matcha',  name: '말차냥', body: '#C8E99C', shade: '#98CE68', ear: '#AEDD84', inner: '#F6C8D0', patch: '#A2D579', face: '#4F6B33', stripes: true },
    { id: 'berry',   name: '딸기냥', body: '#FFB6C8', shade: '#F282A0', ear: '#F99FB8', inner: '#FFDCE4', patch: '#F58BA8', face: '#7C3F53', stripes: false },
    { id: 'calico',  name: '삼색냥', body: '#FFF4E0', shade: '#EBD6BA', ear: '#F1B47C', inner: '#F8C6D0', patch: '#E9A05A', face: '#6C4A2E', stripes: true }
  ];

  /* ============================ 2. 설정 ============================ */
  const CFG = {
    blockW: 72, blockH: 60,
    ratio: 0.84,          // 🐱 모찌 비율 고정 — 블록 세로 = 가로 × ratio (절대 따로 변하지 않는다)
    platformHalf: 110,
    bottomPad: 64,
    craneScreenY: 96,     // 크레인 냥이 중심의 화면 y
    perfectPx: 9.5,       // PERFECT 허용 오차(px)
    slideRatio: 0.55,     // 이만큼 벗어나면 굴러 떨어진다 (블록 폭 대비)
    maxTilt: 0.235,       // 붕괴 기울기(rad) ≈ 13.5°
    leanPerPx: 0.00175,   // 중심 오차 1px 당 누적 기울기
    perfectRelax: 0.62,   // PERFECT 시 기울기 회복 배율
    leanDecay: 0.05,      // 초당 자연 감쇠
    wobble: 7.0,          // 출렁임 각진동수
    wobbleDamp: 0.42,     // 감쇠비
    fallAccel: 2500,
    fallMax: 2800,
    craneAmp: 104,
    craneSpeed: 1.55,
    slowFactor: 0.42,
    slowDrops: 5,
    maxHearts: 3,         // 목숨(하트) 개수 — 빗나갈 때마다 1개씩
    cameraLag: 5.2,

    /* --- 🔥 고층 난이도 커브 (v4.2.0) ---
       층수 = 쌓인 냥이 수. 각 값은 '기본값 대비 배율'. */
    speedStep: 0.35,      // 5층마다 크레인 속도 +35%  (5층 1.35 / 10층 1.70 / 15층 2.05 / 20층 2.40)
    speedMax: 2.45,       // 크레인 속도 배율 상한
    sizeStart: 6,         // 6층부터 냥이가 조금씩 작아진다
    sizeStep: 0.018,      // 층당 축소율
    sizeMin: 0.82,        // 최소 크기 (82%)
    ampStart: 6,          // 6층부터 크레인 왕복 폭이 넓어진다
    ampStep: 0.014,
    ampMax: 1.30,
    leanStart: 10,        // 10층부터 편심 착지 기울기 가중치 상승
    leanStep: 0.03,
    leanMax: 1.45,
    windStep: 0.06,       // 10층부터 고층 흔들림(돌풍) 강도 0→1
    windAmp: 0.022        // 돌풍 최대 흔들림(rad) ≈ 1.3°
  };

  /** 층수 n 에서의 난이도 배율 묶음 */
  function diffAt(n) {
    const f = Math.max(0, Math.floor(n || 0));
    const step = Math.floor(f / 5);
    const speedMul = Math.min(CFG.speedMax, 1 + step * CFG.speedStep);
    const sizeMul = f < CFG.sizeStart
      ? 1
      : clamp(1 - (f - CFG.sizeStart + 1) * CFG.sizeStep, CFG.sizeMin, 1);
    const ampMul = f < CFG.ampStart
      ? 1
      : clamp(1 + (f - CFG.ampStart + 1) * CFG.ampStep, 1, CFG.ampMax);
    const leanMul = f < CFG.leanStart
      ? 1
      : clamp(1 + (f - CFG.leanStart + 1) * CFG.leanStep, 1, CFG.leanMax);
    const wind = f < CFG.leanStart
      ? 0
      : clamp((f - CFG.leanStart + 1) * CFG.windStep, 0, 1);
    return {
      floor: f, step: step, level: clamp(step + 1, 1, 5),
      speedMul: speedMul, sizeMul: sizeMul, ampMul: ampMul, leanMul: leanMul, wind: wind,
      craneAmp: CFG.craneAmp * ampMul
    };
  }
  /** 지금 화면에서 실제로 도는 크레인 각속도(rad/s) — 🐢 슬로우 반영 */
  function craneSpeedNow() {
    return CFG.craneSpeed * diffAt(S.blocks.length).speedMul * (S.slowLeft > 0 ? CFG.slowFactor : 1);
  }

  /* 5층 단위 돌파 알림 */
  const MILESTONE = {
    5:  '🔥 5층 돌파! 크레인 속도 UP!',
    10: '⚡ 10층! 냥이 축소 & 강풍 주의!',
    15: '🌀 15층! 속도·기울기 한층 더!',
    20: '🔥 20층! 최고 난이도!'
  };
  function floorLabel(f) {
    return MILESTONE[f] || `👑 ${f}층! 최고 난이도 돌파!`;
  }
  /** prev → next 로 층이 늘 때 5의 배수를 지나면 알린다 */
  function checkFloorMilestone(prev, next) {
    for (let f = Math.ceil((prev + 1) / 5) * 5; f <= next; f += 5) {
      toast(floorLabel(f), 1900);
      addFloat(floorLabel(f), S.topX, screenToWorldY(H * 0.16), '#F0713C', 14, 1.3);
      addRing(sx(S.topX), sy(S.topY), '#FFC46B', 12, 110, 0.6);
      addParticles(sx(S.topX), sy(S.topY), 12, '#FFD98A', 190, 'star');
      sfx('fever');
      S.shake = Math.max(S.shake, 4);
      S.milestone = f;
    }
  }

  const KEY = { best: 'nyang.tower.best', bestFloor: 'nyang.tower.bestFloor' };
  const BANDS = [
    { y: 0,   label: '' },
    { y: 350, label: '☁️ 솜사탕 구름 위로!' },
    { y: 690, label: '🌇 노을 하늘 도착!' },
    { y: 950, label: '🌌 반짝이는 우주!' }
  ];

  /* ============================ 3. 상태 ============================ */
  const S = {
    time: 0,
    running: false, over: false, paused: false, collapsing: false,
    score: 0, best: 0, bestFloor: 0, combo: 0, maxCombo: 0,
    perfects: 0, drops: 0, misses: 0,
    hearts: 3,
    milestone: 0, wind: 0,
    blocks: [], savedBlocks: [],
    lean: 0, angle: 0, angVel: 0, warned: false,
    falling: null, debris: [], fx: [], floats: [],
    items: { magnet: 3, level: 2, slow: 2 },
    magnetArmed: false, slowLeft: 0,
    reviveUsed: false, finalFloor: 0, reason: '',
    cam: { x: 0, y: 0 }, camY0: 0, topX: 0, topY: 0, shake: 0,
    crane: { phase: Math.PI * 0.5, cat: 0, lastCat: -1, x: 0 },
    collapseT: 0, overShown: false, band: 0, hintGone: false
  };

  /* ============================ 4. DOM ============================ */
  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  const g2 = canvas.getContext('2d');
  const el = {
    score: $('scoreValue'), floor: $('floorValue'), best: $('bestValue'),
    tiltMarker: $('tiltMarker'), tiltDeg: $('tiltDeg'), tiltGauge: $('tiltGauge'),
    board: $('boardWrap'), hint: $('startHint'),
    combo: $('comboChip'), comboV: $('comboValue'),
    magnetBtn: $('magnetBtn'), levelBtn: $('levelBtn'), slowBtn: $('slowBtn'),
    magnetCount: $('magnetCount'), levelCount: $('levelCount'), slowCount: $('slowCount'),
    intro: $('introScreen'), over: $('gameOverScreen'),
    introBest: $('introBest'), introTop: $('introTopFloor'), introPreview: $('introPreview'),
    finalScore: $('finalScore'), finalStats: $('finalStats'), overSub: $('overSub'),
    continueBtn: $('continueBtn'), retryBtn: $('retryBtn'), homeBtn: $('homeBtn'), continueNote: $('continueNote'),
    adModal: $('adModal'), adCount: $('adCount'), adBar: $('adBarFill'), adClaim: $('adClaimBtn'),
    adClose: $('adCloseBtn'), adTitle: $('adTitle'), adEmoji: $('adEmoji'),
    helpModal: $('helpModal'), helpBtn: $('helpBtn'), helpClose: $('helpCloseBtn'),
    soundBtn: $('soundBtn'), soundIcon: $('soundIcon'),
    playBtn: $('playBtn'), toast: $('toast'), adBanner: $('adBanner'),
    hearts: $('hearts'), overTitle: $('overTitle'),
    diffChip: $('diffChip'), diffLevel: $('diffLevel'), diffSpeed: $('diffSpeed')
  };

  let W = 390, H = 620, DPR = 1;
  let layoutBlockW = 0;

  /* ============================ 5. 레이아웃 ============================ */
  function layout() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(240, r.width);
    H = Math.max(240, r.height);
    DPR = Math.min(global.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    CFG.blockW = clamp(W * 0.188, 50, 84);
    CFG.blockH = CFG.blockW * CFG.ratio;   // 비율은 항상 ratio 하나로 고정
    CFG.platformHalf = Math.min(W * 0.31, CFG.blockW * 2.55);
    CFG.bottomPad = clamp(H * 0.125, 46, 76);
    CFG.craneAmp = Math.min(W * 0.275, 112);

    /* 화면 크기가 바뀌면(회전 등) 이미 쌓인 탑도 같은 비율로 다시 맞춰
       예전 크기·새 크기 블록이 섞여 찌그러져 보이지 않게 한다 */
    const prevW = layoutBlockW;
    layoutBlockW = CFG.blockW;
    if (prevW > 0 && S.blocks.length && Math.abs(prevW - CFG.blockW) > 0.01) {
      rescaleTower(CFG.blockW / prevW);
    }
  }
  /** 쌓인 탑·낙하 냥이·카메라를 같은 배율로 다시 맞춘다 (모찌 비율 유지) */
  function rescaleTower(k) {
    const fit = (b) => { b.w *= k; b.h = b.w * CFG.ratio; b.ly *= k; b.lx *= k; };
    for (let i = 0; i < S.blocks.length; i++) fit(S.blocks[i]);
    S.topY *= k; S.topX *= k; S.cam.y *= k; S.cam.x *= k;
    if (S.falling) {
      const f = S.falling;
      f.w *= k; f.h = f.w * CFG.ratio; f.wx *= k; f.wy *= k;
    }
  }
  global.addEventListener('resize', () => { layout(); }, { passive: true });
  global.addEventListener('orientationchange', () => setTimeout(layout, 220), { passive: true });

  /* ============================ 6. 저장 ============================ */
  function loadBest() {
    try {
      S.best = parseInt(localStorage.getItem(KEY.best) || '0', 10) || 0;
      S.bestFloor = parseInt(localStorage.getItem(KEY.bestFloor) || '0', 10) || 0;
    } catch (e) { S.best = 0; S.bestFloor = 0; }
  }
  function saveBest() {
    try {
      localStorage.setItem(KEY.best, String(S.best));
      localStorage.setItem(KEY.bestFloor, String(S.bestFloor));
    } catch (e) {}
  }

  /* ============================ 7. 좌표 변환 ============================ */
  const groundY = () => H - CFG.bottomPad;
  const sx = (wx) => W / 2 + (wx - S.cam.x);
  const sy = (wy) => groundY() - (wy - S.cam.y);
  const screenToWorldY = (py) => S.cam.y + (groundY() - py);

  /** 카메라가 탑 꼭대기를 화면의 55% 지점에 두도록 */
  function cameraTargetY() {
    return Math.max(0, S.topY - (groundY() - H * 0.55));
  }
  /** v4.3.0: 탑이 높아져도 세상을 축소(줌아웃)하지 않는다.
      예전에는 topY 가 커질수록 0.68배까지 통째로 줄여서 고층 냥이가 납작하게 눌린 것처럼 보였다.
      이제는 카메라만 위로 따라가고, 블록 크기는 화면 기준으로 항상 같다. */
  function viewScale() {
    return 1;
  }
  const ANCHOR_Y = () => H * 0.55;
  /** 크레인 냥이는 화면상 항상 탑 꼭대기 위 142px */
  const CRANE_GAP = 142;
  function craneWorldY() {
    return S.topY + CRANE_GAP / viewScale();
  }
  function craneScreenY() {
    return sy(craneWorldY());
  }

  function localToWorld(lx, ly) {
    const c = Math.cos(S.angle), s = Math.sin(S.angle);
    return { x: lx * c + ly * s, y: -lx * s + ly * c };
  }
  function worldToLocal(wx, wy) {
    const c = Math.cos(S.angle), s = Math.sin(S.angle);
    return { x: wx * c - wy * s, y: wx * s + wy * c };
  }
  const topBlock = () => (S.blocks.length ? S.blocks[S.blocks.length - 1] : null);

  /** 특정 world x 에서 탑 꼭대기(또는 받침대) 표면의 world y */
  function surfaceY(wx) {
    const top = topBlock();
    if (!top) return 0;
    const c = Math.max(0.4, Math.cos(S.angle)), s = Math.sin(S.angle);
    return (top.ly + top.h / 2 - wx * s) / c;
  }

  /* ============================ 8. HUD ============================ */
  let hudCache = {};
  function fmt(n) { return n.toLocaleString('ko-KR'); }
  function updateHUD(force) {
    const floor = S.collapsing ? S.finalFloor : S.blocks.length;
    if (force || hudCache.score !== S.score) { el.score.textContent = fmt(S.score); hudCache.score = S.score; }
    if (force || hudCache.floor !== floor) { el.floor.innerHTML = floor + '<span class="unit">층</span>'; hudCache.floor = floor; }
    if (force || hudCache.best !== S.bestFloor) { el.best.innerHTML = S.bestFloor + '<span class="unit">층</span>'; hudCache.best = S.bestFloor; }
    const ratio = clamp(S.angle / CFG.maxTilt, -1.15, 1.15);
    const pos = clamp(50 + ratio * 50, 2, 98);
    el.tiltMarker.style.left = pos + '%';
    const deg = Math.round(Math.abs(S.angle) * 180 / Math.PI);
    el.tiltDeg.textContent = deg + '°';
    const a = Math.abs(S.angle) / CFG.maxTilt;
    const cls = a > 0.72 ? 'danger' : a > 0.42 ? 'warn' : '';
    el.tiltMarker.className = 'tilt-marker' + (cls ? ' ' + cls : '');
    el.tiltDeg.className = 'tilt-deg' + (cls ? ' ' + cls : '');

    /* 🔥 난이도 표시 (LV · SPD) */
    if (el.diffChip) {
      const d = diffAt(floor);
      const slowed = S.slowLeft > 0;
      const spd = d.speedMul * (slowed ? CFG.slowFactor : 1);
      const lvTxt = 'LV ' + d.level;
      const spdTxt = (slowed ? '🐢 ' : '') + 'SPD x' + spd.toFixed(2);
      if (hudCache.diffLv !== lvTxt) { el.diffLevel.textContent = lvTxt; hudCache.diffLv = lvTxt; }
      if (hudCache.diffSpd !== spdTxt) { el.diffSpeed.textContent = spdTxt; hudCache.diffSpd = spdTxt; }
      const badgeCls = slowed ? 'slow' : d.speedMul >= 1.7 ? 'hot' : d.speedMul > 1 ? 'up' : '';
      if (hudCache.diffBadge !== badgeCls) {
        el.diffChip.className = 'diff-chip' + (badgeCls ? ' ' + badgeCls : '');
        hudCache.diffBadge = badgeCls;
      }
      const label = '난이도 ' + lvTxt + ', 크레인 속도 x' + spd.toFixed(2) + (slowed ? ' (슬로우)' : '');
      if (hudCache.diffLabel !== label) { el.diffChip.setAttribute('aria-label', label); hudCache.diffLabel = label; }
    }
  }

  /* --- ❤️ 하트(목숨) 표시 --- */
  function renderHearts() {
    const box = el.hearts;
    if (!box) return;
    const spans = box.children;
    const n = clamp(S.hearts | 0, 0, spans.length);
    for (let i = 0; i < spans.length; i++) {
      const sp = spans[i];
      const lost = i >= n;
      const wasLost = sp.classList.contains('lost');
      sp.classList.toggle('lost', lost);
      if (lost && !wasLost) {
        sp.classList.remove('pop');
        void sp.offsetWidth;      // 애니메이션 재시작
        sp.classList.add('pop');
      } else if (!lost) {
        sp.classList.remove('pop');
      }
    }
    box.classList.toggle('empty', n <= 0);
    box.setAttribute('aria-label', '남은 하트 ' + n + '개');
  }

  function shakeHearts() {
    const box = el.hearts;
    if (!box) return;
    box.classList.remove('hit');
    void box.offsetWidth;
    box.classList.add('hit');
    setTimeout(() => box.classList.remove('hit'), 520);
  }

  /** 빗나감 1회 = 하트 1개 차감, 0개면 그 자리에서 게임 오버 */
  function loseHeart() {
    if (S.over || S.collapsing) return;
    S.hearts = Math.max(0, S.hearts - 1);
    renderHearts();
    shakeHearts();
    sfx('hurt');
    S.shake = Math.max(S.shake, 5);
    if (S.hearts > 0) {
      if (S.hearts === 1) {
        addFloat('❤️ 마지막 하트!', S.topX, screenToWorldY(H * 0.30), '#FF6E8E', 16, 1.15);
        toast('❤️ 마지막 하트! 한 번 더 빗나가면 끝이에요', 1900);
      }
    } else {
      heartsGameOver();
    }
  }

  /* --- 하트 소진 게임 오버 (탑은 그대로 둔 채 끝) --- */
  function heartsGameOver() {
    if (S.over) return;
    S.over = true; S.running = false; S.collapsing = true; S.collapseT = 0;
    S.finalFloor = S.blocks.length;
    S.reason = 'hearts';
    S.savedBlocks = S.blocks.slice();
    S.camY0 = S.cam.y;
    S.shake = 13;
    S.falling = null;
    S.combo = 0;
    sfx('heartbreak'); sfx('gameover');
    addFloat('❤️ 하트 끝!', S.topX, screenToWorldY(H * 0.26), '#FF5E86', 20, 1.3);
    addRing(sx(S.topX), sy(S.topY), '#FF9AB8', 14, 120, 0.7);
    addParticles(sx(S.topX), sy(S.topY), 16, '#FF8FB2', 210, 'star');
    registerBest();
    updateCombo(); updateHUD(true); updateItems(); renderHearts();
  }

  let toastTimer = 0;  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms || 1500);
  }

  function updateItems() {
    el.magnetCount.textContent = S.items.magnet;
    el.levelCount.textContent = S.items.level;
    el.slowCount.textContent = S.items.slow;
    el.magnetBtn.classList.toggle('depleted', S.items.magnet <= 0);
    el.levelBtn.classList.toggle('depleted', S.items.level <= 0);
    el.slowBtn.classList.toggle('depleted', S.items.slow <= 0 && S.slowLeft <= 0);
    el.magnetBtn.classList.toggle('active', S.magnetArmed);
    el.slowBtn.classList.toggle('active', S.slowLeft > 0);
  }

  function updateCombo() {
    if (S.combo >= 2) {
      el.combo.hidden = false;
      el.comboV.textContent = 'x' + Math.min(9, S.combo);
    } else {
      el.combo.hidden = true;
    }
  }

  /* ============================ 9. 이펙트 ============================ */
  function addFloat(text, wx, wy, color, size, life) {
    if (S.floats.length > 7) S.floats.shift();
    S.floats.push({ text, x: wx, y: wy, color: color || '#FFFFFF', size: size || 20, life: 0, max: life || 1.0, vy: 62, rot: rnd(-0.06, 0.06) });
  }
  function addParticles(x, y, n, color, power, kind) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), sp = rnd(power * 0.35, power);
      S.fx.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - power * 0.25,
        life: 0, max: rnd(0.45, 0.95), r: rnd(2, 4.6),
        color: color, kind: kind || 'dot', rot: rnd(0, TAU), spin: rnd(-6, 6)
      });
    }
  }
  function addRing(x, y, color, r0, r1, life) {
    S.fx.push({ x, y, ring: true, r0: r0 || 6, r1: r1 || 54, color: color || '#FFE279', life: 0, max: life || 0.55 });
  }
  function updateFx(dt) {
    for (let i = S.fx.length - 1; i >= 0; i--) {
      const p = S.fx[i];
      p.life += dt;
      if (p.life >= p.max) { S.fx.splice(i, 1); continue; }
      if (!p.ring) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += 620 * dt; p.vx *= 0.99; p.rot += p.spin * dt;
      }
    }
    for (let i = S.floats.length - 1; i >= 0; i--) {
      const f = S.floats[i];
      f.life += dt;
      if (f.life >= f.max) { S.floats.splice(i, 1); continue; }
      f.y += f.vy * dt;
      f.vy *= 0.92;
    }
  }

  /* ============================ 10. 게임 생명주기 ============================ */
  function newCat() {
    let i = (Math.random() * CATS.length) | 0;
    if (i === S.crane.lastCat) i = (i + 1 + ((Math.random() * (CATS.length - 1)) | 0)) % CATS.length;
    S.crane.lastCat = i;
    return i;
  }

  function resetGame() {
    S.running = true; S.over = false; S.collapsing = false; S.paused = false; S.overShown = false;
    S.score = 0; S.combo = 0; S.maxCombo = 0; S.perfects = 0; S.drops = 0; S.misses = 0;
    S.blocks = []; S.savedBlocks = [];
    S.lean = 0; S.angle = 0; S.angVel = 0; S.warned = false;
    S.falling = null; S.debris = []; S.fx = []; S.floats = [];
    S.items = { magnet: 3, level: 2, slow: 2 };
    S.magnetArmed = false; S.slowLeft = 0; S.reviveUsed = false;
    S.milestone = 0; S.wind = 0;
    S.hearts = CFG.maxHearts;
    S.finalFloor = 0; S.reason = '';
    S.cam.x = 0; S.cam.y = 0; S.shake = 0; S.topX = 0; S.topY = 0;
    S.crane.phase = Math.PI * 0.5;
    S.crane.cat = newCat();
    S.collapseT = 0; S.band = 0; S.hintGone = false;
    el.hint.style.display = '';
    el.hint.style.opacity = '1';
    updateHUD(true); updateItems(); updateCombo(); renderHearts();
  }

  function startGame() {
    resetGame();
    el.intro.classList.remove('show');
    el.over.classList.remove('show');
    fadeHint(true);
    sfx('tap');
  }

  function fadeHint(show) {
    el.hint.style.transition = 'opacity .35s';
    el.hint.style.opacity = show ? '1' : '0';
    setTimeout(() => { if (!show) el.hint.style.display = 'none'; }, 380);
  }

  function goHome() {
    S.running = false; S.over = false; S.collapsing = false; S.paused = false;
    S.blocks = []; S.savedBlocks = []; S.falling = null; S.debris = [];
    S.angle = 0; S.angVel = 0; S.lean = 0; S.cam.x = 0; S.cam.y = 0;
    el.over.classList.remove('show');
    el.intro.classList.add('show');
    updateIntroStats();
    updateHUD(true);
    S.hearts = CFG.maxHearts; renderHearts();
    el.hint.style.opacity = '1';
  }

  function updateIntroStats() {
    el.introBest.textContent = fmt(S.best);
    el.introTop.textContent = S.bestFloor + '층';
  }

  function registerBest() {
    if (S.score > S.best) { S.best = S.score; }
    if (S.finalFloor > S.bestFloor) { S.bestFloor = S.finalFloor; }
    saveBest();
    updateIntroStats();
  }

  /* ============================ 11. 낙하 & 착지 ============================ */
  function craneWorldX() {
    return S.topX + Math.sin(S.crane.phase) * diffAt(S.blocks.length).craneAmp;
  }

  function dropCat(overrideX, forcePerfect) {
    if (!S.running || S.over || S.collapsing || S.paused || S.falling) return false;
    let wx = overrideX != null ? overrideX : craneWorldX();
    let fp = !!forcePerfect;
    if (S.magnetArmed) {
      const top = topBlock();
      wx = top ? localToWorld(top.lx, top.ly).x : 0;
      fp = true;
      S.magnetArmed = false;
      updateItems();
      addRing(sx(wx), sy(craneWorldY()), '#8CC8FF', 8, 58, 0.5);
    }
    const sz = diffAt(S.blocks.length).sizeMul;   // 고층일수록 냥이가 작다
    const bw = CFG.blockW * sz;
    const b = { w: bw, h: bw * CFG.ratio, type: S.crane.cat };   // 항상 모찌 비율 그대로
    S.falling = {
      wx, wy: craneWorldY(), vy: 40, w: b.w, h: b.h, type: b.type,
      rot: rnd(-0.06, 0.06), spin: rnd(-0.4, 0.4), forcePerfect: fp
    };
    S.crane.cat = newCat();
    S.drops++;
    if (S.slowLeft > 0) S.slowLeft--;
    if (!S.hintGone) { S.hintGone = true; fadeHint(false); }
    sfx('drop');
    updateItems();
    return true;
  }

  function landOnSurface(f) {
    const top = topBlock();
    const surf = surfaceY(f.wx);
    let bx = f.wx, by = f.h / 2, dxWorld = f.wx;
    if (top) {
      const loc = worldToLocal(f.wx, surf + f.h / 2);
      bx = loc.x;
      // 아래 냥이 윗면에 정확히 맞닿게 — 반씩 더한다(예전엔 top.h 를 통째로 더해
      // 고층에서 블록이 작아질수록 미세하게 떠서 줄이 흐트러졌다)
      by = top.ly + top.h / 2 + f.h / 2;
      const tw = localToWorld(top.lx, top.ly);
      dxWorld = f.wx - tw.x;
    }
    const perfect = f.forcePerfect || Math.abs(dxWorld) <= CFG.perfectPx;
    const block = {
      lx: perfect ? (top ? top.lx : 0) : bx,
      ly: by, w: f.w, h: f.h, type: f.type,
      pop: 1, blink: rnd(0.4, 3.2), seed: rnd(0, 100)
    };
    const prevFloor = S.blocks.length;
    S.blocks.push(block);
    S.falling = null;
    const dNow = diffAt(S.blocks.length);

    const bp = localToWorld(block.lx, block.ly);
    const px = sx(bp.x), py = sy(bp.y + block.h / 2);

    if (perfect) {
      S.combo++; S.perfects++;
      S.maxCombo = Math.max(S.maxCombo, S.combo);
      S.lean *= CFG.perfectRelax;
      S.angVel *= 0.5;
      const mult = 1 + Math.min(5, S.combo - 1) * 0.5;
      const gain = Math.round((40 + S.blocks.length * 8) * mult);
      S.score += gain;
      addFloat('PERFECT!', bp.x, bp.y + block.h * 0.62 + 10, '#FFB43C', 21, 0.95);
      addFloat('+' + fmt(gain), bp.x, bp.y + block.h * 0.2, '#3E9E77', 15, 0.9);
      addRing(px, py, '#FFE279', 8, 62, 0.55);
      addParticles(px, py, 14, pick(['#FFE279', '#FFF3C4', '#FFC0DA']), 220, 'star');
      S.shake = Math.max(S.shake, 4);
      sfx('clear', 2, S.combo);
      if (S.combo >= 3) sfx('fever');
    } else {
      S.combo = 0;
      const leanAdd = (top ? dxWorld * CFG.leanPerPx : (f.wx / CFG.platformHalf) * 0.045) * dNow.leanMul;
      S.lean += clamp(leanAdd, -0.075, 0.075);
      S.angVel += clamp(dxWorld, -50, 50) * 0.0028 * (1 + (dNow.leanMul - 1) * 0.5);
      S.score += 10 + S.blocks.length * 2;
      addFloat('+' + fmt(10 + S.blocks.length * 2), bp.x, bp.y + block.h * 0.62 + 8, '#FFFFFF', 13, 0.7);
      addParticles(px, py, 6, CATS[block.type].patch, 120, 'dot');
      S.shake = Math.max(S.shake, 2);
      sfx('place');
    }
    if (S.blocks.length > S.bestFloor) S.bestFloor = S.blocks.length;
    checkFloorMilestone(prevFloor, S.blocks.length);
    updateItems(); updateCombo(); updateHUD();
    if (S.score > S.best) { S.best = S.score; }
    if (!S.collapsing && Math.abs(S.angle) > CFG.maxTilt) collapse('tilt');
  }

  function missFall(f, kick) {
    // 빗나간 냥이는 옆으로 굴러 떨어진다
    S.combo = 0;
    S.misses++;
    const top = topBlock();
    const bx = f.wx, by = f.wy;
    S.debris.push({
      x: bx, y: by, vx: (kick || sgn(f.wx - (top ? localToWorld(top.lx, top.ly).x : 0))) * rnd(100, 210),
      vy: -rnd(20, 90), rot: rnd(-0.2, 0.2), spin: rnd(-4, 4), type: f.type, w: f.w, h: f.h, life: 0
    });
    S.angVel += (kick || 0) * 0.5;
    addFloat('빗나감!', f.wx, f.wy - 24, '#FF8B8B', 17, 0.85);
    sfx('wrong');
    S.falling = null;
    S.shake = Math.max(S.shake, 3);
    loseHeart();
    updateCombo(); updateHUD(); updateItems();
  }

  function updateFalling(dt) {
    const f = S.falling;
    f.vy = Math.min(CFG.fallMax, f.vy + CFG.fallAccel * dt);
    f.wy -= f.vy * dt;
    f.rot += f.spin * dt;

    const surf = surfaceY(f.wx);
    if (f.wy - f.h / 2 <= surf) {
      const top = topBlock();
      if (!top) {
        if (Math.abs(f.wx) > CFG.platformHalf * 0.94) { missFall(f, sgn(f.wx)); return; }
        landOnSurface(f); return;
      }
      const loc = worldToLocal(f.wx, surf + f.h / 2);
      if (Math.abs(loc.x - top.lx) > CFG.slideRatio * top.w) { missFall(f, sgn(loc.x - top.lx) * 0.22); return; }
      landOnSurface(f); return;
    }
    if (f.wy < S.cam.y - 420) { S.falling = null; S.combo = 0; updateCombo(); }
  }

  /* ============================ 12. 붕괴 & 부활 ============================ */
  function collapse(reason) {
    if (S.over || S.collapsing) return;
    S.over = true; S.running = false; S.collapsing = true; S.collapseT = 0;
    S.finalFloor = S.blocks.length;
    S.reason = reason || 'tilt';
    S.savedBlocks = S.blocks.slice();
    S.camY0 = S.cam.y;
    S.shake = 16;
    sfx('gameover'); sfx('bomb');

    const dir = sgn(S.angle || 1);
    S.blocks.forEach((b, i) => {
      const w = localToWorld(b.lx, b.ly);
      const hgt = i / Math.max(1, S.blocks.length);
      S.debris.push({
        x: w.x, y: w.y,
        vx: dir * rnd(90, 280) * (0.35 + hgt) + rnd(-130, 130),
        vy: rnd(50, 230) * (0.3 + hgt),
        rot: S.angle + rnd(-0.16, 0.16), spin: rnd(-7, 7) * (0.4 + hgt),
        type: b.type, w: b.w, h: b.h, life: 0
      });
      if (i % 2 === 0) addParticles(sx(w.x), sy(w.y), 2, '#FFFFFF', 130, 'dot');
    });
    S.blocks = [];
    S.falling = null;
    registerBest();
    updateCombo(); updateHUD(true); updateItems();
  }

  function revive() {
    S.reviveUsed = true;
    S.hearts = CFG.maxHearts;   // 광고 부활 시 하트를 가득 채워 0개 상태가 남지 않게
    const keep = S.savedBlocks.slice(0, Math.max(0, S.savedBlocks.length - 2));
    S.blocks = keep;
    S.over = false; S.collapsing = false; S.paused = false; S.running = true; S.overShown = false;
    S.angle = 0; S.angVel = 0; S.lean = 0; S.warned = false;
    S.debris = []; S.fx = []; S.floats = [];
    S.combo = 0; S.magnetArmed = false; S.slowLeft = 0; S.reason = '';
    S.crane.cat = newCat();
    // 카메라를 즉시 새 높이로
    const top = topBlock();
    if (top) {
      const w = localToWorld(top.lx, top.ly);
      S.topX = w.x; S.topY = w.y + top.h / 2;
      S.cam.x = w.x;
      S.cam.y = cameraTargetY();
    } else { S.topX = 0; S.cam.x = 0; S.cam.y = 0; }
    el.over.classList.remove('show');
    addRing(W / 2, H * 0.5, '#FFE279', 20, Math.max(W, H) * 0.7, 0.7);
    sfx('reward');
    toast('🐾 살아났어요! 하트 3개 회복 · 위 2층 정리', 1900);
    updateHUD(true); updateItems(); updateCombo(); renderHearts();
  }

  function showOver() {
    if (S.overShown) return;
    S.overShown = true;
    S.collapsing = false;
    el.finalScore.textContent = fmt(S.score);
    el.finalStats.textContent = '최고 층 ' + S.bestFloor + '층 · 최고 점수 ' + fmt(S.best);
    el.overTitle.textContent = S.reason === 'hearts' ? '냥… 하트를 다 잃었어!' : '냥… 탑이 와르르!';
    el.overSub.textContent = S.reason === 'hearts'
      ? '하트 0개 · 냥이가 탑에 올라가지 못했어요'
      : S.reason === 'tilt'
        ? '기울기가 한계를 넘어 탑이 무너졌어요'
        : '탑이 받침대에서 크게 벗어났어요';
    el.continueBtn.disabled = S.reviveUsed;
    el.continueNote.textContent = S.reviveUsed
      ? '부활은 한 판에 한 번이에요. 다시 쌓아 볼까요?'
      : S.reason === 'hearts'
        ? '부활하면 ❤️ 하트 3개를 채우고 그 자리에서 이어서 해요 (한 판 1회)'
        : '부활하면 ❤️ 하트 3개 회복 · 위 2층을 정리하고 수평으로 다시 시작해요 (한 판 1회)';
    el.over.classList.add('show');
    updateIntroStats();
  }

  /* ============================ 13. 업데이트 ============================ */
  function updateTilt(dt) {
    if (!S.blocks.length) S.lean = 0;
    // 🌀 고층 돌풍: 아주 미세하게 탑을 흔든다 (기울기 누적과 별개, 실력으로 버틸 수 있는 폭)
    const dW = diffAt(S.blocks.length);
    S.wind = dW.wind > 0
      ? Math.sin(S.time * 2.05 + Math.sin(S.time * 0.63) * 1.7) * CFG.windAmp * dW.wind
      : 0;
    const target = clamp(S.lean + S.wind, -0.46, 0.46);
    const w = CFG.wobble;
    const acc = (target - S.angle) * w * w - S.angVel * 2 * CFG.wobbleDamp * w;
    S.angVel += acc * dt;
    S.angle += S.angVel * dt;
    S.lean *= Math.exp(-CFG.leanDecay * dt);

    const a = Math.abs(S.angle);
    if (a > CFG.maxTilt * 0.74 && !S.warned) { S.warned = true; sfx('warn'); }
    if (a < CFG.maxTilt * 0.55) S.warned = false;
    if (a > CFG.maxTilt) { collapse('tilt'); }
  }

  function updateCamera(dt) {
    const top = topBlock();
    if (top) {
      const w = localToWorld(top.lx, top.ly);
      S.topX = w.x;
      S.topY = w.y + top.h / 2;
    } else if (!S.collapsing) { S.topX = 0; S.topY = 0; }
    const tx = S.topX;
    const k = 1 - Math.exp(-CFG.cameraLag * dt);
    S.cam.x = lerp(S.cam.x, tx, k);
    S.cam.y = lerp(S.cam.y, cameraTargetY(), k);
    if (S.shake > 0.2) S.shake *= Math.exp(-7 * dt); else S.shake = 0;

    for (let i = BANDS.length - 1; i >= 0; i--) {
      if (S.cam.y >= BANDS[i].y && S.band < i) {
        S.band = i;
        if (BANDS[i].label) {
          addFloat(BANDS[i].label, S.cam.x, screenToWorldY(H * 0.12), '#2E7D5B', 14, 1.25);
        }
        break;
      }
    }
  }

  function updateDebris(dt) {
    for (let i = S.debris.length - 1; i >= 0; i--) {
      const d = S.debris[i];
      d.vy -= 1150 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.spin * dt;
      d.life += dt;
      if (d.y < S.cam.y - 900 || d.life > 5) S.debris.splice(i, 1);
    }
  }

  function update(dt) {
    S.time += dt;
    updateFx(dt);
    if (S.debris.length) updateDebris(dt);
    if (S.paused) return;

    if (S.collapsing) {
      S.collapseT += dt;
      S.shake = Math.max(0, 15 * Math.exp(-2.3 * S.collapseT));
      if (S.reason === 'hearts') {
        // 하트 소진: 탑은 그대로 두고 잠깐 흔들린 뒤 결과 화면
        if (S.collapseT > 0.95) showOver();
        return;
      }
      S.cam.y = lerp(S.cam.y, S.camY0 - 240, 1 - Math.exp(-2.6 * dt));
      if (S.collapseT > 1.15) showOver();
      return;
    }
    if (!S.running) { updateCamera(dt); return; }

    S.crane.phase += dt * craneSpeedNow();
    updateTilt(dt);
    if (S.collapsing) return;
    if (S.falling) updateFalling(dt);
    if (S.collapsing) return;
    for (let i = 0; i < S.blocks.length; i++) {
      const b = S.blocks[i];
      if (b.pop > 0) b.pop = Math.max(0, b.pop - dt * 3.4);
    }
    updateCamera(dt);
    updateHUD();
    if (S.slowLeft <= 0 && el.slowBtn.classList.contains('active')) updateItems();
  }

  /* ============================ 14. 그리기 도우미 ============================ */
  function roundRect(g, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  function drawCloud(g, x, y, s, alpha) {
    g.save();
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.fillStyle = '#FFFFFF';
    g.beginPath();
    g.arc(x - s * 22, y + s * 4, s * 17, 0, TAU);
    g.arc(x, y - s * 6, s * 24, 0, TAU);
    g.arc(x + s * 21, y + s * 3, s * 15, 0, TAU);
    g.arc(x + s * 6, y + s * 10, s * 19, 0, TAU);
    g.fill();
    g.restore();
  }

  /* --- 모찌 냥이 --- */
  function drawMochi(g, cx, cy, w, h, typeIdx, expr, squash, seed) {
    const d = CATS[typeIdx % CATS.length];
    const sq = squash || 0;
    const ww = w * (1 + sq * 0.11);
    const hh = h * (1 - sq * 0.14);
    const r = Math.min(ww, hh) * 0.46;

    g.save();
    g.translate(cx, cy);

    // 그림자
    g.fillStyle = 'rgba(80,110,90,.13)';
    g.beginPath();
    g.ellipse(0, hh * 0.5 + 3, ww * 0.40, hh * 0.10, 0, 0, TAU);
    g.fill();

    // 귀 (뒤)
    g.save();
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2, ww * 0.09);
    g.strokeStyle = d.ear;
    g.fillStyle = d.ear;
    [-1, 1].forEach((s) => {
      g.beginPath();
      g.moveTo(s * ww * 0.38, -hh * 0.26);
      g.lineTo(s * ww * 0.46, -hh * 0.70);
      g.lineTo(s * ww * 0.10, -hh * 0.42);
      g.closePath();
      g.fill(); g.stroke();
    });
    g.fillStyle = d.inner;
    g.lineWidth = 0;
    [-1, 1].forEach((s) => {
      g.beginPath();
      g.moveTo(s * ww * 0.345, -hh * 0.32);
      g.lineTo(s * ww * 0.395, -hh * 0.575);
      g.lineTo(s * ww * 0.185, -hh * 0.415);
      g.closePath();
      g.fill();
    });
    g.restore();

    // 몸통
    const grad = g.createLinearGradient(0, -hh * 0.5, 0, hh * 0.5);
    grad.addColorStop(0, d.body);
    grad.addColorStop(0.72, d.body);
    grad.addColorStop(1, d.shade);
    g.fillStyle = grad;
    roundRect(g, -ww / 2, -hh / 2, ww, hh, r);
    g.fill();
    g.lineWidth = Math.max(1, ww * 0.016);
    g.strokeStyle = 'rgba(120,90,60,.13)';
    g.stroke();

    // 무늬
    g.save();
    roundRect(g, -ww / 2, -hh / 2, ww, hh, r);
    g.clip();
    if (d.stripes) {
      g.fillStyle = d.patch;
      g.globalAlpha = 0.55;
      g.beginPath();
      g.ellipse(-ww * 0.22, -hh * 0.34, ww * 0.13, hh * 0.10, -0.5, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(ww * 0.05, -hh * 0.42, ww * 0.11, hh * 0.08, 0.3, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
    if (d.id === 'calico') {
      g.fillStyle = d.patch;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.ellipse(ww * 0.30, -hh * 0.26, ww * 0.20, hh * 0.16, 0.4, 0, TAU);
      g.fill();
      g.globalAlpha = 0.5;
      g.fillStyle = '#8A7A6A';
      g.beginPath();
      g.ellipse(-ww * 0.30, -hh * 0.30, ww * 0.15, hh * 0.13, -0.5, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
    // 배
    g.fillStyle = 'rgba(255,255,255,.42)';
    g.beginPath();
    g.ellipse(0, hh * 0.30, ww * 0.26, hh * 0.15, 0, 0, TAU);
    g.fill();
    // 하이라이트
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath();
    g.ellipse(-ww * 0.24, -hh * 0.28, ww * 0.14, hh * 0.09, -0.6, 0, TAU);
    g.fill();
    g.restore();

    // 얼굴
    drawFace(g, ww, hh, d, expr, seed || 0);

    g.restore();
  }

  function drawFace(g, w, h, d, expr, seed) {
    const ex = w * 0.195, ey = h * 0.035;
    const er = Math.max(1.9, w * 0.062);
    const lw = Math.max(1.3, w * 0.030);
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = d.face;
    g.fillStyle = d.face;
    g.lineWidth = lw;

    const blinkPhase = (S.time + seed) % 4.2;
    const blinking = blinkPhase > 4.0;

    if (expr === 'happy') {
      [-1, 1].forEach((s) => {
        g.beginPath();
        g.moveTo(s * ex - er * 0.95, ey + er * 0.42);
        g.quadraticCurveTo(s * ex, ey - er * 0.75, s * ex + er * 0.95, ey + er * 0.42);
        g.stroke();
      });
    } else if (expr === 'normal') {
      [-1, 1].forEach((s) => {
        if (blinking) {
          g.beginPath();
          g.moveTo(s * ex - er * 0.8, ey);
          g.lineTo(s * ex + er * 0.8, ey);
          g.stroke();
        } else {
          g.beginPath(); g.ellipse(s * ex, ey, er * 0.80, er, 0, 0, TAU); g.fill();
          g.fillStyle = '#fff';
          g.beginPath(); g.arc(s * ex - er * 0.24, ey - er * 0.34, er * 0.28, 0, TAU); g.fill();
          g.fillStyle = d.face;
        }
      });
    } else if (expr === 'worried') {
      [-1, 1].forEach((s) => {
        g.beginPath(); g.ellipse(s * ex, ey + er * 0.15, er * 0.78, er * 0.95, 0, 0, TAU); g.fill();
        g.beginPath();
        g.moveTo(s * ex - er * 0.9, ey - er * 1.15);
        g.lineTo(s * ex + er * 0.7, ey - er * 1.55);
        g.stroke();
      });
      // 식은땀
      sweat(g, w * 0.34, -h * 0.10, w * 0.055, '#9ED8F5');
    } else { // panic
      [-1, 1].forEach((s) => {
        g.beginPath();
        g.moveTo(s * ex - er * 0.85, ey - er * 0.8);
        g.lineTo(s * ex + er * 0.85, ey + er * 0.8);
        g.moveTo(s * ex + er * 0.85, ey - er * 0.8);
        g.lineTo(s * ex - er * 0.85, ey + er * 0.8);
        g.stroke();
      });
      sweat(g, -w * 0.35, -h * 0.12, w * 0.06, '#9ED8F5');
      sweat(g, w * 0.38, -h * 0.20, w * 0.05, '#9ED8F5');
    }

    // 입
    g.strokeStyle = d.face;
    if (expr === 'panic') {
      g.fillStyle = '#C4655F';
      g.beginPath();
      g.ellipse(0, h * 0.19, w * 0.062, h * 0.058, 0, 0, TAU);
      g.fill();
    } else if (expr === 'worried') {
      g.beginPath();
      g.ellipse(0, h * 0.185, w * 0.042, h * 0.034, 0, 0, TAU);
      g.stroke();
    } else {
      // ω
      g.beginPath();
      g.moveTo(-w * 0.068, h * 0.14);
      g.quadraticCurveTo(-w * 0.034, h * 0.235, 0, h * 0.16);
      g.quadraticCurveTo(w * 0.034, h * 0.235, w * 0.068, h * 0.14);
      g.stroke();
    }

    // 볼터치
    g.fillStyle = 'rgba(255,150,170,.42)';
    g.beginPath(); g.ellipse(-w * 0.30, h * 0.15, w * 0.085, h * 0.050, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(w * 0.30, h * 0.15, w * 0.085, h * 0.050, 0, 0, TAU); g.fill();
    g.restore();
  }

  function sweat(g, x, y, r, color) {
    g.save();
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, y - r * 1.5);
    g.quadraticCurveTo(x + r, y + r * 0.4, x, y + r);
    g.quadraticCurveTo(x - r, y + r * 0.4, x, y - r * 1.5);
    g.fill();
    g.restore();
  }

  /* ============================ 15. 배경 ============================ */
  const SKY = [
    { h: 0,    top: '#A6E4FF', mid: '#D8F1FF', bot: '#F0FCE8', sun: '#FFF8C9', hillA: '#8BDCB0', hillB: '#B9ECCB', stars: 0, sunY: 0.16 },
    { h: 380,  top: '#BFE3FF', mid: '#EDE3FF', bot: '#FFEAF4', sun: '#FFF3D0', hillA: '#FFC9DD', hillB: '#E0D6FF', stars: 0, sunY: 0.14 },
    { h: 720,  top: '#7C8CD8', mid: '#FFB183', bot: '#FFE5B8', sun: '#FFF2B0', hillA: '#EE8F5E', hillB: '#B56C9C', stars: 0.3, sunY: 0.22 },
    { h: 1000, top: '#12122F', mid: '#2C2A66', bot: '#4A3D86', sun: '#FFFBE4', hillA: '#211E42', hillB: '#332F66', stars: 1, sunY: 0.18 }
  ];
  const skyCache = SKY.map((s) => ({
    s, top: hexRgb(s.top), mid: hexRgb(s.mid), bot: hexRgb(s.bot), sun: hexRgb(s.sun),
    hillA: hexRgb(s.hillA), hillB: hexRgb(s.hillB)
  }));

  function paletteAt(x) {
    let i = 0;
    while (i < skyCache.length - 2 && x > skyCache[i + 1].s.h) i++;
    const a = skyCache[i], b = skyCache[i + 1];
    const t = clamp((x - a.s.h) / (b.s.h - a.s.h), 0, 1);
    return {
      top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), bot: mix(a.bot, b.bot, t),
      sun: mix(a.sun, b.sun, t), hillA: mix(a.hillA, b.hillA, t), hillB: mix(a.hillB, b.hillB, t),
      stars: lerp(a.s.stars, b.s.stars, t), sunY: lerp(a.s.sunY, b.s.sunY, t)
    };
  }

  function drawBackground(g) {
    const pal = paletteAt(S.cam.y);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(0.55, pal.mid);
    grad.addColorStop(1, pal.bot);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // 해 / 달
    const sx0 = W * 0.79, sy0 = H * pal.sunY;
    g.save();
    const glow = g.createRadialGradient(sx0, sy0, 4, sx0, sy0, W * 0.34);
    glow.addColorStop(0, pal.sun.replace('rgb(', 'rgba(').replace(')', ',.62)'));
    glow.addColorStop(1, pal.sun.replace('rgb(', 'rgba(').replace(')', ',0)'));
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    g.fillStyle = pal.sun;
    g.globalAlpha = 0.9;
    g.beginPath(); g.arc(sx0, sy0, W * 0.075, 0, TAU); g.fill();
    g.restore();

    // 별
    if (pal.stars > 0.02) {
      g.save();
      for (let i = 0; i < 52; i++) {
        const px = (i * 137.51 + 40) % W;
        const py = ((i * 71.3 + 30 - S.cam.y * 0.16) % (H + 40) + H + 40) % (H + 40) - 20;
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(S.time * 1.6 + i));
        g.globalAlpha = pal.stars * tw * 0.95;
        g.fillStyle = i % 5 === 0 ? '#FFE9A8' : '#FFFFFF';
        const r = i % 7 === 0 ? 2.1 : 1.3;
        g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
      }
      g.restore();
    }

    // 구름 (원근 패럴랙스)
    const cloudAlpha = clamp(1 - (S.cam.y - 900) / 620, 0.12, 1);
    for (let i = 0; i < 5; i++) {
      const seed = i * 911.7;
      const depth = 0.35 + (i % 3) * 0.22;
      const px = ((seed * 0.37 + S.time * (6 + i * 3)) % (W + 220)) - 110;
      const py = ((seed * 0.63 - S.cam.y * depth) % (H + 320) + H + 320) % (H + 320) - 140;
      drawCloud(g, px, py, 0.72 + (i % 3) * 0.28, 0.62 * cloudAlpha);
    }

    // 언덕 (지면 근처) — 초록 풀밭은 고도가 올라가면 서서히 사라진다
    const gy = sy(0);
    const hillFade = clamp(1 - S.cam.y / 900, 0, 1);
    if (gy < H + 260 && hillFade > 0.02) {
      g.save();
      g.globalAlpha = 0.35 + 0.65 * hillFade;
      g.fillStyle = '#B7EBCB';
      g.beginPath();
      g.moveTo(-40, gy + 80);
      for (let x = -40; x <= W + 40; x += 18) {
        g.lineTo(x, gy - 54 - Math.sin((x + S.cam.x * 0.35) / 96) * 20 - Math.cos((x + S.cam.x * 0.35) / 41) * 8);
      }
      g.lineTo(W + 40, gy + 200); g.lineTo(-40, gy + 200);
      g.closePath(); g.fill();

      g.fillStyle = '#7FD4A4';
      g.beginPath();
      g.moveTo(-40, gy + 96);
      for (let x = -40; x <= W + 40; x += 18) {
        g.lineTo(x, gy - 16 - Math.sin((x + S.cam.x * 0.5 + 70) / 74) * 16 - Math.cos((x + S.cam.x * 0.5) / 33) * 7);
      }
      g.lineTo(W + 40, gy + 220); g.lineTo(-40, gy + 220);
      g.closePath(); g.fill();
      g.restore();
    }

    // 위로 갈수록 은은한 빛무리
    const vig = g.createLinearGradient(0, 0, 0, H);
    vig.addColorStop(0, 'rgba(255,255,255,.16)');
    vig.addColorStop(0.5, 'rgba(255,255,255,0)');
    vig.addColorStop(1, 'rgba(40,60,50,.10)');
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
  }

  /* ============================ 16. 받침대 ============================ */
  function drawPlatform(g) {
    const px = sx(0), py = sy(0);
    if (py < -120 || py > H + 180) return;
    const halfW = CFG.platformHalf;
    g.save();
    // 그림자
    g.fillStyle = 'rgba(60,100,80,.16)';
    g.beginPath();
    g.ellipse(px, py + 34, halfW * 1.02, 12, 0, 0, TAU);
    g.fill();

    // 다리
    g.fillStyle = '#3FA97E';
    roundRect(g, px - halfW * 0.62, py + 10, 16, 26, 7); g.fill();
    roundRect(g, px + halfW * 0.62 - 16, py + 10, 16, 26, 7); g.fill();

    // 상판
    const grad = g.createLinearGradient(0, py - 14, 0, py + 16);
    grad.addColorStop(0, '#8CE6BE');
    grad.addColorStop(0.5, '#5FD3A2');
    grad.addColorStop(1, '#3AAE7E');
    g.fillStyle = grad;
    roundRect(g, px - halfW, py - 10, halfW * 2, 24, 11);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(px - halfW + 9, py - 6);
    g.lineTo(px + halfW - 9, py - 6);
    g.stroke();

    // 발바닥 무늬
    g.fillStyle = 'rgba(255,255,255,.42)';
    g.beginPath(); g.ellipse(px, py + 4, 8, 6, 0, 0, TAU); g.fill();
    g.beginPath(); g.arc(px - 8, py - 4, 3, 0, TAU); g.fill();
    g.beginPath(); g.arc(px - 2, py - 7, 3, 0, TAU); g.fill();
    g.beginPath(); g.arc(px + 5, py - 7, 3, 0, TAU); g.fill();
    g.beginPath(); g.arc(px + 10, py - 3, 3, 0, TAU); g.fill();

    // 풀
    g.strokeStyle = '#6FD6A4';
    g.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const gx = px - halfW + 8 + i * (halfW * 2 - 16) / 4;
      g.beginPath();
      g.moveTo(gx, py - 10);
      g.quadraticCurveTo(gx + 3, py - 17, gx - 1, py - 22);
      g.stroke();
    }
    g.restore();
  }

  /* ============================ 17. 탑 ============================ */
  function exprFor(i, n) {
    const stress = (Math.abs(S.angle) / CFG.maxTilt) * (0.62 + 0.55 * (n > 1 ? i / (n - 1) : 0));
    if (S.collapsing) return 'panic';
    if (stress > 0.86) return 'panic';
    if (stress > 0.58) return 'worried';
    if (stress > 0.30) return 'normal';
    return 'happy';
  }

  function drawTower(g) {
    if (!S.blocks.length) return;
    g.save();
    g.translate(sx(0), sy(0));
    g.rotate(S.angle);
    for (let i = 0; i < S.blocks.length; i++) {
      const b = S.blocks[i];
      const sq = b.pop * 0.22;                      // 착지 눌림은 살짝만
      const expr = exprFor(i, S.blocks.length);
      if (b.h !== b.w * CFG.ratio) b.h = b.w * CFG.ratio;   // 어떤 경우에도 모찌 비율 고정
      drawMochi(g, b.lx, -b.ly, b.w, b.h, b.type, expr, sq, b.seed);
    }
    g.restore();
  }

  function drawTopMarker(g) {
    const top = topBlock();
    if (!top || S.falling) return;
    const w = localToWorld(top.lx, top.ly + top.h / 2);
    const px = sx(w.x), py = sy(w.y);
    g.save();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 2;
    g.setLineDash([4, 5]);
    g.beginPath();
    g.ellipse(px, py - 2, top.w * 0.20, top.w * 0.075, 0, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgba(47,192,138,.85)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(px - 5, py - 2); g.lineTo(px + 5, py - 2);
    g.moveTo(px, py - 7); g.lineTo(px, py + 3);
    g.stroke();
    g.restore();
  }

  /* ============================ 18. 조준 가이드 / 낙하 / 크레인 ============================ */
  function drawAim(g) {
    if (!S.running || S.falling || S.paused) return;
    const sz = diffAt(S.blocks.length).sizeMul;
    const cw = CFG.blockW * sz, chh = CFG.blockH * sz;
    const wx = craneWorldX();
    const px = sx(wx);
    if (px < -60 || px > W + 60) return;
    const surfY = sy(surfaceY(wx));
    const catY = craneScreenY() + chh * 0.55;

    const top = topBlock();
    const topX = top ? localToWorld(top.lx, top.ly).x : 0;
    const dx = wx - topX;
    const miss = top ? Math.abs(dx) > CFG.slideRatio * top.w : Math.abs(wx) > CFG.platformHalf * 0.94;
    const perfect = !miss && Math.abs(dx) <= CFG.perfectPx;
    const col = miss ? 'rgba(255,116,116,.92)' : perfect ? 'rgba(90,226,170,.95)' : 'rgba(255,255,255,.72)';

    g.save();
    g.strokeStyle = col;
    g.lineWidth = 2;
    g.setLineDash([5, 7]);
    g.beginPath();
    g.moveTo(px, catY);
    g.lineTo(px, surfY);
    g.stroke();
    g.setLineDash([]);

    // 착지 지점
    g.beginPath();
    g.ellipse(px, surfY, cw * 0.44, cw * 0.15, 0, 0, TAU);
    g.stroke();
    g.fillStyle = miss ? 'rgba(255,120,120,.18)' : perfect ? 'rgba(120,240,190,.24)' : 'rgba(255,255,255,.20)';
    g.fill();

    // 고스트
    g.globalAlpha = perfect ? 0.34 : 0.20;
    g.lineWidth = 2;
    roundRect(g, px - cw / 2, surfY - chh, cw, chh, cw * 0.4);
    g.stroke();

    if (miss) {
      g.globalAlpha = 0.95;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(px - 6, surfY - 8); g.lineTo(px + 6, surfY + 4);
      g.moveTo(px + 6, surfY - 8); g.lineTo(px - 6, surfY + 4);
      g.stroke();
    } else if (perfect) {
      g.globalAlpha = 0.9;
      g.fillStyle = 'rgba(90,226,170,.95)';
      g.beginPath(); g.arc(px, surfY, 3, 0, TAU); g.fill();
    }
    g.restore();
  }

  function drawFalling(g) {
    const f = S.falling;
    if (!f) return;
    const px = sx(f.wx), py = sy(f.wy);
    g.save();
    g.translate(px, py);
    g.rotate(f.rot);
    drawMochi(g, 0, 0, f.w, f.h, f.type, 'happy', -0.06 * Math.min(1, f.vy / 1200), 0);
    g.restore();
  }

  function drawCrane(g) {
    if (!S.running || S.over) return;
    const dw = diffAt(S.blocks.length);
    const cw = CFG.blockW * dw.sizeMul, chh = CFG.blockH * dw.sizeMul;
    const wx = craneWorldX();
    const px = sx(wx);
    const cy = craneScreenY();
    const cloudY = cy - 58;

    g.save();
    // 줄
    g.strokeStyle = 'rgba(120,110,95,.32)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(px, cloudY + 12);
    g.lineTo(px, cy - chh * 0.5);
    g.stroke();

    // 크레인 구름
    drawCloud(g, px, cloudY, 1.15, 0.96);
    g.fillStyle = 'rgba(120,160,145,.35)';
    g.font = '900 9px -apple-system, sans-serif';
    g.textAlign = 'center';
    g.fillText('TAP', px, cloudY - 2);

    // 매달린 냥이
    const bob = Math.sin(S.time * 3.1) * 1.5;
    if (S.magnetArmed) {
      g.save();
      g.globalAlpha = 0.55 + 0.35 * Math.sin(S.time * 8);
      const rg = g.createRadialGradient(px, cy + bob - chh * 0.5, 4, px, cy + bob - chh * 0.5, cw * 0.9);
      rg.addColorStop(0, 'rgba(140,200,255,.75)');
      rg.addColorStop(1, 'rgba(140,200,255,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(px, cy + bob - chh * 0.5, cw * 0.9, 0, TAU);
      g.fill();
      g.restore();
    }
    drawMochi(g, px, cy + bob, cw, chh, S.crane.cat, 'happy', -0.04, 1.7);

    if (S.slowLeft > 0) {
      g.fillStyle = 'rgba(60,110,90,.72)';
      g.font = '900 10px -apple-system, sans-serif';
      g.textAlign = 'center';
      g.fillText('🐢 ' + S.slowLeft, px, cy + chh * 0.78);
    }
    g.restore();
  }

  /* ============================ 19. 이펙트 그리기 ============================ */
  function drawFx(g) {
    for (const p of S.fx) {
      const t = p.life / p.max;
      if (p.ring) {
        const r = lerp(p.r0, p.r1, ease(t));
        g.save();
        g.globalAlpha = (1 - t) * 0.9;
        g.strokeStyle = p.color;
        g.lineWidth = 3 * (1 - t) + 1;
        g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.stroke();
        g.restore();
        continue;
      }
      g.save();
      g.globalAlpha = clamp(1 - t, 0, 1);
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = p.color;
      if (p.kind === 'star') {
        star(g, 0, 0, p.r * 1.7, p.r * 0.72, 5);
        g.fill();
      } else {
        g.beginPath(); g.arc(0, 0, p.r * (1 - t * 0.45), 0, TAU); g.fill();
      }
      g.restore();
    }
  }

  function star(g, x, y, R, r, n) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rad = i % 2 === 0 ? R : r;
      const a = (i * Math.PI) / n - Math.PI / 2;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
  }

  function drawFloats(g) {
    for (const f of S.floats) {
      const t = f.life / f.max;
      const a = t < 0.15 ? t / 0.15 : t > 0.72 ? (1 - t) / 0.28 : 1;
      g.save();
      g.globalAlpha = clamp(a, 0, 1);
      g.translate(sx(f.x), sy(f.y));
      g.rotate(f.rot);
      const sc = t < 0.16 ? 0.7 + (t / 0.16) * 0.42 : t < 0.28 ? 1.12 - ((t - 0.16) / 0.12) * 0.12 : 1;
      g.scale(sc, sc);
      g.font = '900 ' + f.size + 'px -apple-system, "Apple SD Gothic Neo", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = Math.max(3, f.size * 0.22);
      g.strokeStyle = 'rgba(255,255,255,.92)';
      g.strokeText(f.text, 0, 0);
      g.fillStyle = f.color;
      g.fillText(f.text, 0, 0);
      g.restore();
    }
  }

  function drawDebris(g) {
    for (const d of S.debris) {
      const px = sx(d.x), py = sy(d.y);
      if (px < -120 || px > W + 120) continue;
      g.save();
      g.translate(px, py);
      g.rotate(d.rot);
      drawMochi(g, 0, 0, d.w, d.w * CFG.ratio, d.type, 'panic', 0, 2.2);
      g.restore();
    }
  }

  /* ============================ 20. 렌더 ============================ */
  function render() {
    g2.setTransform(DPR, 0, 0, DPR, 0, 0);
    g2.clearRect(0, 0, W, H);
    g2.save();
    if (S.shake > 0.3) {
      g2.translate(rnd(-S.shake, S.shake) * 0.6, rnd(-S.shake, S.shake) * 0.6);
    }
    drawBackground(g2);

    const vs = viewScale();
    const ay = ANCHOR_Y();
    g2.save();
    if (vs < 0.999) {
      g2.translate(W / 2, ay);
      g2.scale(vs, vs);
      g2.translate(-W / 2, -ay);
    }
    drawPlatform(g2);
    drawTower(g2);
    drawDebris(g2);
    drawTopMarker(g2);
    drawAim(g2);
    drawFalling(g2);
    drawCrane(g2);
    drawFx(g2);
    drawFloats(g2);
    g2.restore();
    g2.restore();
  }

  /* ============================ 21. 인터랙션 ============================ */
  function onBoardTap(ev) {
    if (ev && ev.cancelable) ev.preventDefault();
    const s = SND();
    if (s && s.unlock) s.unlock();
    if (!S.running || S.over || S.collapsing) return;
    if (S.paused) return;
    dropCat(null, S.magnetArmed);
  }

  el.board.addEventListener('pointerdown', onBoardTap, { passive: false });
  el.board.addEventListener('touchstart', (e) => { e.preventDefault(); }, { passive: false });

  global.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      const active = document.activeElement;
      if (active && /^(BUTTON|INPUT|TEXTAREA)$/.test(active.tagName)) return;
      e.preventDefault();
      if (el.intro.classList.contains('show')) startGame();
      else onBoardTap(null);
    }
  });

  /* ============================ 22. 아이템 ============================ */
  function useItem(kind) {
    if (!S.running || S.over || S.collapsing) { toast('게임 중에만 쓸 수 있어요'); return; }
    if (S.paused) return;
    if (S.items[kind] <= 0) { requestCharge(kind); return; }
    applyItem(kind);
  }

  function applyItem(kind) {
    if (S.items[kind] <= 0) return;
    if (kind === 'level' && Math.abs(S.angle) < 0.02 && Math.abs(S.angVel) < 0.05) {
      toast('지금은 이미 반듯해요!');
      sfx('tap');
      return;
    }
    S.items[kind]--;
    if (kind === 'magnet') {
      S.magnetArmed = true;
      toast('🧲 다음 냥이 딱맞춤!');
      addRing(W / 2, craneScreenY(), '#8CC8FF', 10, 70, 0.5);
    } else if (kind === 'level') {
      S.lean = 0;
      S.angVel = -S.angle * 2.4;
      toast('⚖️ 수평 복원!');
      for (let i = 0; i < S.blocks.length; i += 2) {
        const b = S.blocks[i];
        const w = localToWorld(b.lx, b.ly);
        addParticles(sx(w.x), sy(w.y), 3, '#FFF0A8', 150, 'star');
      }
      addRing(sx(0), sy(0), '#FFF0A8', 20, 120, 0.6);
    } else if (kind === 'slow') {
      S.slowLeft = CFG.slowDrops;
      toast('🐢 ' + CFG.slowDrops + '마리 동안 느리게!');
    }
    sfx('item');
    updateItems(); updateHUD();
  }

  function requestCharge(kind) {
    openAd({
      title: kind === 'magnet' ? '자석 충전' : kind === 'level' ? '수평 충전' : '슬로우 충전',
      emoji: kind === 'magnet' ? '🧲' : kind === 'level' ? '⚖️' : '🐢',
      onGrant: () => {
        S.items[kind] = kind === 'magnet' ? 3 : 2;
        updateItems();
        toast('충전 완료! 바로 써볼게요');
        applyItem(kind);
        sfx('reward');
      }
    });
  }

  el.magnetBtn.addEventListener('click', () => useItem('magnet'));
  el.levelBtn.addEventListener('click', () => useItem('level'));
  el.slowBtn.addEventListener('click', () => useItem('slow'));

  /* ============================ 23. 광고 ============================ */
  let adState = null, adTimer = null;

  function openAd(opts) {
    if (adState) return;
    adState = opts || {};
    S.paused = true;
    el.adTitle.textContent = adState.title || '광고 보고 아이템 받기';
    el.adEmoji.textContent = adState.emoji || '🎬';
    el.adClaim.disabled = true;
    el.adClaim.textContent = '광고 완료 · 보상 받기';
    el.adModal.classList.add('show');
    el.adModal.setAttribute('aria-hidden', 'false');

    let left = 3;
    try {
      if (global.NyangAds && global.NyangAds.rewardSeconds) left = Math.max(2, global.NyangAds.rewardSeconds());
    } catch (e) {}
    const total = left;
    el.adCount.textContent = left;
    el.adBar.style.width = '0%';
    try { if (global.NyangAds && global.NyangAds.showRewarded) global.NyangAds.showRewarded({ onStart: () => {} }); } catch (e) {}

    clearInterval(adTimer);
    adTimer = setInterval(() => {
      left--;
      el.adCount.textContent = Math.max(0, left);
      el.adBar.style.width = Math.round(((total - Math.max(0, left)) / total) * 100) + '%';
      sfx('tick', 620 + (total - left) * 80);
      if (left <= 0) {
        clearInterval(adTimer); adTimer = null;
        el.adClaim.disabled = false;
        el.adCount.textContent = '✓';
        el.adBar.style.width = '100%';
      }
    }, 1000);
  }

  function closeAd(granted) {
    if (!adState) return;
    const st = adState;
    adState = null;
    clearInterval(adTimer); adTimer = null;
    el.adModal.classList.remove('show');
    el.adModal.setAttribute('aria-hidden', 'true');
    S.paused = false;
    if (granted && st.onGrant) st.onGrant();
  }

  el.adClaim.addEventListener('click', () => { sfx('reward'); closeAd(true); });
  el.adClose.addEventListener('click', () => closeAd(false));

  /* ============================ 24. 화면 전환 ============================ */
  el.playBtn.addEventListener('click', startGame);
  el.retryBtn.addEventListener('click', () => { el.over.classList.remove('show'); startGame(); });
  el.homeBtn.addEventListener('click', goHome);
  el.continueBtn.addEventListener('click', () => {
    if (S.reviveUsed) return;
    openAd({ title: '탑 살리기', emoji: '🐾', onGrant: revive });
  });

  el.helpBtn.addEventListener('click', () => { el.helpModal.classList.add('show'); });
  el.helpClose.addEventListener('click', () => { el.helpModal.classList.remove('show'); });
  el.helpModal.addEventListener('click', (e) => { if (e.target === el.helpModal) el.helpModal.classList.remove('show'); });

  function syncSound() {
    const s = SND();
    const muted = s && s.isMuted ? s.isMuted() : false;
    el.soundIcon.textContent = muted ? '🔇' : '🔊';
    el.soundBtn.classList.toggle('off', muted);
    el.soundBtn.setAttribute('aria-pressed', String(!muted));
  }
  el.soundBtn.addEventListener('click', () => {
    const s = SND();
    if (s && s.toggle) s.toggle();
    syncSound();
  });

  /* ============================ 25. 인트로 미리보기 ============================ */
  function drawPreview() {
    const c = el.introPreview;
    if (!c) return;
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const cw = 300, ch = 168;
    c.width = cw * dpr; c.height = ch * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);

    const bw = 50, bh = 41;
    g.save();
    g.translate(cw / 2, ch - 20);
    g.rotate(0.06);
    const types = [0, 3, 2];
    for (let i = 0; i < types.length; i++) {
      drawMochi(g, (i % 2 === 0 ? -1 : 1) * (i * 2.4), -(i * bh) - bh / 2 - 10, bw, bh, types[i], i === types.length - 1 ? 'worried' : 'happy', 0, 0.6 + i);
    }
    g.restore();
    // 받침대
    g.fillStyle = '#5FD3A2';
    roundRect(g, cw / 2 - 70, ch - 16, 140, 11, 6);
    g.fill();
  }

  /* ============================ 26. 루프 ============================ */
  let last = 0;
  function frame(ts) {
    if (!last) last = ts;
    let dt = (ts - last) / 1000;
    last = ts;
    dt = clamp(dt, 0, 0.05);
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /* ============================ 27. 시작 ============================ */
  function boot() {
    loadBest();
    layout();
    updateIntroStats();
    drawPreview();
    syncSound();
    updateHUD(true);
    updateItems();
    renderHearts();
    if (global.NyangAds && global.NyangAds.mountBanner) {
      try { global.NyangAds.mountBanner(el.adBanner); } catch (e) {}
    }
    el.intro.classList.add('show');
    requestAnimationFrame(frame);
  }

  // 화면 크기 변화(회전/리사이즈) 시 미리보기 다시
  global.addEventListener('resize', () => { layout(); }, { passive: true });

  /* ============================ 28. 공개 API (검증용) ============================ */
  global.NyangTower = {
    state: S,
    cfg: CFG,
    cats: CATS,
    debug: {
      start: () => { startGame(); },
      dropAt: (wx, perfect) => dropCat(wx, perfect),
      craneX: () => craneWorldX(),
      top: () => {
        const t = topBlock();
        if (!t) return null;
        const w = localToWorld(t.lx, t.ly);
        return { x: w.x, y: w.y, lx: t.lx, ly: t.ly };
      },
      setLean: (v) => { S.lean = v; },
      setAngle: (v) => { S.angle = v; },
      addBlocks: (n) => {
        for (let i = 0; i < n; i++) {
          S.blocks.push({ lx: 0, ly: (S.blocks.length + 0.5) * CFG.blockH, w: CFG.blockW, h: CFG.blockH, type: i % CATS.length, pop: 0, blink: 1, seed: i });
        }
        const t = topBlock();
        if (t) { const w = localToWorld(t.lx, t.ly); S.topY = w.y + t.h / 2; S.cam.y = cameraTargetY(); S.cam.x = w.x; }
        updateHUD(true);
      },
      forceCollapse: () => collapse('tilt'),
      diff: () => diffAt(S.blocks.length),
      diffAt: (n) => diffAt(n),
      speedNow: () => craneSpeedNow(),
      craneAmpNow: () => diffAt(S.blocks.length).craneAmp,
      wind: () => S.wind,
      milestone: () => S.milestone,
      reset: () => { resetGame(); },
      items: () => S.items,
      angle: () => S.angle,
      hearts: () => S.hearts,
      maxHearts: () => CFG.maxHearts,
      heartBox: () => el.hearts,
      setHearts: (n) => { S.hearts = clamp(n | 0, 0, CFG.maxHearts); renderHearts(); }
    }
  };

  boot();
})(window);
