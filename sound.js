/* =========================================================
   🔊 냥냥 블록 팝! — sound.js
   외부 mp3 없이 Web Audio API 신디사이저로 만드는 게임 사운드.
   iOS Safari 정책: 첫 터치/클릭에서 AudioContext.resume() 을 호출해야 소리가 난다.
   ========================================================= */
(function (global) {
  'use strict';

  const MUTE_KEY = 'nyang.muted.v1';

  let ctx = null;
  let master = null;
  let comp = null;
  let noiseBuf = null;
  let muted = false;
  let unlocked = false;

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) {}

  const NOTE = {
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
    C6: 1046.50, D6: 1174.66, E6: 1318.51, F6: 1396.91, G6: 1567.98, A6: 1760.00,
    C7: 2093.00
  };
  // 경쾌한 실로폰/벨 음계 (도-레-미-파-솔-라-시-도 ...)
  const SCALE = [NOTE.C5, NOTE.D5, NOTE.E5, NOTE.F5, NOTE.G5, NOTE.A5, NOTE.B5, NOTE.C6, NOTE.D6, NOTE.E6, NOTE.F6, NOTE.G6];

  function now() { return ctx ? ctx.currentTime : 0; }

  function init() {
    if (ctx) return;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 8;
    comp.attack.value = 0.003;
    comp.release.value = 0.22;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;

    master.connect(comp);
    comp.connect(ctx.destination);

    // 노이즈 버퍼 (타격/폭발용)
    const len = Math.floor(ctx.sampleRate * 0.6);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }

  /** 첫 사용자 제스처에서 반드시 호출 */
  function unlock() {
    init();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    if (!unlocked) {
      unlocked = true;
      // iOS: 무음 상태에서도 열리도록 아주 작은 무음을 한 번 재생
      try {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        g.gain.value = 0.0001;
        o.connect(g); g.connect(master);
        o.start(); o.stop(ctx.currentTime + 0.02);
      } catch (e) {}
    }
  }

  function envelope(gainNode, t0, peak, attack, decay, hold) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.linearRampToValueAtTime(peak, t0 + attack);
    if (hold) g.setValueAtTime(peak, t0 + attack + hold);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + (hold || 0) + decay);
  }

  /** 기본 톤 */
  function tone(opt) {
    if (!ctx || muted) return;
    const t0 = (opt.at != null ? opt.at : now()) + (opt.delay || 0);
    const dur = opt.dur || 0.15;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(opt.freq, t0);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t0 + dur);
    if (opt.detune) o.detune.value = opt.detune;
    envelope(g, t0, opt.gain != null ? opt.gain : 0.18, opt.attack || 0.006, opt.decay || dur);
    o.connect(g);
    g.connect(opt.pan != null && ctx.createStereoPanner ? (function () {
      const p = ctx.createStereoPanner(); p.pan.value = opt.pan; g.connect(p); return p;
    })() : master);
    o.start(t0);
    o.stop(t0 + dur + 0.06);
  }

  /** 벨/실로폰: 배음 3개를 얹어 맑은 소리 */
  function bell(freq, at, gain, dur) {
    if (!ctx || muted) return;
    const parts = [[1, 1], [2.01, 0.42], [3.02, 0.18], [4.2, 0.08]];
    const d = dur || 0.5;
    parts.forEach(function (p, i) {
      tone({
        freq: freq * p[0], at: at, gain: (gain || 0.16) * p[1],
        type: 'sine', dur: d * (1 - i * 0.12), attack: 0.004, decay: d * (1 - i * 0.12)
      });
    });
  }

  /** 숏 노이즈 (톡/뽁 질감) */
  function noise(opt) {
    if (!ctx || muted || !noiseBuf) return;
    const t0 = (opt.at != null ? opt.at : now()) + (opt.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = opt.filter || 'bandpass';
    bp.frequency.setValueAtTime(opt.freq || 1800, t0);
    if (opt.to) bp.frequency.exponentialRampToValueAtTime(Math.max(60, opt.to), t0 + (opt.dur || 0.08));
    bp.Q.value = opt.q || 1.1;
    const g = ctx.createGain();
    envelope(g, t0, opt.gain != null ? opt.gain : 0.12, 0.002, opt.dur || 0.08);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0);
    src.stop(t0 + (opt.dur || 0.08) + 0.05);
  }

  /* ---------------- 게임 사운드 ---------------- */
  const api = {
    unlock: unlock,
    isMuted: function () { return muted; },

    setMuted: function (v) {
      muted = !!v;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      if (master && ctx) {
        master.gain.cancelScheduledValues(now());
        master.gain.setTargetAtTime(muted ? 0 : 0.85, now(), 0.02);
      }
      return muted;
    },

    toggle: function () { return api.setMuted(!muted); },

    /** 조각 집기: 톡 */
    pick: function () {
      if (!ctx) return;
      tone({ freq: 1180, to: 1560, dur: 0.055, gain: 0.10, type: 'sine' });
      noise({ freq: 2600, to: 3800, dur: 0.03, gain: 0.05, q: 2 });
    },

    /** 블록 놓기: 뽁! */
    place: function () {
      if (!ctx) return;
      tone({ freq: 520, to: 170, dur: 0.12, gain: 0.2, type: 'triangle' });
      tone({ freq: 880, to: 440, dur: 0.06, gain: 0.07, type: 'sine' });
      noise({ freq: 900, to: 220, dur: 0.07, gain: 0.09, q: 0.9 });
    },

    /** 놓을 수 없음 */
    wrong: function () {
      if (!ctx) return;
      tone({ freq: 220, to: 160, dur: 0.13, gain: 0.14, type: 'square' });
      tone({ freq: 180, to: 130, dur: 0.16, gain: 0.09, type: 'sawtooth', delay: 0.05 });
    },

    /** 선택/탭 UI */
    tap: function () {
      if (!ctx) return;
      tone({ freq: 900, dur: 0.04, gain: 0.07, type: 'sine' });
    },

    /** 줄 클리어: 콤보가 올라갈수록 음계가 올라가는 실로폰 */
    clear: function (lines, combo) {
      if (!ctx) return;
      const n = Math.min(SCALE.length, 3 + lines * 2 + Math.max(0, (combo || 1) - 1));
      const start = Math.min(4, Math.max(0, (combo || 1) - 1)) * 0 + Math.min(6, (combo || 1) - 1);
      const t0 = now();
      for (let i = 0; i < n; i++) {
        const f = SCALE[Math.min(SCALE.length - 1, start + i)];
        bell(f, t0, 0.14 - i * 0.006, 0.45);
      }
      // 마무리 화음
      tone({ freq: SCALE[Math.min(SCALE.length - 1, start + n - 1)], at: t0 + n * 0.055, gain: 0.1, dur: 0.5, type: 'sine' });
      tone({ freq: SCALE[Math.min(SCALE.length - 1, start + n - 1)] * 1.5, at: t0 + n * 0.055, gain: 0.06, dur: 0.5, type: 'sine' });
      noise({ freq: 5200, to: 900, dur: 0.3, gain: 0.05, q: 0.7, delay: 0.01 });
    },

    /** 피버 */
    fever: function () {
      if (!ctx) return;
      const t0 = now();
      [NOTE.C6, NOTE.E6, NOTE.G6, NOTE.C7].forEach(function (f, i) {
        bell(f, t0 + i * 0.07, 0.16, 0.6);
      });
      tone({ freq: 120, to: 320, dur: 0.4, gain: 0.1, type: 'sawtooth' });
      noise({ freq: 3000, to: 7000, dur: 0.45, gain: 0.06 });
    },

    /** 폭탄 */
    bomb: function () {
      if (!ctx) return;
      const t0 = now();
      tone({ freq: 180, to: 40, dur: 0.42, gain: 0.3, type: 'sawtooth' });
      noise({ freq: 1400, to: 120, dur: 0.45, gain: 0.24, q: 0.6 });
      bell(NOTE.C5, t0 + 0.06, 0.1, 0.5);
      bell(NOTE.G5, t0 + 0.12, 0.09, 0.5);
    },

    /** 아이템 획득 */
    item: function () {
      if (!ctx) return;
      const t0 = now();
      [NOTE.E5, NOTE.G5, NOTE.C6].forEach(function (f, i) { bell(f, t0 + i * 0.06, 0.13, 0.4); });
    },

    /** 보상/광고 완료 */
    reward: function () {
      if (!ctx) return;
      const t0 = now();
      [NOTE.G5, NOTE.C6, NOTE.E6, NOTE.G6].forEach(function (f, i) { bell(f, t0 + i * 0.08, 0.14, 0.55); });
    },

    /** 하트 감소: 뽕 하고 내려가는 아쉬운 소리 */
    hurt: function () {
      if (!ctx) return;
      const t0 = now();
      tone({ freq: 760, to: 300, dur: 0.18, gain: 0.16, type: 'triangle' });
      tone({ freq: 500, to: 190, dur: 0.24, gain: 0.10, type: 'sine', delay: 0.05 });
      noise({ freq: 1300, to: 260, dur: 0.16, gain: 0.07, q: 1.2 });
      bell(NOTE.C5 * 0.75, t0 + 0.14, 0.06, 0.4);
    },

    /** 하트 소진: 하트가 깨지는 소리 */
    heartbreak: function () {
      if (!ctx) return;
      const t0 = now();
      [NOTE.E5, NOTE.D5, NOTE.B4, NOTE.A4].forEach(function (f, i) {
        tone({ freq: f, to: f * 0.62, at: t0 + i * 0.07, dur: 0.2, gain: 0.13, type: 'triangle' });
      });
      noise({ freq: 3600, to: 420, dur: 0.34, gain: 0.12, q: 0.8 });
    },

    /** 게임오버 */
    gameover: function () {
      if (!ctx) return;
      const t0 = now();
      [NOTE.G4, NOTE.E4, NOTE.C4, NOTE.A4 * 0.75].forEach(function (f, i) {
        tone({ freq: f, at: t0 + i * 0.16, dur: 0.32, gain: 0.14, type: 'triangle' });
        tone({ freq: f * 0.5, at: t0 + i * 0.16, dur: 0.34, gain: 0.06, type: 'sine' });
      });
      noise({ freq: 300, to: 80, dur: 0.5, gain: 0.05, delay: 0.5 });
    },

    /** 냥이 낙하: 통통 떨어지는 소리 */
    drop: function () {
      if (!ctx) return;
      tone({ freq: 640, to: 300, dur: 0.09, gain: 0.09, type: 'sine' });
      noise({ freq: 1500, to: 500, dur: 0.06, gain: 0.05, q: 1.4, delay: 0.02 });
    },

    /** 합체 진화: 단계가 높을수록 음이 올라간다 */
    merge: function (level) {
      if (!ctx) return;
      const lv = Math.max(1, Math.min(9, level || 1));
      const idx = Math.min(SCALE.length - 1, (lv - 1) * 1.1 + 2);
      const f = SCALE[Math.round(idx)];
      const t0 = now();
      bell(f, t0, 0.15, 0.45);
      bell(f * 1.5, t0 + 0.05, 0.10, 0.4);
      tone({ freq: f * 2, at: t0 + 0.02, dur: 0.18, gain: 0.06, type: 'sine' });
      noise({ freq: 3200, to: 1200, dur: 0.12, gain: 0.045, q: 1.2 });
    },

    /** 아이템 진화 */
    evolve: function () {
      if (!ctx) return;
      const t0 = now();
      [NOTE.E5, NOTE.G5, NOTE.B5, NOTE.E6].forEach(function (f, i) { bell(f, t0 + i * 0.05, 0.12, 0.4); });
      noise({ freq: 4000, to: 8000, dur: 0.28, gain: 0.05 });
    },

    /** 뿅망치 */
    hammer: function () {
      if (!ctx) return;
      tone({ freq: 900, to: 120, dur: 0.14, gain: 0.22, type: 'square' });
      noise({ freq: 2200, to: 200, dur: 0.16, gain: 0.16, q: 0.8 });
      bell(NOTE.C6, now() + 0.03, 0.08, 0.3);
    },

    /** 상자 흔들기 */
    shake: function () {
      if (!ctx) return;
      const t0 = now();
      for (let i = 0; i < 4; i++) {
        tone({ freq: 260 + i * 40, to: 130, dur: 0.1, gain: 0.07, type: 'triangle', at: t0 + i * 0.07 });
        noise({ freq: 700, to: 250, dur: 0.1, gain: 0.06, q: 1.6, at: t0 + i * 0.07 });
      }
    },

    /** 데드라인 경고 */
    warn: function () {
      if (!ctx) return;
      const t0 = now();
      tone({ freq: 620, dur: 0.09, gain: 0.1, type: 'triangle', at: t0 });
      tone({ freq: 500, dur: 0.12, gain: 0.09, type: 'triangle', at: t0 + 0.13 });
    },

    /** 대왕 팝 */
    king: function () {
      if (!ctx) return;
      const t0 = now();
      [NOTE.C6, NOTE.E6, NOTE.G6, NOTE.C7, NOTE.G6, NOTE.C7].forEach(function (f, i) {
        bell(f, t0 + i * 0.075, 0.17, 0.7);
      });
      noise({ freq: 5200, to: 700, dur: 0.55, gain: 0.08, q: 0.6 });
      tone({ freq: 110, to: 330, dur: 0.5, gain: 0.09, type: 'sawtooth' });
    },

    /** 카운트다운 틱 */
    tick: function (pitch) {
      if (!ctx) return;
      tone({ freq: pitch || 700, dur: 0.06, gain: 0.09, type: 'sine' });
    }
  };

  global.NyangSound = api;

  // 어떤 제스처든 처음 한 번은 오디오 잠금 해제
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    global.addEventListener(ev, function once() {
      unlock();
      global.removeEventListener(ev, once);
    }, { passive: true });
  });

})(window);
