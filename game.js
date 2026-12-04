/* =========================================================
   🐱 냥냥 타일 팝! (Nyang Tile Pop) — game.js
   타일 매치(트리플 타일) 퍼즐
   · 보드에 층층이 쌓인 냥이 타일 → 열린 타일만 탭 가능
   · 탭하면 7칸 바구니로 → 같은 냥이 3마리 모이면 팡!
   · 아이템: 되돌리기 / 3칸 빼기(임시칸) / 섞기 · 리워드 광고 연동
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- 상수 ---------------- */
  const ANIMALS = [
    { id: 'cat',    name: '치즈냥' },
    { id: 'dog',    name: '흰댕댕이' },
    { id: 'rabbit', name: '분홍토끼' },
    { id: 'chick',  name: '레몬병아리' },
    { id: 'frog',   name: '민트개구리' },
    { id: 'bear',   name: '라벤더곰' }
  ];

  const FIELD_W = 6;            // 보드 가로 (타일 1칸 = 1 단위)
  const FIELD_H = 6.4;          // 보드 세로
  const TRAY_MAX = 7;           // 바구니 7칸
  const HOLD_MAX = 3;           // 임시 대기칸 3칸
  const OVERLAP_MIN = 0.15;     // 이만큼 겹치면 "가려진" 것으로 본다
  const STORE = {
    best: 'nyang2.bestScore',
    bestStage: 'nyang2.bestStage',
    coins: 'nyang2.coins',
    played: 'nyang2.played'
  };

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


  /* ---------------- 상태 ---------------- */
  const state = {
    stage: 1,
    score: 0,
    best: 0,
    bestStage: 1,
    coins: 0,
    tiles: [],
    tray: [],
    hold: [],
    moveLog: [],
    items: { undo: 3, hold: 2, shuffle: 2 },
    conf: null,
    field: { w: FIELD_W, h: FIELD_H },
    stageTotal: 9,
    stageStartScore: 0,
    unit: 44,
    combo: 0,
    running: false,
    over: false,
    clearing: false,
    reviveUsed: false,
    hasPlayed: false,
    solutionOrder: []
  };

  /* ---------------- DOM ---------------- */
  const $ = function (id) { return document.getElementById(id); };
  const boardEl = $('tileBoard');
  const boardWrap = $('boardWrap');
  const fxLayer = $('fxLayer');
  const trayEl = $('tray');
  const holdRow = $('holdRow');
  const holdSlots = $('holdSlots');
  const sound = window.NyangSound || { unlock() {}, pick() {}, clear() {}, wrong() {}, item() {}, reward() {}, gameover() {}, tap() {}, fever() {}, toggle() { return false; }, isMuted() { return false; } };

  /* ---------------- 저장소 ---------------- */
  function loadPrefs() {
    try {
      state.best = parseInt(localStorage.getItem(STORE.best) || '0', 10) || 0;
      state.bestStage = parseInt(localStorage.getItem(STORE.bestStage) || '1', 10) || 1;
      state.coins = parseInt(localStorage.getItem(STORE.coins) || '0', 10) || 0;
      state.hasPlayed = localStorage.getItem(STORE.played) === '1';
    } catch (e) {}
  }
  function savePrefs() {
    try {
      localStorage.setItem(STORE.best, String(state.best));
      localStorage.setItem(STORE.bestStage, String(state.bestStage));
      localStorage.setItem(STORE.coins, String(state.coins));
      localStorage.setItem(STORE.played, '1');
    } catch (e) {}
  }

  /* ---------------- 유틸 ---------------- */
  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function boardLeft() {
    let n = 0;
    for (let i = 0; i < state.tiles.length; i++) if (state.tiles[i].where === 'board') n++;
    return n;
  }
  function trayLanded() { return state.tray.filter(function (t) { return !t.landing; }); }

  /* ---------------- 스테이지 설정 ---------------- */
  /* 스테이지 1: 타일 9개 · 냥이 3종 · 1층 → 10~15초에 클리어 */
  function stageConf(stage) {
    return {
      triples: Math.min(12, 2 + stage),
      types: Math.min(ANIMALS.length, 3 + Math.floor((stage - 1) / 2)),
      layers: stage <= 1 ? 1 : stage <= 2 ? 2 : stage <= 4 ? 3 : 4
    };
  }
  function confTotal(conf) { return conf.triples * 3; }

  /* ---------------- 배치 생성 ---------------- */
  function overlapArea(a, b) {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    if (dx >= 1 || dy >= 1) return 0;
    return (1 - dx) * (1 - dy);
  }

  function layerQuotas(total, layers) {
    const w = layers === 1 ? [1]
      : layers === 2 ? [0.60, 0.40]
      : layers === 3 ? [0.46, 0.32, 0.22]
      : [0.38, 0.28, 0.20, 0.14];
    const q = w.map(function (x) { return Math.max(3, Math.round(total * x)); });
    let diff = total - q.reduce(function (a, b) { return a + b; }, 0);
    let guard = 0;
    while (diff !== 0 && guard++ < 500) {
      const i = guard % q.length;
      if (diff > 0) { q[i]++; diff--; }
      else if (q[i] > 3) { q[i]--; diff++; }
    }
    return q;
  }

  function layerPositions(layer, quota, lower) {
    const odd = layer % 2 === 1;
    const off = odd ? 0.5 : 0;
    const maxCols = odd ? 5 : 6;
    const maxRows = odd ? 5 : 6;
    let w = Math.max(2, Math.min(maxCols, Math.round(Math.sqrt(quota * 1.2))));
    let h = Math.min(maxRows, Math.ceil(quota / w));
    let guard = 0;
    while (w * h < quota && w < maxCols && guard++ < 8) {
      w++; h = Math.min(maxRows, Math.ceil(quota / w));
    }
    const startX = off + Math.max(0, (FIELD_W - off - w) / 2);
    const startY = off + Math.max(0, (FIELD_H - off - h) / 2);

    const cand = [];
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) cand.push({ x: startX + c, y: startY + r });
    }
    shuffle(cand);

    let picked = cand;
    if (lower && lower.length) {
      // 위층 타일이 아래층 타일 위에 얹히도록 겹치는 자리를 우선
      const scored = cand.map(function (p) {
        let s = 0;
        for (let i = 0; i < lower.length; i++) if (overlapArea(p, lower[i]) >= OVERLAP_MIN) s++;
        return { p: p, s: s + Math.random() * 0.9 };
      });
      scored.sort(function (a, b) { return b.s - a.s; });
      picked = scored.map(function (o) { return o.p; });
    }
    return picked.slice(0, quota);
  }

  /* 위층 → 아래층 순서 (항상 유효한 제거 순서) */
  function removalOrder(list) {
    const byLayer = list.slice().sort(function (a, b) { return b.layer - a.layer; });
    const out = [];
    let i = 0;
    while (i < byLayer.length) {
      const L = byLayer[i].layer;
      const grp = [];
      while (i < byLayer.length && byLayer[i].layer === L) { grp.push(byLayer[i]); i++; }
      shuffle(grp);
      for (let k = 0; k < grp.length; k++) out.push(grp[k]);
    }
    return out;
  }

  /* 제거 순서상 연속한 3개에 같은 냥이를 배정 → 항상 풀 수 있는 배치 */
  function buildStageTiles(conf) {
    const total = confTotal(conf);
    const quotas = layerQuotas(total, conf.layers);
    const all = [];
    let lower = [];
    for (let L = 0; L < conf.layers; L++) {
      const ps = layerPositions(L, quotas[L], L > 0 ? lower : null);
      for (let i = 0; i < ps.length; i++) {
        all.push({ x: ps[i].x, y: ps[i].y, layer: L });
        lower.push({ x: ps[i].x, y: ps[i].y, layer: L });
      }
    }

    /* 실제로 쓰인 영역에 맞춰 보드 크기를 잡는다 (작은 스테이지는 타일이 큼직하게) */
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x + 1 > maxX) maxX = p.x + 1;
      if (p.y + 1 > maxY) maxY = p.y + 1;
    }
    const edge = 0.18;
    for (let i = 0; i < all.length; i++) {
      all[i].x = all[i].x - minX + edge;
      all[i].y = all[i].y - minY + edge;
    }
    state.field = { w: (maxX - minX) + edge * 2, h: (maxY - minY) + edge * 2 };

    const order = removalOrder(all);
    const types = [];
    for (let i = 0; i < conf.triples; i++) types.push(i % conf.types);
    shuffle(types);

    const tiles = [];
    for (let i = 0; i < order.length; i++) {
      tiles.push({
        id: 't' + i,
        type: types[Math.floor(i / 3)],
        x: order[i].x,
        y: order[i].y,
        layer: order[i].layer,
        where: 'board',
        landing: false,
        el: null
      });
    }
    state.solutionOrder = tiles.map(function (t) { return t.id; });
    return tiles;
  }

  /* ---------------- 보드 그리기 ---------------- */
  function placeTile(t) {
    const u = state.unit;
    const pad = Math.max(1.2, u * 0.035);
    const size = u - pad * 2;
    t.el.style.left = (t.x * u + pad) + 'px';
    t.el.style.top = (t.y * u + pad) + 'px';
    t.el.style.width = size + 'px';
    t.el.style.height = size + 'px';
  }

  function tileFaceHTML(type) {
    const a = ANIMALS[type];
    return '<div class="tt-face"><svg viewBox="0 0 100 100" aria-hidden="true"><use href="#m-' + a.id + '"></use></svg></div>';
  }

  function createTileEl(t) {
    const a = ANIMALS[t.type];
    const el = document.createElement('div');
    el.className = 'tt t-' + a.id;
    el.dataset.id = t.id;
    el.style.zIndex = String(10 + t.layer * 10);
    el.innerHTML = tileFaceHTML(t.type);
    t.el = el;
    boardEl.appendChild(el);
    placeTile(t);
    return el;
  }

  function updateTileFace(t) {
    if (!t.el) return;
    t.el.className = 'tt t-' + ANIMALS[t.type].id;
    t.el.innerHTML = tileFaceHTML(t.type);
  }

  function layout() {
    const wrapW = boardWrap.clientWidth || 330;
    const wrapH = boardWrap.clientHeight || 330;
    const fw = (state.field && state.field.w) || FIELD_W;
    const fh = (state.field && state.field.h) || FIELD_H;
    let unit = Math.min(wrapW / fw, wrapH / fh);
    unit = Math.max(26, Math.floor(unit * 10) / 10);
    state.unit = unit;
    boardEl.style.width = (unit * fw) + 'px';
    boardEl.style.height = (unit * fh) + 'px';
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (t.where === 'board' && t.el) placeTile(t);
    }
  }

  function isFree(t) {
    if (t.where !== 'board') return false;
    for (let i = 0; i < state.tiles.length; i++) {
      const u = state.tiles[i];
      if (u === t || u.where !== 'board') continue;
      if (u.layer > t.layer && overlapArea(t, u) >= OVERLAP_MIN) return false;
    }
    return true;
  }

  function refreshBoard() {
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (t.where !== 'board' || !t.el) continue;
      const free = isFree(t);
      t.free = free;
      t.el.classList.toggle('free', free);
      t.el.classList.toggle('dim', !free);
      t.el.classList.toggle('flying', false);
    }
    updateHud();
  }

  /* ---------------- 바구니 ---------------- */
  function trayInsertIndex(type) {
    for (let i = state.tray.length - 1; i >= 0; i--) {
      if (state.tray[i].type === type) return i + 1;
    }
    return state.tray.length;
  }

  function slotEl(i) { return trayEl.querySelector('.slot[data-slot="' + i + '"]'); }

  function renderTray() {
    trayEl.innerHTML = '';
    for (let i = 0; i < TRAY_MAX; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.slot = String(i);
      const t = state.tray[i];
      if (t) {
        const a = ANIMALS[t.type];
        slot.classList.add('filled', 'face-' + a.id);
        if (t.landing) {
          slot.classList.add('landing');
        } else {
          slot.innerHTML = '<span class="sf"><svg viewBox="0 0 100 100" aria-hidden="true"><use href="#m-' + a.id + '"></use></svg></span>';
        }
      } else {
        slot.classList.add('empty');
      }
      trayEl.appendChild(slot);
    }
    trayEl.classList.toggle('danger', trayLanded().length >= 6);
    renderHold();
    updateItemButtons();
  }

  function renderHold() {
    if (!state.hold.length) {
      holdRow.hidden = true;
      holdSlots.innerHTML = '';
      return;
    }
    holdRow.hidden = false;
    holdSlots.innerHTML = '';
    for (let i = 0; i < HOLD_MAX; i++) {
      const d = document.createElement('div');
      d.className = 'hold-slot';
      const t = state.hold[i];
      if (t) {
        const a = ANIMALS[t.type];
        d.classList.add('occupied');
        d.dataset.hold = String(i);
        d.setAttribute('role', 'button');
        d.setAttribute('aria-label', a.name + ' 다시 담기');
        d.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#m-' + a.id + '"></use></svg>';
      }
      holdSlots.appendChild(d);
    }
  }

  /* ---------------- HUD ---------------- */
  function updateItemButtons() {
    const map = [['undo', 'undoBtn', 'undoCount'], ['hold', 'holdBtn', 'holdCount'], ['shuffle', 'shuffleBtn', 'shuffleCount']];
    for (let i = 0; i < map.length; i++) {
      const key = map[i][0];
      const btn = $(map[i][1]);
      const cnt = $(map[i][2]);
      if (cnt) cnt.textContent = String(state.items[key]);
      if (btn) btn.classList.toggle('depleted', state.items[key] <= 0);
    }
  }

  function updateHud() {
    const left = boardLeft();
    $('stageValue').textContent = String(state.stage);
    $('scoreValue').textContent = String(state.score);
    $('leftValue').textContent = String(left);
    $('coinValue').textContent = String(state.coins);
    const done = state.stageTotal ? (state.stageTotal - left) / state.stageTotal : 0;
    $('progFill').style.width = Math.max(0, Math.min(100, Math.round(done * 100))) + '%';
    updateItemButtons();
  }

  /* ---------------- 효과 ---------------- */
  function burst(cx, cy, count) {
    const host = fxLayer.getBoundingClientRect();
    const x = cx - host.left;
    const y = cy - host.top;
    const colors = ['#FFD84D', '#FFA6C9', '#9BEFCD', '#FFE279', '#B69CF5', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'particle';
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.6;
      const dist = 24 + Math.random() * 52;
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      p.style.setProperty('--pc', colors[i % colors.length]);
      fxLayer.appendChild(p);
      (function (node) { setTimeout(function () { node.remove(); }, 820); })(p);
    }
  }

  function scorePop(cx, cy, text, combo) {
    const host = fxLayer.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'score-pop' + (combo > 1 ? ' combo' : '');
    el.textContent = text;
    el.style.left = (cx - host.left) + 'px';
    el.style.top = (cy - host.top) + 'px';
    fxLayer.appendChild(el);
    setTimeout(function () { el.remove(); }, 1050);
  }

  function showCombo(n) {
    const host = fxLayer.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'combo-banner show';
    el.textContent = n >= 4 ? ('🔥 ' + n + ' COMBO!') : (n + ' COMBO!');
    el.style.left = '50%';
    el.style.top = '24%';
    fxLayer.appendChild(el);
    setTimeout(function () { el.remove(); }, 1150);
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1700);
  }

  /* ---------------- 타일 → 바구니 ---------------- */
  function onBoardTap(e) {
    if (!state.running || state.over || state.clearing) return;
    const el = e.target && e.target.closest ? e.target.closest('.tt') : null;
    if (!el) return;
    const t = state.tiles.find(function (x) { return x.id === el.dataset.id; });
    if (!t || t.where !== 'board') return;
    if (state.tray.length >= TRAY_MAX) return;
    if (!isFree(t)) {
      sound.wrong();
      boardEl.classList.remove('shake');
      void boardEl.offsetWidth;
      boardEl.classList.add('shake');
      return;
    }
    moveTileToTray(t);
  }

  function moveTileToTray(t) {
    const idx = trayInsertIndex(t.type);
    if (state.tray.length >= TRAY_MAX) return;
    t.where = 'tray';
    t.landing = true;
    state.tray.splice(idx, 0, t);
    state.moveLog.push(t);
    renderTray();
    refreshBoard();

    const target = slotEl(idx);
    flyTile(t, target, function () {
      t.landing = false;
      renderTray();
      resolveTray();
    });
    sound.pick();
  }

  function flyTile(t, targetSlot, done) {
    const el = t.el;
    if (!el || !targetSlot) {
      if (el) el.remove();
      if (done) done();
      return;
    }
    const from = el.getBoundingClientRect();
    const to = targetSlot.getBoundingClientRect();
    const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
    const sc = Math.max(0.32, Math.min(1, (to.width * 0.82) / from.width));
    el.classList.add('flying');
    el.style.transition = 'transform .22s cubic-bezier(.25,.9,.3,1)';
    requestAnimationFrame(function () {
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')';
    });
    setTimeout(function () {
      if (el.parentNode) el.remove();
      if (done) done();
    }, 235);
  }

  /* ---------------- 3매치 ---------------- */
  function findTripleType() {
    const count = {};
    const landed = trayLanded();
    for (let i = 0; i < landed.length; i++) {
      const ty = landed[i].type;
      count[ty] = (count[ty] || 0) + 1;
    }
    const keys = Object.keys(count);
    for (let i = 0; i < keys.length; i++) {
      if (count[keys[i]] >= 3) return Number(keys[i]);
    }
    return null;
  }

  function resolveTray() {
    if (state.over || state.clearing) return;

    const type = findTripleType();
    if (type === null) {
      const flying = state.tray.some(function (t) { return t.landing; });
      /* 아직 날아오는 타일이 있으면 판정을 미룬다 (빠른 탭 연타로 억울하게 지지 않게) */
      if (state.tray.length >= TRAY_MAX && !flying) { gameOver(); return; }
      const left = boardLeft();
      if (left === 0 && state.tray.length === 0 && state.hold.length === 0) { stageClear(); return; }
      if (left === 0 && state.tray.length > 0 && !flying) { gameOver(); return; }
      updateHud();
      return;
    }

    const idxs = [];
    for (let i = 0; i < state.tray.length && idxs.length < 3; i++) {
      if (!state.tray[i].landing && state.tray[i].type === type) idxs.push(i);
    }
    const removed = idxs.map(function (i) { return state.tray[i]; });

    state.combo++;
    const mult = 1 + Math.min(5, state.combo - 1) * 0.25;
    const gain = Math.round(90 * mult);
    state.score += gain;

    const r = slotEl(idxs[0]) ? slotEl(idxs[0]).getBoundingClientRect() : null;
    const cx = r ? r.left + r.width / 2 : 0;
    const cy = r ? r.top + r.height / 2 : 0;

    idxs.forEach(function (i) {
      const s = slotEl(i);
      if (s) s.classList.add('pop');
    });
    burst(cx, cy, 14);
    scorePop(cx, cy - 6, '+' + gain, state.combo);
    sound.clear(1, Math.min(6, state.combo));
    if (state.combo >= 2) showCombo(state.combo);

    setTimeout(function () {
      state.tray = state.tray.filter(function (t) { return removed.indexOf(t) < 0; });
      removed.forEach(function (t) { t.where = 'gone'; t.landing = false; });
      renderTray();
      updateHud();
      resolveTray();
    }, 245);
  }

  /* ---------------- 임시칸 ---------------- */
  function pushTrayToHold(n) {
    const count = {};
    trayLanded().forEach(function (t) { count[t.type] = (count[t.type] || 0) + 1; });
    const cands = trayLanded()
      .map(function (t) { return { t: t, c: count[t.type] }; })
      .sort(function (a, b) { return a.c - b.c; });

    const picked = [];
    for (let i = 0; i < cands.length; i++) {
      if (picked.length >= n) break;
      if (state.hold.length + picked.length >= HOLD_MAX) break;
      picked.push(cands[i].t);
    }
    picked.forEach(function (t) {
      const i = state.tray.indexOf(t);
      if (i >= 0) state.tray.splice(i, 1);
      t.where = 'hold';
      t.landing = false;
      state.hold.push(t);
    });
    renderTray();
    refreshBoard();
    return picked.length;
  }

  function onHoldTap(e) {
    if (!state.running || state.over) return;
    const el = e.target && e.target.closest ? e.target.closest('.hold-slot.occupied') : null;
    if (!el) return;
    const i = Number(el.dataset.hold);
    const t = state.hold[i];
    if (!t) return;
    if (state.tray.length >= TRAY_MAX) { toast('바구니가 가득 찼어요'); return; }
    state.hold.splice(i, 1);
    t.where = 'tray';
    t.landing = false;
    const idx = trayInsertIndex(t.type);
    state.tray.splice(idx, 0, t);
    renderTray();
    sound.pick();
    resolveTray();
  }

  /* ---------------- 아이템 ---------------- */
  var ITEM_NAME = { undo: '되돌리기', hold: '3칸 빼기', shuffle: '섞기' };

  function offerAdFor(kind) {
    openRewardAd('🎬 광고 보고 ' + (ITEM_NAME[kind] || '아이템') + ' 충전', function () {
      state.items[kind] += 2;
      updateHud();
      toast(ITEM_NAME[kind] + ' 2개 충전!');
    });
  }

  function useUndo() {
    if (!state.running || state.over || state.clearing) return;
    if (state.items.undo <= 0) { offerAdFor('undo'); return; }
    let idx = -1;
    for (let i = state.tray.length - 1; i >= 0; i--) {
      if (!state.tray[i].landing && state.tray[i].where === 'tray') { idx = i; break; }
    }
    if (idx < 0) { toast('되돌릴 타일이 없어요'); return; }
    const t = state.tray[idx];
    state.tray.splice(idx, 1);
    t.where = 'board';
    t.landing = false;
    createTileEl(t);
    state.items.undo--;
    renderTray();
    refreshBoard();
    layout();
    sound.item();
    toast('한 개 되돌렸어요');
  }

  function useHoldItem() {
    if (!state.running || state.over || state.clearing) return;
    if (state.items.hold <= 0) { offerAdFor('hold'); return; }
    if (trayLanded().length === 0) { toast('바구니가 비어 있어요'); return; }
    if (state.hold.length >= HOLD_MAX) { toast('임시칸이 가득 찼어요'); return; }
    const moved = pushTrayToHold(HOLD_MAX);
    if (!moved) { toast('옮길 타일이 없어요'); return; }
    state.items.hold--;
    updateHud();
    sound.item();
    toast(moved + '개를 임시칸으로 옮겼어요');
  }

  function useShuffle() {
    if (!state.running || state.over || state.clearing) return;
    if (state.items.shuffle <= 0) { offerAdFor('shuffle'); return; }
    const boardTiles = state.tiles.filter(function (t) { return t.where === 'board'; });
    if (boardTiles.length < 2) { toast('섞을 타일이 없어요'); return; }

    const count = {};
    boardTiles.forEach(function (t) { count[t.type] = (count[t.type] || 0) + 1; });
    const seq = [];
    Object.keys(count).map(Number).sort(function (a, b) { return count[b] - count[a]; })
      .forEach(function (ty) {
        for (let i = 0; i < count[ty]; i++) seq.push(ty);
      });

    const order = removalOrder(boardTiles);
    order.forEach(function (t, i) { t.type = seq[i]; });
    boardTiles.forEach(updateTileFace);

    state.items.shuffle--;
    refreshBoard();
    updateHud();
    sound.item();
    toast('타일을 섞었어요');
  }

  /* ---------------- 리워드 광고 ---------------- */
  var adCtx = null;

  function openRewardAd(title, onGrant) {
    const modal = $('adModal');
    $('adTitle').textContent = title;
    $('adEmoji').textContent = '🎬';
    $('adCount').textContent = '3';
    $('adBarFill').style.transition = 'none';
    $('adBarFill').style.width = '0%';
    $('adClaimBtn').disabled = true;
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    adCtx = { onGrant: onGrant, timer: null };

    const secs = (window.NyangAds && NyangAds.rewardSeconds) ? NyangAds.rewardSeconds() : 3;
    if (window.NyangAds && NyangAds.showRewarded) {
      NyangAds.showRewarded({ onStart: function () { startAdCountdown(secs); } });
    } else {
      startAdCountdown(secs);
    }
  }

  function startAdCountdown(secs) {
    if (!adCtx) return;
    let left = secs;
    $('adCount').textContent = String(left);
    const bar = $('adBarFill');
    requestAnimationFrame(function () {
      bar.style.transition = 'width ' + secs + 's linear';
      bar.style.width = '100%';
    });
    clearInterval(adCtx.timer);
    adCtx.timer = setInterval(function () {
      left--;
      if (left <= 0) {
        clearInterval(adCtx.timer);
        adCtx.timer = null;
        $('adCount').textContent = '✓';
        $('adClaimBtn').disabled = false;
        return;
      }
      $('adCount').textContent = String(left);
    }, 1000);
  }

  function closeAd() {
    if (adCtx && adCtx.timer) clearInterval(adCtx.timer);
    adCtx = null;
    $('adModal').classList.remove('show');
    $('adModal').setAttribute('aria-hidden', 'true');
  }

  /* ---------------- 스테이지 / 게임오버 ---------------- */
  function hideScreens() {
    ['introScreen', 'clearScreen', 'gameOverScreen'].forEach(function (id) {
      const el = $(id);
      el.classList.remove('show');
      el.setAttribute('aria-hidden', 'true');
    });
  }

  function startStage(stage) {
    state.stage = stage;
    state.combo = 0;
    state.tray = [];
    state.hold = [];
    state.moveLog = [];
    state.over = false;
    state.clearing = false;
    state.reviveUsed = false;
    state.items = { undo: 3, hold: 2, shuffle: 2 };
    state.conf = stageConf(stage);
    state.stageTotal = confTotal(state.conf);
    state.stageStartScore = state.score;
    state.tiles = buildStageTiles(state.conf);

    boardEl.innerHTML = '';
    for (let i = 0; i < state.tiles.length; i++) createTileEl(state.tiles[i]);

    hideScreens();
    layout();
    refreshBoard();
    renderTray();
    updateHud();
    state.running = true;

    if (stage === 1 && !state.hasPlayed) {
      toast('열린 타일을 톡! 눌러보세요');
      state.hasPlayed = true;
      savePrefs();
    }
  }

  function startRun() {
    state.score = 0;
    state.combo = 0;
    state.coins = state.coins || 0;
    startStage(1);
    sound.tap();
  }

  function stageClear() {
    if (state.clearing) return;
    state.clearing = true;
    state.running = false;

    const bonus = 10 + state.stage * 2;
    state.score += 200 + state.stage * 50;
    state.coins += bonus;
    if (state.stage + 1 > state.bestStage) state.bestStage = state.stage + 1;
    if (state.score > state.best) state.best = state.score;
    savePrefs();

    $('clearStage').textContent = String(state.stage);
    $('clearScore').textContent = String(state.score);
    $('clearCoins').textContent = '+' + bonus;
    $('clearSub').textContent = state.stage + '단계 냥이 타일을 다 치웠어요';
    const el = $('clearScreen');
    el.classList.add('show');
    el.setAttribute('aria-hidden', 'false');
    sound.fever();
    sound.reward();
  }

  function gameOver() {
    if (state.over) return;
    state.over = true;
    state.running = false;
    state.combo = 0;
    if (state.score > state.best) state.best = state.score;
    savePrefs();
    sound.gameover();

    $('finalScore').textContent = String(state.score);
    $('overStage').textContent = String(state.stage);
    $('finalBest').textContent = '최고 점수 ' + state.best;
    $('continueBtn').disabled = state.reviveUsed;
    $('continueNote').textContent = state.reviveUsed
      ? '부활은 스테이지당 1번이에요'
      : '부활하면 바구니 3칸을 임시칸으로 옮겨드려요';
    const el = $('gameOverScreen');
    el.classList.add('show');
    el.setAttribute('aria-hidden', 'false');
  }

  function revive() {
    if (state.reviveUsed) return;
    openRewardAd('🎬 광고 보고 부활하기', function () {
      state.reviveUsed = true;
      state.over = false;
      $('gameOverScreen').classList.remove('show');
      $('gameOverScreen').setAttribute('aria-hidden', 'true');
      pushTrayToHold(HOLD_MAX);
      state.running = true;
      renderTray();
      refreshBoard();
      updateHud();
      sound.reward();
      toast('살아났어요! 임시칸 타일을 눌러 다시 담아요');
      resolveTray();
    });
  }

  /* ---------------- 인트로 / 도움말 ---------------- */
  function refreshIntro() {
    $('introBest').textContent = String(state.bestStage);
    $('introCoin').textContent = String(state.coins);
  }

  function goHome() {
    state.running = false;
    state.over = false;
    state.clearing = false;
    hideScreens();
    refreshIntro();
    const el = $('introScreen');
    el.classList.add('show');
    el.setAttribute('aria-hidden', 'false');
  }

  /* ---------------- 이벤트 ---------------- */
  boardEl.addEventListener('pointerdown', onBoardTap);
  holdSlots.addEventListener('pointerdown', onHoldTap);

  $('playBtn').addEventListener('click', function () { startRun(); });
  $('nextBtn').addEventListener('click', function () { startStage(state.stage + 1); });
  $('clearHomeBtn').addEventListener('click', goHome);
  $('retryBtn').addEventListener('click', function () {
    state.score = state.stageStartScore;
    startStage(state.stage);
  });
  $('homeBtn').addEventListener('click', goHome);
  $('continueBtn').addEventListener('click', revive);
  $('undoBtn').addEventListener('click', useUndo);
  $('holdBtn').addEventListener('click', useHoldItem);
  $('shuffleBtn').addEventListener('click', useShuffle);

  $('helpBtn').addEventListener('click', function () {
    const m = $('helpModal');
    m.classList.add('show');
    m.setAttribute('aria-hidden', 'false');
  });
  $('helpCloseBtn').addEventListener('click', function () {
    const m = $('helpModal');
    m.classList.remove('show');
    m.setAttribute('aria-hidden', 'true');
  });

  $('adClaimBtn').addEventListener('click', function () {
    const fn = adCtx && adCtx.onGrant;
    const btn = $('adClaimBtn');
    if (btn.disabled) return;
    closeAd();
    sound.reward();
    if (fn) fn();
  });
  $('adCloseBtn').addEventListener('click', closeAd);

  $('soundBtn').addEventListener('click', function () {
    const muted = sound.toggle();
    $('soundIcon').textContent = muted ? '🔇' : '🔊';
    $('soundBtn').classList.toggle('off', muted);
    $('soundBtn').setAttribute('aria-pressed', muted ? 'false' : 'true');
  });

  ['pointerdown', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, function once() {
      sound.unlock();
      window.removeEventListener(ev, once);
    }, { passive: true });
  });

  window.addEventListener('resize', function () { layout(); });
  if (window.ResizeObserver) {
    try { new ResizeObserver(function () { layout(); }).observe(boardWrap); } catch (e) {}
  }

  /* ---------------- 시작 ---------------- */
  function boot() {
    buildSprite();
    loadPrefs();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    state.bestStage = Math.max(state.bestStage, 1);
    refreshIntro();
    $('soundIcon').textContent = sound.isMuted() ? '🔇' : '🔊';
    $('soundBtn').classList.toggle('off', sound.isMuted());
    $('soundBtn').setAttribute('aria-pressed', sound.isMuted() ? 'false' : 'true');
    if (window.NyangAds && NyangAds.mountBanner) NyangAds.mountBanner($('adBanner'));
    updateHud();
    const el = $('introScreen');
    el.classList.add('show');
    el.setAttribute('aria-hidden', 'false');
    setTimeout(layout, 60);
  }

  document.addEventListener('DOMContentLoaded', boot);

  /* ---------------- 검증용 API ---------------- */
  window.NyangTile = {
    get state() { return state; },
    stageConf: stageConf,
    confTotal: confTotal,
    isFree: isFree,
    boardLeft: boardLeft,
    freeIds: function () {
      return state.tiles.filter(function (t) { return t.where === 'board' && isFree(t); })
        .map(function (t) { return t.id; });
    },
    tileCenter: function (id) {
      const t = state.tiles.find(function (x) { return x.id === id; });
      if (!t || !t.el) return null;
      const r = t.el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
    },
    slotCenter: function (i) {
      const s = slotEl(i);
      if (!s) return null;
      const r = s.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    nextSolutionTap: function () {
      for (let i = 0; i < state.solutionOrder.length; i++) {
        const id = state.solutionOrder[i];
        const t = state.tiles.find(function (x) { return x.id === id; });
        if (t && t.where === 'board' && isFree(t)) return id;
      }
      return null;
    },
    startStage: startStage,
    startRun: startRun,
    useUndo: useUndo,
    useHoldItem: useHoldItem,
    useShuffle: useShuffle,
    revive: revive,
    goHome: goHome
  };
})();
