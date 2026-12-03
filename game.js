/* =========================================================
   🐱 냥냥 블록 팝! (Nyang Block Pop) — game.js
   8×8 모찌 블록 퍼즐 · 드래그&드롭 + 탭탭 배치 · 콤보/피버 · 아이템 · 광고 훅
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- 상수 ---------------- */
  const SIZE = 8;
  const PAD = 7;      // .board padding (styles.css)
  const GAP = 3;      // .board gap (styles.css)

  const ANIMALS = [
    { id: 'cat',    name: '치즈냥',     color: '#FFC24E', light: '#FFDE8A', dark: '#F0931F' },
    { id: 'dog',    name: '흰댕댕이',   color: '#FFFFFF', light: '#FFFFFF', dark: '#D9CFC0' },
    { id: 'rabbit', name: '분홍토끼',   color: '#FF9CC2', light: '#FFC9DD', dark: '#EE6F9F' },
    { id: 'chick',  name: '레몬병아리', color: '#FFD84D', light: '#FFF3A8', dark: '#EFB51B' },
    { id: 'frog',   name: '민트개구리', color: '#7FE3A8', light: '#C8F5D6', dark: '#3FB877' },
    { id: 'bear',   name: '라벤더곰',   color: '#B69CF5', light: '#E6DAFF', dark: '#8B67E2' }
  ];

  const S = (id, cells, w, tier) => ({ id, cells, w, tier: tier || 1, rows: Math.max.apply(null, cells.map(c => c[0])) + 1, cols: Math.max.apply(null, cells.map(c => c[1])) + 1 });

  /* tier 1 = 작고 맞추기 쉬운 조각 (항상 잘 나옴)
     tier 2 = 4칸 ㄱ·T·S자 (중간)
     tier 3 = 5~6칸 큰 조각 (점수가 오르면 가끔)
     tier 4 = 3×3 대형 (아주 가끔) */
  const SHAPES = [
    S('dot',    [[0,0]], 10, 1),
    S('h2',     [[0,0],[0,1]], 18, 1),
    S('v2',     [[0,0],[1,0]], 18, 1),
    S('h3',     [[0,0],[0,1],[0,2]], 14, 1),
    S('v3',     [[0,0],[1,0],[2,0]], 14, 1),
    S('sq2',    [[0,0],[0,1],[1,0],[1,1]], 16, 1),
    S('L3',     [[0,0],[1,0],[1,1]], 11, 1),
    S('J3',     [[0,1],[1,0],[1,1]], 11, 1),
    S('T4',     [[0,0],[0,1],[0,2],[1,1]], 8, 2),
    S('S3',     [[0,1],[1,0],[1,1]], 8, 2),
    S('Z3',     [[0,0],[0,1],[1,1]], 8, 2),
    S('h4',     [[0,0],[0,1],[0,2],[0,3]], 6, 3),
    S('v4',     [[0,0],[1,0],[2,0],[3,0]], 6, 3),
    S('L4',     [[0,0],[1,0],[2,0],[2,1]], 6, 3),
    S('J4',     [[0,1],[1,1],[2,1],[2,0]], 6, 3),
    S('r2x3',   [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]], 4, 3),
    S('r3x2',   [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]], 4, 3),
    S('sq3',    [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]], 2, 4)
  ];

  const STORE = { best: 'nyang.best.v1', coins: 'nyang.coins.v1', items: 'nyang.items.v1', played: 'nyang.played.v1' };
  const ITEM_PRICE_HINT = { bomb: '💣', refresh: '🔄' };

  /* ---------------- 상태 ---------------- */
  const state = {
    board: new Array(SIZE * SIZE).fill(null),
    tray: [null, null, null],
    score: 0,
    best: 0,
    coins: 0,
    combo: 0,
    bestCombo: 0,
    lines: 0,
    items: { bomb: 3, refresh: 3 },
    running: false,
    over: false,
    busy: false,
    selected: -1,
    bombArmed: false,
    continueUsed: false,
    runCoins: 0,
    hasPlayed: false
  };

  let cellSize = 40;
  const cells = [];
  let drag = null;
  let adCtx = null;
  let previewPops = { rows: [], cols: [] };   // 지금 놓으면 터질 줄
  let lastPopSayTs = 0;

  /* ---------------- DOM ---------------- */
  const $ = id => document.getElementById(id);
  const boardEl = $('board');
  const boardWrap = $('boardWrap');
  const fxLayer = $('fxLayer');
  const trayEl = $('tray');
  const scoreEl = $('scoreValue');
  const bestEl = $('bestValue');
  const comboEl = $('comboValue');
  const comboFill = $('comboFill');
  const comboCard = $('comboCard');
  const coinEl = $('coinValue');
  const bombBtn = $('bombBtn');
  const refreshBtn = $('refreshBtn');
  const bombCount = $('bombCount');
  const refreshCount = $('refreshCount');
  const soundBtn = $('soundBtn');
  const soundIcon = $('soundIcon');
  const introScreen = $('introScreen');
  const gameOverScreen = $('gameOverScreen');
  const adModal = $('adModal');
  const helpModal = $('helpModal');
  const toastEl = $('toast');
  const feverBanner = $('feverBanner');
  const talkBar = $('talkBar');
  const talkText = $('talkText');

  /* ---------------- 저장소 ---------------- */
  function loadPrefs() {
    try {
      state.best = parseInt(localStorage.getItem(STORE.best) || '0', 10) || 0;
      state.coins = parseInt(localStorage.getItem(STORE.coins) || '0', 10) || 0;
      state.hasPlayed = localStorage.getItem(STORE.played) === '1';
      const it = JSON.parse(localStorage.getItem(STORE.items) || 'null');
      if (it && typeof it.bomb === 'number') state.items = { bomb: it.bomb, refresh: it.refresh };
    } catch (e) {}
  }
  function saveBest() { try { localStorage.setItem(STORE.best, String(state.best)); } catch (e) {} }
  function saveCoins() { try { localStorage.setItem(STORE.coins, String(state.coins)); } catch (e) {} }
  function saveItems() { try { localStorage.setItem(STORE.items, JSON.stringify(state.items)); } catch (e) {} }
  function savePlayed() { try { localStorage.setItem(STORE.played, '1'); } catch (e) {} }

  /* ---------------- 모찌 SVG 스프라이트 ---------------- */
  function buildSprite() {
    const eye = (cx, cy, rx, ry, rot) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#3E271C"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>` +
      `<circle cx="${cx + rx * 0.34}" cy="${cy - ry * 0.36}" r="${rx * 0.38}" fill="#fff" opacity=".95"/>` +
      `<circle cx="${cx - rx * 0.36}" cy="${cy + ry * 0.38}" r="${rx * 0.19}" fill="#fff" opacity=".8"/>`;

    const blush = (cx, cy) => `<ellipse cx="${cx}" cy="${cy}" rx="7.6" ry="4.6" fill="#FF8E9A" opacity=".45"/>`;
    const feet = (fill) =>
      `<ellipse cx="34" cy="91" rx="9.5" ry="5.4" fill="${fill}" opacity=".8"/>` +
      `<ellipse cx="66" cy="91" rx="9.5" ry="5.4" fill="${fill}" opacity=".8"/>`;
    const gloss = `<ellipse cx="33" cy="31" rx="15" ry="7.5" fill="#fff" opacity=".5" transform="rotate(-16 33 31)"/>` +
                  `<circle cx="23" cy="45" r="3" fill="#fff" opacity=".45"/>`;
    const shadow = `<ellipse cx="50" cy="92" rx="31" ry="9" fill="#000" opacity=".08"/>`;

    const sym = [];

    // 🐱 치즈냥 (줄무늬)
    sym.push(`
    <symbol id="m-cat" viewBox="0 0 100 100">
      <path d="M21 30 L21 6 Q21 2.5 24.5 4.6 L45 18.8 Z" fill="url(#g-cat)" stroke="url(#g-cat)" stroke-width="4" stroke-linejoin="round"/>
      <path d="M79 30 L79 6 Q79 2.5 75.5 4.6 L55 18.8 Z" fill="url(#g-cat)" stroke="url(#g-cat)" stroke-width="4" stroke-linejoin="round"/>
      <path d="M25 26 L25 10.5 L39.6 20.4 Z" fill="#FFB7B0" opacity=".95"/>
      <path d="M75 26 L75 10.5 L60.4 20.4 Z" fill="#FFB7B0" opacity=".95"/>
      <rect x="9" y="16" width="82" height="82" rx="27" fill="url(#g-cat)"/>
      <path d="M41.5 22 q2.4 8.4 -1.4 14" stroke="#EE9020" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".7"/>
      <path d="M50 21 q0 9 -1 13.6" stroke="#EE9020" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".7"/>
      <path d="M58.5 22 q-2.4 8.4 1.4 14" stroke="#EE9020" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".7"/>
      ${gloss}
      ${feet('#FFF2CE')}
      ${eye(37.5, 55.5, 7.4, 9)}${eye(62.5, 55.5, 7.4, 9)}
      ${blush(24, 66)}${blush(76, 66)}
      <path d="M46.4 60.2 h7.2 l-3.6 3.5 z" fill="#E4696F"/>
      <path d="M50 64.4 q-1.2 5.4 -7.4 4.2" stroke="#B0523F" stroke-width="2.1" fill="none" stroke-linecap="round"/>
      <path d="M50 64.4 q1.2 5.4 7.4 4.2" stroke="#B0523F" stroke-width="2.1" fill="none" stroke-linecap="round"/>
      <path d="M23 58 l-8 -3.2 M23 64 l-8 2.2" stroke="#F0A24A" stroke-width="1.9" stroke-linecap="round" opacity=".85"/>
      <path d="M77 58 l8 -3.2 M77 64 l8 2.2" stroke="#F0A24A" stroke-width="1.9" stroke-linecap="round" opacity=".85"/>
      ${shadow}
    </symbol>`);

    // 🐶 흰댕댕이
    sym.push(`
    <symbol id="m-dog" viewBox="0 0 100 100">
      <ellipse cx="13" cy="46" rx="12.5" ry="19" fill="#B07C52" stroke="#8E5F3C" stroke-width="1.2" stroke-opacity=".35" transform="rotate(14 13 46)"/>
      <ellipse cx="87" cy="46" rx="12.5" ry="19" fill="#B07C52" stroke="#8E5F3C" stroke-width="1.2" stroke-opacity=".35" transform="rotate(-14 87 46)"/>
      <rect x="9" y="16" width="82" height="82" rx="27" fill="url(#g-dog)" stroke="#DCC9A6" stroke-width="1.6" stroke-opacity=".55"/>
      <ellipse cx="30" cy="52" rx="15" ry="13" fill="#C08A5C" opacity=".9" transform="rotate(-8 30 52)"/>
      ${gloss}
      ${feet('#F3EDE2')}
      ${eye(34.5, 51, 7, 8.6)}${eye(63, 55, 7, 8.6)}
      ${blush(22, 66)}${blush(78, 66)}
      <ellipse cx="50" cy="63.5" rx="5.4" ry="3.9" fill="#3C2A22"/>
      <path d="M50 67 q-5 1.4 -6 6" stroke="#8C6A52" stroke-width="1.9" fill="none" stroke-linecap="round"/>
      <path d="M50 67 q5 1.4 6 6" stroke="#8C6A52" stroke-width="1.9" fill="none" stroke-linecap="round"/>
      <path d="M50 70 q4.4 0 4.4 4.2 q0 4.2 -4.4 4.2 q-4.4 0 -4.4 -4.2 q0 -4.2 4.4 -4.2" fill="#FF8FA8"/>
      ${shadow}
    </symbol>`);

    // 🐰 분홍토끼
    sym.push(`
    <symbol id="m-rabbit" viewBox="0 0 100 100">
      <ellipse cx="35" cy="21" rx="7.4" ry="19" fill="url(#g-rabbit)" transform="rotate(-9 35 21)"/>
      <ellipse cx="65" cy="21" rx="7.4" ry="19" fill="url(#g-rabbit)" transform="rotate(9 65 21)"/>
      <ellipse cx="35" cy="21" rx="3.3" ry="12.6" fill="#FFC0DA" transform="rotate(-9 35 21)"/>
      <ellipse cx="65" cy="21" rx="3.3" ry="12.6" fill="#FFC0DA" transform="rotate(9 65 21)"/>
      <rect x="10" y="26" width="80" height="72" rx="26" fill="url(#g-rabbit)"/>
      ${gloss}
      ${feet('#FFE1EE')}
      ${eye(37.5, 57, 7.2, 8.8)}${eye(62.5, 57, 7.2, 8.8)}
      ${blush(24.5, 67)}${blush(75.5, 67)}
      <path d="M47 63.5 h6 l-3 3 z" fill="#E4698F"/>
      <path d="M50 66.5 q-1 4.6 -6.4 3.8" stroke="#C2567E" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M50 66.5 q1 4.6 6.4 3.8" stroke="#C2567E" stroke-width="2" fill="none" stroke-linecap="round"/>
      ${shadow}
    </symbol>`);

    // 🐤 레몬병아리
    sym.push(`
    <symbol id="m-chick" viewBox="0 0 100 100">
      <path d="M50 13 q3 -8 9 -5.5 q-2.4 4.4 -5 7.2" fill="#FFCE3A"/>
      <path d="M47 12 q-1 -6.4 -5.5 -6" stroke="#FFCE3A" stroke-width="4" fill="none" stroke-linecap="round"/>
      <rect x="9" y="16" width="82" height="82" rx="29" fill="url(#g-chick)"/>
      <ellipse cx="14" cy="68" rx="7" ry="11" fill="#FFE066" opacity=".95"/>
      <ellipse cx="86" cy="68" rx="7" ry="11" fill="#FFE066" opacity=".95"/>
      ${gloss}
      ${feet('#FFF6C4')}
      ${eye(36, 52, 7.2, 8.8)}${eye(64, 52, 7.2, 8.8)}
      ${blush(23, 64)}${blush(77, 64)}
      <path d="M50 60 l7.4 3.4 l-7.4 3.4 l-7.4 -3.4 z" fill="#F5A623"/>
      <path d="M50 63.4 l7.4 0" stroke="#E08E10" stroke-width="1.4" opacity=".6"/>
      ${shadow}
    </symbol>`);

    // 🐸 민트개구리
    sym.push(`
    <symbol id="m-frog" viewBox="0 0 100 100">
      <circle cx="31" cy="27" r="15" fill="url(#g-frog)"/>
      <circle cx="69" cy="27" r="15" fill="url(#g-frog)"/>
      <rect x="8" y="28" width="84" height="70" rx="28" fill="url(#g-frog)"/>
      <circle cx="31" cy="26" r="9.4" fill="#FFFFFF"/>
      <circle cx="69" cy="26" r="9.4" fill="#FFFFFF"/>
      <circle cx="32.4" cy="27.6" r="5.1" fill="#2C3B33"/>
      <circle cx="70.4" cy="27.6" r="5.1" fill="#2C3B33"/>
      <circle cx="34.2" cy="25.4" r="1.7" fill="#fff"/>
      <circle cx="72.2" cy="25.4" r="1.7" fill="#fff"/>
      ${gloss}
      ${feet('#DFFBEA')}
      ${blush(21, 63)}${blush(79, 63)}
      <path d="M36 63 q14 12 28 0" stroke="#2F9C68" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="30" cy="53" r="2.2" fill="#2F9C68" opacity=".55"/>
      <circle cx="70" cy="53" r="2.2" fill="#2F9C68" opacity=".55"/>
      ${shadow}
    </symbol>`);

    // 🐻 라벤더곰
    sym.push(`
    <symbol id="m-bear" viewBox="0 0 100 100">
      <circle cx="24" cy="21" r="13" fill="url(#g-bear)"/>
      <circle cx="76" cy="21" r="13" fill="url(#g-bear)"/>
      <circle cx="24" cy="21" r="7" fill="#FFD9E8" opacity=".8"/>
      <circle cx="76" cy="21" r="7" fill="#FFD9E8" opacity=".8"/>
      <rect x="9" y="17" width="82" height="81" rx="27" fill="url(#g-bear)"/>
      ${gloss}
      ${feet('#F3ECFF')}
      ${eye(37, 53, 7.2, 8.8)}${eye(63, 53, 7.2, 8.8)}
      ${blush(23, 64)}${blush(77, 64)}
      <ellipse cx="50" cy="69" rx="14" ry="9.6" fill="#F7F1FF"/>
      <ellipse cx="50" cy="65.6" rx="4.6" ry="3.3" fill="#5B4636"/>
      <path d="M50 69 q-3.4 2.6 -5.6 0.4" stroke="#5B4636" stroke-width="1.9" fill="none" stroke-linecap="round"/>
      <path d="M50 69 q3.4 2.6 5.6 0.4" stroke="#5B4636" stroke-width="1.9" fill="none" stroke-linecap="round"/>
      ${shadow}
    </symbol>`);

    const defs = `
      <defs>
        <linearGradient id="g-cat" x1="0.85" y1="0" x2="0.15" y2="1">
          <stop offset="0" stop-color="#FFE39B"/><stop offset=".5" stop-color="#FFC24E"/><stop offset="1" stop-color="#F5A028"/>
        </linearGradient>
        <linearGradient id="g-dog" x1="0.85" y1="0" x2="0.15" y2="1">
          <stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#FBF7EF"/><stop offset="1" stop-color="#E4DBCC"/>
        </linearGradient>
        <linearGradient id="g-rabbit" x1="0.85" y1="0" x2="0.15" y2="1">
          <stop offset="0" stop-color="#FFD3E4"/><stop offset=".5" stop-color="#FF9CC2"/><stop offset="1" stop-color="#F278A8"/>
        </linearGradient>
        <linearGradient id="g-chick" x1="0.85" y1="0" x2="0.15" y2="1">
          <stop offset="0" stop-color="#FFF6BC"/><stop offset=".5" stop-color="#FFD84D"/><stop offset="1" stop-color="#F2B81C"/>
        </linearGradient>
        <linearGradient id="g-frog" x1="0.85" y1="0" x2="0.15" y2="1">
          <stop offset="0" stop-color="#D6FBE2"/><stop offset=".5" stop-color="#84E6AB"/><stop offset="1" stop-color="#4DC183"/>
        </linearGradient>
        <linearGradient id="g-bear" x1="0.85" y1="0" x2="0.15" y2="1">
          <stop offset="0" stop-color="#EDE4FF"/><stop offset=".5" stop-color="#B69CF5"/><stop offset="1" stop-color="#9678E8"/>
        </linearGradient>
        <radialGradient id="g-shine" cx="35%" cy="22%" r="42%">
          <stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
        </radialGradient>
      </defs>`;

    const wrap = document.createElement('div');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;';
    wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0">${defs}${sym.join('')}</svg>`;
    document.body.insertBefore(wrap, document.body.firstChild);
  }

  function tileHTML(type) {
    return `<span class="tile"><svg viewBox="0 0 100 100" aria-hidden="true"><use href="#m-${ANIMALS[type].id}"></use></svg></span>`;
  }

  /* ---------------- 보드 ---------------- */
  function buildBoard() {
    boardEl.innerHTML = '';
    for (let i = 0; i < SIZE * SIZE; i++) {
      const d = document.createElement('div');
      d.className = 'cell';
      d.dataset.i = String(i);
      d.setAttribute('role', 'gridcell');
      boardEl.appendChild(d);
      cells[i] = d;
    }
  }

  function idx(r, c) { return r * SIZE + c; }

  function paintCell(i, animate) {
    const el = cells[i];
    const v = state.board[i];
    el.classList.remove('preview-ok', 'preview-bad', 'bomb-hover');
    if (v == null) {
      el.className = 'cell';
      el.innerHTML = '';
      delete el.dataset.type;
      return;
    }
    el.classList.add('filled');
    if (el.dataset.type !== String(v)) {
      el.innerHTML = tileHTML(v);
      el.dataset.type = String(v);
      if (animate) {
        el.classList.remove('spawn');
        void el.offsetWidth;
        el.classList.add('spawn');
        setTimeout(() => el.classList.remove('spawn'), 320);
      }
    }
  }

  function paintAll() {
    for (let i = 0; i < SIZE * SIZE; i++) paintCell(i, false);
  }

  /* ---------------- 조각 그리드 DOM ---------------- */
  function buildGrid(piece, cellPx, gapPx, cls) {
    const el = document.createElement('div');
    el.className = cls || 'piece';
    el.style.display = 'grid';
    el.style.gridTemplateColumns = `repeat(${piece.cols}, ${cellPx}px)`;
    el.style.gridTemplateRows = `repeat(${piece.rows}, ${cellPx}px)`;
    el.style.gap = gapPx + 'px';
    const map = new Set(piece.cells.map(c => c[0] + ':' + c[1]));
    for (let r = 0; r < piece.rows; r++) {
      for (let c = 0; c < piece.cols; c++) {
        const d = document.createElement('div');
        if (map.has(r + ':' + c)) {
          d.className = 'pt';
          d.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#m-${ANIMALS[piece.type].id}"></use></svg>`;
        } else {
          d.style.visibility = 'hidden';
        }
        el.appendChild(d);
      }
    }
    return el;
  }

  /* ---------------- 조각 생성 ---------------- */
  function rand(n) { return Math.floor(Math.random() * n); }

  function fillRatio() {
    let n = 0;
    for (let i = 0; i < state.board.length; i++) if (state.board[i] != null) n++;
    return n / (SIZE * SIZE);
  }

  /* 진행도 0~1 : 점수·줄이 쌓일수록 큰 조각이 조금씩 등장 */
  function progress() {
    const byScore = state.score / 2200;
    const byLines = state.lines / 22;
    return Math.max(0, Math.min(1, byScore * 0.6 + byLines * 0.4));
  }

  const TIER_RAMP = [
    null,
    () => 1,                       // 1: 작은 조각은 언제나
    p => 0.30 + 0.70 * p,          // 2: ㄱ·T·S자 4칸
    p => 0.045 + 0.62 * p * p,     // 3: 5~6칸 큰 조각
    p => 0.004 + 0.20 * p * p      // 4: 3×3
  ];

  function pickShape() {
    const f = fillRatio();
    const p = progress();
    const weights = SHAPES.map(s => {
      const ramp = (TIER_RAMP[s.tier] || TIER_RAMP[1])(p);
      // 보드가 빡빡할수록 큰 조각은 더 줄인다
      const crowded = s.cells.length <= 3 ? 1 : Math.max(0.25, 1 - f * 0.85);
      return s.w * ramp * crowded;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < SHAPES.length; i++) {
      r -= weights[i];
      if (r <= 0) return SHAPES[i];
    }
    return SHAPES[0];
  }

  function makePiece(shape) {
    const s = shape || pickShape();
    return {
      id: s.id,
      cells: s.cells,
      rows: s.rows,
      cols: s.cols,
      type: rand(ANIMALS.length)
    };
  }

  function canPlace(piece, r0, c0) {
    if (!piece) return false;
    if (r0 < 0 || c0 < 0 || r0 + piece.rows > SIZE || c0 + piece.cols > SIZE) return false;
    for (let k = 0; k < piece.cells.length; k++) {
      const r = r0 + piece.cells[k][0];
      const c = c0 + piece.cells[k][1];
      if (state.board[idx(r, c)] != null) return false;
    }
    return true;
  }

  function anyPlacement(piece) {
    if (!piece) return false;
    for (let r = 0; r <= SIZE - piece.rows; r++) {
      for (let c = 0; c <= SIZE - piece.cols; c++) {
        if (canPlace(piece, r, c)) return true;
      }
    }
    return false;
  }

  function placeableCount(tray) {
    return tray.filter(p => p && anyPlacement(p)).length;
  }

  /* 지금 보드에 반드시 놓을 수 있는 조각 하나 (작은 조각 우선) */
  function pickPlaceablePiece() {
    const tryPool = (pool) => {
      const sh = pool.slice();
      for (let i = sh.length - 1; i > 0; i--) { const j = rand(i + 1); const t = sh[i]; sh[i] = sh[j]; sh[j] = t; }
      for (let i = 0; i < sh.length; i++) {
        const cand = makePiece(sh[i]);
        if (anyPlacement(cand)) return cand;
      }
      return null;
    };
    return tryPool(SHAPES.filter(s => s.tier === 1)) || tryPool(SHAPES);
  }

  function refillTray() {
    // 1) 3개 중 최소 2개는 놓을 수 있는 트레이가 나올 때까지 뽑는다
    let tray = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const cand = [makePiece(), makePiece(), makePiece()];
      const fits = placeableCount(cand);
      if (fits >= 2) { tray = cand; break; }
      if (!tray || fits > placeableCount(tray)) tray = cand;
    }
    if (!tray) tray = [makePiece(), makePiece(), makePiece()];

    // 2) 그래도 부족하면 놓을 수 있는 조각으로 교체 (최소 2개 보장)
    for (let guard = 0; guard < 6 && placeableCount(tray) < 2; guard++) {
      const slot = tray.findIndex(p => !anyPlacement(p));
      if (slot < 0) break;
      const rep = pickPlaceablePiece();
      if (!rep) break;
      tray[slot] = rep;
    }
    if (placeableCount(tray) === 0) {
      const rep = pickPlaceablePiece();
      if (rep) tray[0] = rep;
    }

    // 3) 똑같은 모양만 세 개는 피한다
    if (tray[0] && tray[1] && tray[2] && tray[0].id === tray[1].id && tray[1].id === tray[2].id) {
      const others = SHAPES.filter(s => s.id !== tray[0].id && s.tier <= 2);
      if (others.length) {
        const cand = makePiece(others[rand(others.length)]);
        if (anyPlacement(cand)) tray[2] = cand;
      }
    }
    // 색상은 트레이 안에서 최대한 겹치지 않게
    const pool = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    tray.forEach((p, i) => { p.type = pool[i % 6]; });

    state.tray = tray;
    state.selected = -1;
    renderTray(true);
  }

  /* ---------------- 트레이 렌더 ---------------- */
  function renderTray(animate) {
    trayEl.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.slot = String(i);
      const p = state.tray[i];
      if (!p) {
        slot.classList.add('empty');
      } else {
        if (state.selected === i) slot.classList.add('selected');
        const maxDim = Math.max(p.rows, p.cols);
        const cellPx = maxDim >= 3 ? 28 : 32;
        const pEl = buildGrid(p, cellPx, 2, 'piece');
        if (!animate) pEl.style.animation = 'none';
        slot.appendChild(pEl);
        slot.addEventListener('pointerdown', onSlotPointerDown);
      }
      trayEl.appendChild(slot);
    }
  }

  function renderTraySizes() { renderTray(false); }

  /* ---------------- 점수 / UI ---------------- */
  function updateScore() {
    scoreEl.textContent = state.score.toLocaleString('ko-KR');
    if (state.score > state.best) {
      state.best = state.score;
      saveBest();
    }
    bestEl.textContent = state.best.toLocaleString('ko-KR');
  }

  function updateCoins() {
    coinEl.textContent = state.coins.toLocaleString('ko-KR');
    $('introCoin').textContent = state.coins.toLocaleString('ko-KR');
    $('introBest').textContent = state.best.toLocaleString('ko-KR');
  }

  function updateCombo() {
    comboEl.textContent = '×' + state.combo;
    comboFill.style.width = Math.min(100, (state.combo / 5) * 100) + '%';
    comboCard.classList.toggle('hot', state.combo >= 2);
    if (state.combo >= 2) {
      comboCard.animate(
        [{ transform: 'scale(1.08)' }, { transform: 'scale(1)' }],
        { duration: 320, easing: 'cubic-bezier(.2,1.5,.4,1)' }
      );
    }
  }

  function updateItems() {
    bombCount.textContent = state.items.bomb;
    refreshCount.textContent = state.items.refresh;
    bombBtn.classList.toggle('depleted', state.items.bomb <= 0);
    refreshBtn.classList.toggle('depleted', state.items.refresh <= 0);
    bombBtn.classList.toggle('armed', state.bombArmed);
  }

  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove('show'), ms || 1600);
  }

  /* 냥냥 한마디 */
  function say(text, mood) {
    if (!talkText) return;
    talkText.textContent = text;
    talkBar.classList.toggle('hot', mood === 'hot');
    talkBar.classList.toggle('fever', mood === 'fever');
    talkText.classList.remove('pop');
    void talkText.offsetWidth;
    talkText.classList.add('pop');
  }
  const PLACE_LINES = ['좋아요! 한 줄 노려봐요', '그 자리 딱이에요 냥~', '8칸 가득 채우면 팡!', '모찌가 말랑해졌어요'];

  function haptic(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms || 12); } catch (e) {} }
  }

  /* ---------------- FX ---------------- */
  function burst(cellIndex, count, colors) {
    const el = cells[cellIndex];
    if (!el) return;
    const fxRect = fxLayer.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const cx = b.left + b.width / 2 - fxRect.left;
    const cy = b.top + b.height / 2 - fxRect.top;
    const n = count || 3;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('span');
      p.className = 'particle';
      const ang = Math.random() * Math.PI * 2;
      const dist = 18 + Math.random() * 46;
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist - 10).toFixed(1) + 'px');
      p.style.setProperty('--pc', colors[rand(colors.length)]);
      p.style.setProperty('--pd', (520 + Math.random() * 320) + 'ms');
      p.style.width = p.style.height = (5 + Math.random() * 5).toFixed(0) + 'px';
      fxLayer.appendChild(p);
      setTimeout(() => p.remove(), 900);
    }
  }

  function scorePop(text, cellIndex, cls) {
    const el = cells[cellIndex] || cells[28];
    const fxRect = fxLayer.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const span = document.createElement('div');
    span.className = 'score-pop ' + (cls || '');
    span.textContent = text;
    span.style.left = (b.left + b.width / 2 - fxRect.left) + 'px';
    span.style.top = (b.top + b.height / 2 - fxRect.top) + 'px';
    fxLayer.appendChild(span);
    setTimeout(() => span.remove(), 1100);
  }

  function shakeBoard() {
    boardEl.classList.remove('shake');
    void boardEl.offsetWidth;
    boardEl.classList.add('shake');
    setTimeout(() => boardEl.classList.remove('shake'), 360);
  }

  /* ---------------- 배치 / 터질 줄 미리보기 ---------------- */
  function clearPopTags() {
    const tags = fxLayer.querySelectorAll('.pop-tag');
    for (let i = 0; i < tags.length; i++) tags[i].remove();
  }

  function clearPreview() {
    for (let i = 0; i < cells.length; i++) {
      cells[i].classList.remove('preview-ok', 'preview-bad', 'bomb-hover', 'line-pop', 'pop-now');
    }
    clearPopTags();
    previewPops = { rows: [], cols: [] };
  }

  /* 이 자리에 놓으면 꽉 차서 터질 가로·세로 줄 */
  function completedLinesWith(piece, r0, c0) {
    const occ = state.board.slice();
    for (let k = 0; k < piece.cells.length; k++) occ[idx(r0 + piece.cells[k][0], c0 + piece.cells[k][1])] = 1;
    const rows = [], cols = [];
    for (let r = 0; r < SIZE; r++) {
      let full = true;
      for (let c = 0; c < SIZE; c++) if (occ[idx(r, c)] == null) { full = false; break; }
      if (full) rows.push(r);
    }
    for (let c = 0; c < SIZE; c++) {
      let full = true;
      for (let r = 0; r < SIZE; r++) if (occ[idx(r, c)] == null) { full = false; break; }
      if (full) cols.push(c);
    }
    return { rows, cols };
  }

  function showPopTags(pops) {
    clearPopTags();
    const m = cellMetrics();
    const b = m.rect;
    const fx = fxLayer.getBoundingClientRect();
    const tag = (x, y) => {
      const s = document.createElement('span');
      s.className = 'pop-tag';
      s.textContent = 'POP!';
      s.style.left = (x - fx.left) + 'px';
      s.style.top = (y - fx.top) + 'px';
      fxLayer.appendChild(s);
    };
    pops.rows.forEach(r => tag(b.left + b.width / 2, b.top + PAD + r * (m.cell + GAP) + m.cell / 2));
    pops.cols.forEach(c => tag(b.left + PAD + c * (m.cell + GAP) + m.cell / 2, b.top + b.height / 2));
  }

  function previewAt(piece, r0, c0) {
    clearPreview();
    if (!piece) return false;
    const ok = canPlace(piece, r0, c0);
    for (let k = 0; k < piece.cells.length; k++) {
      const r = r0 + piece.cells[k][0];
      const c = c0 + piece.cells[k][1];
      if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) continue;
      cells[idx(r, c)].classList.add(ok ? 'preview-ok' : 'preview-bad');
    }
    if (!ok) return false;

    // 놓으면 터지는 줄을 금빛으로 미리 보여준다
    const pops = completedLinesWith(piece, r0, c0);
    if (pops.rows.length || pops.cols.length) {
      previewPops = pops;
      pops.rows.forEach(r => { for (let c = 0; c < SIZE; c++) cells[idx(r, c)].classList.add('line-pop'); });
      pops.cols.forEach(c => { for (let r = 0; r < SIZE; r++) cells[idx(r, c)].classList.add('line-pop'); });
      for (let k = 0; k < piece.cells.length; k++) {
        cells[idx(r0 + piece.cells[k][0], c0 + piece.cells[k][1])].classList.add('pop-now');
      }
      showPopTags(pops);
      if (Date.now() - lastPopSayTs > 3200) {
        lastPopSayTs = Date.now();
        say('여기 놓으면 이 줄이 팡! 💥', 'hot');
      }
    }
    return true;
  }

  function selectSlot(i, silent) {
    if (state.selected === i) { state.selected = -1; }
    else state.selected = i;
    if (!silent) NyangSound.tap();
    renderTray(false);
    if (state.selected >= 0) {
      const p = state.tray[state.selected];
      if (p) say('톡! 놓을 자리를 눌러주세요');
    }
  }

  function tryPlace(slotIdx, r0, c0) {
    if (state.busy || !state.running || state.over) return false;
    const piece = state.tray[slotIdx];
    if (!piece) return false;

    if (!canPlace(piece, r0, c0)) {
      shakeBoard();
      NyangSound.wrong();
      haptic(20);
      say('거기엔 자리가 없어요 🥲', 'hot');
      clearPreview();
      return false;
    }

    // 보드에 채우기
    let first = null;
    for (let k = 0; k < piece.cells.length; k++) {
      const r = r0 + piece.cells[k][0];
      const c = c0 + piece.cells[k][1];
      const i = idx(r, c);
      state.board[i] = piece.type;
      paintCell(i, true);
      if (!first) first = i;
    }
    state.score += piece.cells.length;
    if (first != null) burst(first, 3, ['#FFF3C4', '#FFFFFF']);
    NyangSound.place();
    haptic(10);

    state.tray[slotIdx] = null;
    if (state.selected === slotIdx) state.selected = -1;
    state.bombArmed = false;
    updateItems();
    renderTray(false);
    updateScore();
    clearPreview();
    if (state.combo === 0) say(PLACE_LINES[rand(PLACE_LINES.length)]);

    // 줄 검사 (지워지는 애니메이션 시간을 돌려받는다)
    const clearMs = resolveLines();

    // 트레이가 비면 새로 채우기 (줄이 다 터진 다음에)
    if (state.tray.every(p => p === null)) {
      setTimeout(() => {
        if (!state.running || state.over) return;
        refillTray();
        state.busy = false;
        maybeGameOver();
      }, clearMs + 240);
    } else if (clearMs === 0) {
      maybeGameOver();
    }
    return true;
  }

  function findFullLines() {
    const rows = [];
    const cols = [];
    for (let r = 0; r < SIZE; r++) {
      let full = true;
      for (let c = 0; c < SIZE; c++) if (state.board[idx(r, c)] == null) { full = false; break; }
      if (full) rows.push(r);
    }
    for (let c = 0; c < SIZE; c++) {
      let full = true;
      for (let r = 0; r < SIZE; r++) if (state.board[idx(r, c)] == null) { full = false; break; }
      if (full) cols.push(c);
    }
    return { rows, cols };
  }

  function resolveLines() {
    const { rows, cols } = findFullLines();
    const lines = rows.length + cols.length;

    if (lines === 0) {
      if (state.combo > 0) {
        state.combo = 0;
        updateCombo();
      }
      return 0;
    }

    state.busy = true;
    state.combo += 1;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;
    state.lines += lines;

    // 점수: 기본 100/줄 + 멀티라인 보너스 + 콤보 배수
    const base = 100 * lines;
    const multi = lines > 1 ? 150 * (lines - 1) : 0;
    const mult = 1 + 0.5 * (state.combo - 1);
    const gained = Math.round(((base + multi) * mult) / 10) * 10;
    state.score += gained;

    const coinGain = 3 * lines + (lines > 2 ? 5 : 0);
    state.coins += coinGain;
    state.runCoins += coinGain;
    saveCoins();

    // 🎁 여러 줄·콤보를 내면 아이템이 다시 채워진다 (최대 9개)
    let bonusBomb = 0, bonusRefresh = 0;
    if (lines >= 2) bonusBomb += 1;
    if (state.lines % 3 === 0) bonusBomb += 1;
    if (state.combo >= 2) bonusRefresh += 1;
    if (state.combo >= 4) bonusRefresh += 1;
    const beforeBomb = state.items.bomb;
    const beforeRefresh = state.items.refresh;
    state.items.bomb = Math.min(9, state.items.bomb + bonusBomb);
    state.items.refresh = Math.min(9, state.items.refresh + bonusRefresh);
    if (state.items.bomb !== beforeBomb || state.items.refresh !== beforeRefresh) {
      saveItems();
      updateItems();
      const got = [];
      if (state.items.bomb !== beforeBomb) got.push('💣 +' + (state.items.bomb - beforeBomb));
      if (state.items.refresh !== beforeRefresh) got.push('🔄 +' + (state.items.refresh - beforeRefresh));
      toast('🎁 ' + got.join('  ') + ' 아이템!', 1600);
    }

    updateScore();
    updateCombo();
    updateCoins();

    // 지워질 칸 모으기
    const targets = new Set();
    rows.forEach(r => { for (let c = 0; c < SIZE; c++) targets.add(idx(r, c)); });
    cols.forEach(c => { for (let r = 0; r < SIZE; r++) targets.add(idx(r, c)); });

    const colors = [];
    targets.forEach(i => {
      const t = state.board[i];
      if (t != null) colors.push(ANIMALS[t].color);
    });

    targets.forEach(i => cells[i].classList.add('pop'));

    // 폭발 연출
    const arr = Array.from(targets);
    arr.forEach((i, n) => {
      if (n % 2 === 0) burst(i, 3, colors);
    });

    const centerIdx = arr[Math.floor(arr.length / 2)];
    scorePop('+' + gained.toLocaleString('ko-KR'), centerIdx, state.combo >= 2 ? 'combo' : '');
    if (state.combo >= 2) {
      setTimeout(() => scorePop(state.combo + ' COMBO!', centerIdx, 'combo'), 120);
    }

    const fever = state.combo >= 3 || lines >= 3;
    say(
      state.combo >= 3 ? 'FEVER! 멈출 수 없어요 🔥'
        : state.combo === 2 ? '2콤보! 손맛 좋아요'
        : lines >= 2 ? lines + '줄 동시에 팡!'
        : '냥! 한 줄 팡!',
      fever ? 'fever' : 'hot'
    );
    if (fever) {
      setTimeout(() => {
        scorePop('FEVER!', centerIdx, 'fever');
        feverBanner.classList.remove('show');
        void feverBanner.offsetWidth;
        feverBanner.classList.add('show');
        boardEl.classList.add('fever');
        setTimeout(() => boardEl.classList.remove('fever'), 1800);
      }, 180);
      NyangSound.fever();
    }

    shakeBoard();
    haptic(fever ? 40 : 24);
    NyangSound.clear(lines, state.combo);
    if (lines >= 2 || fever) {
      const phone = $('phone');
      phone.classList.remove('shake-hard');
      void phone.offsetWidth;
      phone.classList.add('shake-hard');
      setTimeout(() => phone.classList.remove('shake-hard'), 420);
    }

    // 실제 제거
    setTimeout(() => {
      targets.forEach(i => {
        state.board[i] = null;
        const el = cells[i];
        el.className = 'cell';
        el.innerHTML = '';
        delete el.dataset.type;
      });
      state.busy = false;
      if (state.running && !state.over && !state.tray.every(p => p === null)) maybeGameOver();
    }, 350);
    return 350;
  }

  /* ---------------- 게임 흐름 ---------------- */
  function resetGame() {
    state.board = new Array(SIZE * SIZE).fill(null);
    state.tray = [null, null, null];
    state.score = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.lines = 0;
    state.runCoins = 0;
    state.over = false;
    state.busy = false;
    state.selected = -1;
    state.bombArmed = false;
    state.continueUsed = false;
    paintAll();
    clearPreview();
    updateScore();
    updateCombo();
    updateItems();
  }

  function startGame() {
    NyangSound.unlock();
    resetGame();

    // 넉넉한 기본 아이템 (판을 시작할 때마다 각 3개 이상 보장)
    let topped = false;
    if (state.items.bomb < 3) { state.items.bomb = 3; topped = true; }
    if (state.items.refresh < 3) { state.items.refresh = 3; topped = true; }
    if (topped) { saveItems(); updateItems(); }

    refillTray();
    state.running = true;
    introScreen.classList.remove('show');
    gameOverScreen.classList.remove('show');
    closeModal(adModal);
    updateScore();
    updateCoins();
    savePlayed();
    state.hasPlayed = true;
    say('냥! 블록을 끌어서 놓아봐요');

    // 첫 플레이에만 조작 안내
    if (!localStorage.getItem('nyang.tip.v1')) {
      try { localStorage.setItem('nyang.tip.v1', '1'); } catch (e) {}
      say('블록을 끌어다 놓거나, 톡톡 두 번 눌러요!');
    }
  }

  function maybeGameOver() {
    if (!state.running || state.over || state.busy) return;
    const anyTray = state.tray.some(p => p && anyPlacement(p));
    if (anyTray) return;
    // 트레이에 조각이 남아있는데 하나도 못 놓는 경우
    if (state.tray.every(p => p === null)) return;
    endGame();
  }

  function endGame() {
    state.over = true;
    state.running = false;
    NyangSound.gameover();
    haptic(60);
    toastEl.classList.remove('show');
    say('냥… 자리가 없어요 🥲');
    $('finalScore').textContent = state.score.toLocaleString('ko-KR');
    $('finalBest').textContent = '최고 점수 ' + state.best.toLocaleString('ko-KR');
    $('finalCoins').textContent = '+' + state.runCoins;
    const contBtn = $('continueBtn');
    if (state.continueUsed) {
      contBtn.disabled = true;
      contBtn.textContent = '이어하기 사용 완료';
      $('continueNote').textContent = '이번 판엔 이미 이어하기를 썼어요';
    } else {
      contBtn.disabled = false;
      contBtn.textContent = '🎬 광고 보고 한 번 더 이어하기';
      $('continueNote').textContent = '이어하기는 게임당 1번! 하단 3줄을 비워드려요';
    }
    gameOverScreen.classList.add('show');
    updateCoins();
    updateScore();
  }

  function doContinue() {
    state.continueUsed = true;
    state.over = false;
    state.running = true;
    state.busy = true;
    gameOverScreen.classList.remove('show');

    const rowsToClear = [SIZE - 1, SIZE - 2, SIZE - 3];
    const targets = [];
    rowsToClear.forEach(r => { for (let c = 0; c < SIZE; c++) targets.push(idx(r, c)); });
    const colors = ['#FFFFFF', '#FFE279', '#9BEFCD'];
    targets.forEach(i => cells[i].classList.add('pop'));
    targets.forEach((i, n) => { if (n % 2 === 0) burst(i, 3, colors); });

    setTimeout(() => {
      targets.forEach(i => {
        state.board[i] = null;
        const el = cells[i];
        el.className = 'cell';
        el.innerHTML = '';
        delete el.dataset.type;
      });
      state.combo = 0;
      updateCombo();
      state.tray = [null, null, null];
      refillTray();
      state.busy = false;
      NyangSound.reward();
      scorePop('이어하기!', idx(SIZE - 2, 3), 'combo');
      say('한 번 더! 하단 3줄 정리 완료', 'hot');
    }, 380);
  }

  function goHome() {
    state.running = false;
    state.over = false;
    gameOverScreen.classList.remove('show');
    introScreen.classList.add('show');
    updateCoins();
    updateScore();
  }

  /* ---------------- 아이템 ---------------- */
  function armBomb() {
    if (!state.running || state.busy || state.over) return;
    if (state.items.bomb <= 0) {
      playRewardAd('bomb', () => {
        state.items.bomb += 1;
        saveItems();
        updateItems();
        toast('💣 냥폭탄을 받았어요!', 1500);
      });
      return;
    }
    state.bombArmed = !state.bombArmed;
    state.selected = -1;
    renderTray(false);
    updateItems();
    NyangSound.tap();
    if (state.bombArmed) {
      toast('💣 터뜨릴 3×3 칸을 눌러주세요', 1600);
    }
  }

  function useBomb(r, c) {
    if (state.items.bomb <= 0) { state.bombArmed = false; updateItems(); return; }
    state.items.bomb -= 1;
    saveItems();
    state.bombArmed = false;

    const targets = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= SIZE || cc >= SIZE) continue;
        if (state.board[idx(rr, cc)] != null) targets.push(idx(rr, cc));
      }
    }
    NyangSound.bomb();
    haptic(35);
    shakeBoard();
    say('💥 시원하게 터졌죠?', 'hot');
    targets.forEach(i => {
      cells[i].classList.add('pop');
      burst(i, 4, [ANIMALS[state.board[i]].color, '#FFFFFF']);
    });
    scorePop('💥 팡!', idx(r, c), 'fever');
    setTimeout(() => {
      targets.forEach(i => {
        state.board[i] = null;
        const el = cells[i];
        el.className = 'cell';
        el.innerHTML = '';
        delete el.dataset.type;
      });
      updateItems();
      clearPreview();
      if (state.running && !state.over) maybeGameOver();
    }, 340);
  }

  function refreshTray() {
    if (!state.running || state.busy || state.over) return;
    if (state.items.refresh <= 0) {
      playRewardAd('refresh', () => {
        state.items.refresh += 1;
        saveItems();
        updateItems();
        toast('🔄 블록 새로고침을 받았어요!', 1500);
      });
      return;
    }
    state.items.refresh -= 1;
    saveItems();
    state.bombArmed = false;
    state.selected = -1;
    refillTray();
    updateItems();
    NyangSound.item();
    say('새 블록으로 갈아왔어요 🔄');
    toast('🔄 트레이를 새로 채웠어요!', 1400);
    maybeGameOver();
  }

  /* ---------------- 광고 모달 ---------------- */
  function openModal(m) { m.classList.add('show'); m.setAttribute('aria-hidden', 'false'); }
  function closeModal(m) { m.classList.remove('show'); m.setAttribute('aria-hidden', 'true'); }

  function playRewardAd(reason, onGrant) {
    const seconds = (window.NyangAds ? NyangAds.rewardSeconds() : 3) || 3;
    const emoji = $('adEmoji');
    const title = $('adTitle');
    const countEl = $('adCount');
    const barFill = $('adBarFill');
    const claim = $('adClaimBtn');

    if (reason === 'continue') {
      emoji.textContent = '💗'; title.textContent = '광고 보고 한 번 더 이어하기';
    } else if (reason === 'bomb') {
      emoji.textContent = '💣'; title.textContent = '광고 보고 냥폭탄 받기';
    } else if (reason === 'refresh') {
      emoji.textContent = '🔄'; title.textContent = '광고 보고 새로고침 받기';
    } else {
      emoji.textContent = '🎁'; title.textContent = '광고 보고 보상 받기';
    }

    adCtx = { onGrant, timer: null, left: seconds, done: false };
    claim.disabled = true;
    claim.textContent = '광고 재생 중… (' + seconds + '초)';
    countEl.textContent = String(seconds);
    barFill.style.width = '0%';
    openModal(adModal);

    if (window.NyangAds) {
      NyangAds.showRewarded({ onStart: () => {} });
    }

    clearInterval(adCtx.timer);
    barFill.style.width = '0%';
    adCtx.timer = setInterval(() => {
      adCtx.left -= 1;
      const done = (seconds - Math.max(0, adCtx.left)) / seconds;
      barFill.style.width = Math.round(done * 100) + '%';
      if (adCtx.left > 0) {
        countEl.textContent = String(adCtx.left);
        claim.textContent = '광고 재생 중… (' + adCtx.left + '초)';
        NyangSound.tick(700 + (seconds - adCtx.left) * 80);
      } else {
        clearInterval(adCtx.timer);
        adCtx.done = true;
        countEl.textContent = '✓';
        claim.disabled = false;
        claim.textContent = '광고 완료 · 보상 받기';
        NyangSound.reward();
        haptic([12, 40, 12]);
      }
    }, 1000);
  }

  function closeAd() {
    if (adCtx) { clearInterval(adCtx.timer); adCtx = null; }
    closeModal(adModal);
  }

  function claimAd() {
    if (!adCtx || !adCtx.done) return;
    const cb = adCtx.onGrant;
    clearInterval(adCtx.timer);
    adCtx = null;
    closeModal(adModal);
    NyangSound.item();
    if (typeof cb === 'function') cb();
  }

  /* ---------------- 입력: 트레이 ---------------- */
  function cellMetrics() {
    const b = boardEl.getBoundingClientRect();
    return {
      rect: b,
      cell: (b.width - PAD * 2 - GAP * (SIZE - 1)) / SIZE
    };
  }

  function onSlotPointerDown(e) {
    if (!state.running || state.over || state.busy) return;
    if (state.bombArmed) {
      state.bombArmed = false;
      updateItems();
    }
    const slotEl = e.currentTarget;
    const slotIdx = parseInt(slotEl.dataset.slot, 10);
    const piece = state.tray[slotIdx];
    if (!piece) return;
    e.preventDefault();

    drag = {
      slotIdx,
      slotEl,
      piece,
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      active: false,
      ghost: null,
      lastX: e.clientX,
      lastY: e.clientY,
      ok: false,
      anchor: null
    };
    NyangSound.unlock();

    window.addEventListener('pointermove', onDragMove, { passive: false });
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
  }

  function onDragMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.active && Math.hypot(dx, dy) < 6) return;

    if (!drag.active) {
      drag.active = true;
      state.selected = -1;
      renderTray(false);
      const liveSlot = trayEl.querySelector('.slot[data-slot="' + drag.slotIdx + '"]');
      if (liveSlot) { liveSlot.classList.add('dragging'); drag.slotEl = liveSlot; }
      NyangSound.pick();
      haptic(8);

      const m = cellMetrics();
      const g = buildGrid(drag.piece, m.cell, GAP, 'drag-ghost');
      g.style.width = (drag.piece.cols * m.cell + (drag.piece.cols - 1) * GAP) + 'px';
      g.style.height = (drag.piece.rows * m.cell + (drag.piece.rows - 1) * GAP) + 'px';
      document.body.appendChild(g);
      drag.ghost = g;
      drag.metrics = m;
    }

    e.preventDefault();
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    updateGhost();
  }

  function updateGhost() {
    if (!drag || !drag.ghost) return;
    const m = drag.metrics;
    const gw = m.cell * drag.piece.cols + (drag.piece.cols - 1) * GAP;
    const gh = m.cell * drag.piece.rows + (drag.piece.rows - 1) * GAP;
    // 손가락에 가리지 않게 위로 띄운다
    const lift = Math.max(46, gh * 0.55 + 30);
    let left = drag.lastX - gw / 2;
    let top = drag.lastY - gh - lift;

    const phoneRect = $('phone').getBoundingClientRect();
    left = Math.max(phoneRect.left + 4, Math.min(phoneRect.right - gw - 4, left));
    top = Math.max(phoneRect.top + 4, top);

    drag.ghost.style.left = left + 'px';
    drag.ghost.style.top = top + 'px';

    const b = m.rect;
    const c = Math.round((left - (b.left + PAD)) / (m.cell + GAP));
    const r = Math.round((top - (b.top + PAD)) / (m.cell + GAP));

    drag.anchor = { r, c };
    drag.ok = previewAt(drag.piece, r, c);
    drag.ghost.style.filter = drag.ok
      ? 'drop-shadow(0 12px 12px rgba(60,120,90,.35))'
      : 'drop-shadow(0 10px 10px rgba(120,70,50,.3)) saturate(.85)';
  }

  function onDragEnd(e) {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragEnd);

    const d = drag;
    drag = null;

    if (!d.active) {
      // 탭 → 선택
      if (d.slotEl) d.slotEl.classList.remove('dragging');
      selectSlot(d.slotIdx);
      return;
    }

    if (d.ghost) {
      const g = d.ghost;
      g.style.transition = 'opacity .16s ease, transform .16s ease';
      g.style.opacity = '0';
      setTimeout(() => g.remove(), 180);
    }
    if (d.slotEl) d.slotEl.classList.remove('dragging');
    clearPreview();

    if (d.ok && d.anchor) {
      tryPlace(d.slotIdx, d.anchor.r, d.anchor.c);
    } else {
      shakeBoard();
      NyangSound.wrong();
      haptic(20);
      say('여기엔 못 놓아요! 반짝이는 자리를 찾아봐요 ✨', 'hot');
      renderTray(false);
    }
  }

  /* ---------------- 입력: 보드 ---------------- */
  function pointToCell(x, y) {
    const m = cellMetrics();
    const b = m.rect;
    const c = Math.floor((x - b.left - PAD) / (m.cell + GAP));
    const r = Math.floor((y - b.top - PAD) / (m.cell + GAP));
    if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return null;
    return { r, c };
  }

  function onBoardPointerUp(e) {
    if (!state.running || state.over || state.busy) return;
    const cell = pointToCell(e.clientX, e.clientY);
    if (!cell) return;

    if (state.bombArmed) {
      useBomb(cell.r, cell.c);
      return;
    }
    if (state.selected >= 0 && state.tray[state.selected]) {
      const p = state.tray[state.selected];
      // 화면 밖으로 나가지 않게 부드럽게 보정
      const r0 = Math.max(0, Math.min(SIZE - p.rows, cell.r - Math.floor((p.rows - 1) / 2)));
      const c0 = Math.max(0, Math.min(SIZE - p.cols, cell.c - Math.floor((p.cols - 1) / 2)));
      let r = r0, c = c0;
      if (!canPlace(p, r, c)) {
        // 주변에서 놓을 수 있는 자리 한 번 찾아보기
        let found = null;
        for (let dr = 0; dr <= 2 && !found; dr++) {
          for (let dc = 0; dc <= 2 && !found; dc++) {
            for (let s1 = -1; s1 <= 1 && !found; s1 += 2) {
              for (let s2 = -1; s2 <= 1 && !found; s2 += 2) {
                const rr = r0 + dr * s1, cc = c0 + dc * s2;
                if (canPlace(p, rr, cc)) found = { rr, cc };
              }
            }
          }
        }
        if (found) { r = found.rr; c = found.cc; }
      }
      tryPlace(state.selected, r, c);
    }
  }

  /* 선택한 조각이 (x,y) 칸에 놓일 자리를 미리 보여준다 */
  function previewSelectedAt(x, y) {
    if (state.selected < 0 || !state.tray[state.selected]) return;
    const cell = pointToCell(x, y);
    if (!cell) { clearPreview(); return; }
    const p = state.tray[state.selected];
    const r0 = Math.max(0, Math.min(SIZE - p.rows, cell.r - Math.floor((p.rows - 1) / 2)));
    const c0 = Math.max(0, Math.min(SIZE - p.cols, cell.c - Math.floor((p.cols - 1) / 2)));
    previewAt(p, r0, c0);
  }

  function onBoardPointerMove(e) {
    if (state.bombArmed) {
      const cell = pointToCell(e.clientX, e.clientY);
      clearPreview();
      if (cell) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = cell.r + dr, cc = cell.c + dc;
            if (rr < 0 || cc < 0 || rr >= SIZE || cc >= SIZE) continue;
            cells[idx(rr, cc)].classList.add('bomb-hover');
          }
        }
      }
      return;
    }
    previewSelectedAt(e.clientX, e.clientY);
  }

  function onBoardPointerDown(e) {
    if (!state.running || state.over || state.busy || drag) return;
    if (state.bombArmed) return;
    previewSelectedAt(e.clientX, e.clientY);
  }

  /* ---------------- 인트로 장식 블록 ---------------- */
  function buildIntroBlocks() {
    const box = $('introBlocks');
    if (!box) return;
    const conf = [
      { t: 0, s: 56, r: -8 },
      { t: 3, s: 48, r: 6 },
      { t: 1, s: 48, r: -5 },
      { t: 4, s: 54, r: 9 }
    ];
    box.innerHTML = conf.map((c, i) =>
      `<div class="ib" style="width:${c.s}px;height:${c.s}px;--rot:${c.r}deg;animation-delay:${i * 0.45}s">` +
      `<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#m-${ANIMALS[c.t].id}"></use></svg></div>`
    ).join('');
  }

  /* ---------------- 화면 크기 ---------------- */
  function fitBoard() {
    const r = boardWrap.getBoundingClientRect();
    const size = Math.max(180, Math.floor(Math.min(r.width, r.height)));
    boardEl.style.width = size + 'px';
    boardEl.style.height = size + 'px';
    cellSize = (size - PAD * 2 - GAP * (SIZE - 1)) / SIZE;
  }

  /* ---------------- 초기화 ---------------- */
  function bind() {
    $('playBtn').addEventListener('click', () => { NyangSound.unlock(); startGame(); });
    $('retryBtn').addEventListener('click', () => { NyangSound.unlock(); startGame(); });
    $('homeBtn').addEventListener('click', goHome);
    $('continueBtn').addEventListener('click', () => {
      if (state.continueUsed) return;
      playRewardAd('continue', doContinue);
    });

    bombBtn.addEventListener('click', armBomb);
    refreshBtn.addEventListener('click', refreshTray);
    $('hintBtn').addEventListener('click', () => openModal(helpModal));
    $('helpCloseBtn').addEventListener('click', () => closeModal(helpModal));

    $('adClaimBtn').addEventListener('click', claimAd);
    $('adCloseBtn').addEventListener('click', closeAd);

    soundBtn.addEventListener('click', () => {
      const muted = NyangSound.toggle();
      soundIcon.textContent = muted ? '🔇' : '🔊';
      soundBtn.classList.toggle('off', muted);
      soundBtn.setAttribute('aria-pressed', String(!muted));
      if (!muted) NyangSound.tap();
    });

    boardEl.addEventListener('pointerdown', onBoardPointerDown);
    boardEl.addEventListener('pointerup', onBoardPointerUp);
    boardEl.addEventListener('pointermove', onBoardPointerMove);
    boardEl.addEventListener('pointerleave', () => { if (!drag) clearPreview(); });

    // 폰 프레임 밖 클릭으로 선택 해제
    document.addEventListener('pointerdown', (e) => {
      if (!state.selected && !state.bombArmed) return;
      if (e.target.closest('.board') || e.target.closest('.slot') || e.target.closest('.item-btn')) return;
      if (state.selected >= 0) { state.selected = -1; renderTray(false); clearPreview(); }
      if (state.bombArmed) { state.bombArmed = false; updateItems(); clearPreview(); }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (adModal.classList.contains('show')) closeAd();
        else if (helpModal.classList.contains('show')) closeModal(helpModal);
        else if (state.selected >= 0) { state.selected = -1; renderTray(false); clearPreview(); }
      }
    });

    if ('ResizeObserver' in window) {
      new ResizeObserver(() => fitBoard()).observe(boardWrap);
    }
    window.addEventListener('resize', fitBoard);
    window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
  }

  function init() {
    buildSprite();
    buildBoard();
    loadPrefs();
    bind();
    fitBoard();
    paintAll();
    updateScore();
    updateCoins();
    updateItems();
    updateCombo();
    buildIntroBlocks();

    const muted = NyangSound.isMuted();
    soundIcon.textContent = muted ? '🔇' : '🔊';
    soundBtn.classList.toggle('off', muted);
    soundBtn.setAttribute('aria-pressed', String(!muted));

    if (window.NyangAds) NyangAds.mountBanner($('adBanner'));

    introScreen.classList.add('show');

    // PWA 서비스워커 (https/localhost 에서만)
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    // 디버그/테스트용 (읽기 + 보드 시드)
    window.NyangGame = {
      get state() {
        return {
          board: state.board.slice(),
          tray: state.tray.map(p => p ? { id: p.id, type: p.type, rows: p.rows, cols: p.cols, cells: p.cells } : null),
          score: state.score,
          best: state.best,
          coins: state.coins,
          combo: state.combo,
          lines: state.lines,
          items: Object.assign({}, state.items),
          running: state.running,
          over: state.over,
          busy: state.busy,
          selected: state.selected
        };
      },
      canPlace: (slot, r, c) => canPlace(state.tray[slot], r, c),
      placements: (slot) => {
        const p = state.tray[slot];
        const out = [];
        if (!p) return out;
        for (let r = 0; r <= SIZE - p.rows; r++) for (let c = 0; c <= SIZE - p.cols; c++) if (canPlace(p, r, c)) out.push([r, c]);
        return out;
      },
      preview(slot, r, c) {
        const p = state.tray[slot];
        if (!p) return null;
        const ok = previewAt(p, r, c);
        return { ok, rows: previewPops.rows.slice(), cols: previewPops.cols.slice() };
      },
      clearPreview,
      sampleShapes(n) {
        const out = {};
        for (let i = 0; i < (n || 300); i++) { const s = pickShape(); out[s.id] = (out[s.id] || 0) + 1; }
        return out;
      },
      setScore(v) { state.score = v; updateScore(); },
      setLines(v) { state.lines = v; },
      refill() { refillTray(); return placeableCount(state.tray); },
      shapeTable: SHAPES.map(s => ({ id: s.id, cells: s.cells.length, tier: s.tier })),
      start: startGame,
      select: selectSlot,
      debug: {
        seed(cellsList) {
          cellsList.forEach(([r, c, t]) => { state.board[idx(r, c)] = t; paintCell(idx(r, c), false); });
        },
        clearBoard() { state.board = new Array(64).fill(null); paintAll(); },
        check() { maybeGameOver(); },
        setTray(list) { state.tray = list; renderTray(false); },
        cellCenter(r, c) {
          const m = cellMetrics();
          const b = m.rect;
          return {
            x: b.left + PAD + c * (m.cell + GAP) + m.cell / 2,
            y: b.top + PAD + r * (m.cell + GAP) + m.cell / 2
          };
        },
        setItems(bomb, refresh) {
          state.items.bomb = bomb;
          state.items.refresh = refresh;
          saveItems();
          updateItems();
        }
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
