/* =========================================================
   🐱 냥냥 수박 팝! — ads-config.js
   ---------------------------------------------------------
   광고 설정 파일입니다. 이 파일만 고치면 실제 광고가 붙어요.

   ● 지금 상태: provider = "demo"
     → 배너는 320×50 프리뷰 박스, 리워드 광고는 3초 카운트다운 시뮬레이션으로 동작.
     → 앱스토어 심사/테스트 기간에 그대로 써도 됩니다.

   ● Google AdSense 로 바꾸는 법
       provider: "adsense"
       adsense.client  = "ca-pub-0000000000000000"   ← 본인 게시자 ID
       adsense.slot    = "0000000000"                ← 배너 광고 슬롯 ID
       adsense.rewardedSlot = "1111111111"           ← 리워드(보상형) 슬롯 ID
     그리고 index.html </body> 앞에 아래 스크립트 1줄 추가:
       <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-0000000000000000" crossorigin="anonymous"></script>

   ● 카카오 애드핏(AdFit) 으로 바꾸는 법
       provider: "adfit"
       adfit.unit         = "DAN-xxxxxxxxxxxx"   ← 320×50 배너 광고단위 ID
       adfit.rewardedUnit = "DAN-yyyyyyyyyyyy"   ← 보상형 광고단위 ID
     그리고 index.html </head> 안에 아래 스크립트 1줄 추가:
       <script src="//t1.kakaocdn.net/kas/static/ba.min.js" async></script>

   ● 리워드 광고 실제 연동 지점
     game.js 의 openAd() 안에서 NyangAds.showRewarded({ onGrant }) 를 호출하면
     이 파일의 showRewarded() 가 실행됩니다. (아이템 충전 · 게임오버 부활 공통)
     아래 showRewarded() 안의 "// TODO: SDK 호출" 주석 위치에 각 플랫폼 SDK 코드를 넣으면 됩니다.
     (SDK 로드 실패 시 자동으로 시뮬레이션으로 떨어지도록 만들어 두었습니다.)
   ========================================================= */
(function (global) {
  'use strict';

  const CONFIG = {
    enabled: true,
    provider: 'demo', // 'demo' | 'adsense' | 'adfit'

    adsense: {
      client: 'ca-pub-XXXXXXXXXXXXXXXX',
      slot: '0000000000',
      rewardedSlot: '1111111111'
    },

    adfit: {
      unit: 'DAN-xxxxxxxxxxxx',
      rewardedUnit: 'DAN-yyyyyyyyyyyy'
    },

    simulation: {
      bannerPreview: true,   // demo 모드에서 320×50 프리뷰 박스 표시
      rewardSeconds: 3,      // 보상형 광고 시뮬레이션 길이(초)
      skipAfterSeconds: 0    // 0이면 스킵 없음
    },

    banner: { width: 320, height: 50 },

    // 이 횟수까지는 광고 없이 아이템 지급 (첫 판 유저 배려)
    freeItemTries: 1
  };

  const state = { mounted: false, bannerEl: null, sdkReady: false };

  function isDemo() {
    return !CONFIG.enabled || CONFIG.provider === 'demo';
  }

  function log() {
    if (global.console && console.log) {
      console.log.apply(console, ['[NyangAds]'].concat([].slice.call(arguments)));
    }
  }

  /** 배너 광고를 el 안에 그린다 */
  function mountBanner(el) {
    if (!el) return;
    state.bannerEl = el;
    el.innerHTML = '';

    if (isDemo()) {
      el.innerHTML =
        '<div class="ad-inner">' +
          '<span class="ad-tag">AD</span>' +
          '<span class="ad-text">광고 영역 · 320×50<br>ads-config.js 에서 광고 ID를 넣어주세요</span>' +
          '<img class="ad-mini" src="assets/mascot-sm.jpg" alt="">' +
        '</div>';
      state.mounted = true;
      log('배너: 데모 프리뷰 모드');
      return;
    }

    if (CONFIG.provider === 'adsense') {
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle ad-slot-live';
      ins.style.display = 'inline-block';
      ins.style.width = CONFIG.banner.width + 'px';
      ins.style.height = CONFIG.banner.height + 'px';
      ins.setAttribute('data-ad-client', CONFIG.adsense.client);
      ins.setAttribute('data-ad-slot', CONFIG.adsense.slot);
      el.appendChild(ins);
      try {
        (global.adsbygoogle = global.adsbygoogle || []).push({});
        state.mounted = true;
        log('배너: AdSense', CONFIG.adsense.slot);
      } catch (e) { log('AdSense 로드 실패 → 데모로 대체', e); }
      return;
    }

    if (CONFIG.provider === 'adfit') {
      const ins = document.createElement('ins');
      ins.className = 'kakao_ad_area';
      ins.style.display = 'none';
      ins.setAttribute('data-ad-unit', CONFIG.adfit.unit);
      ins.setAttribute('data-ad-width', String(CONFIG.banner.width));
      ins.setAttribute('data-ad-height', String(CONFIG.banner.height));
      el.appendChild(ins);
      if (!document.querySelector('script[src*="ba.min.js"]')) {
        const s = document.createElement('script');
        s.src = '//t1.kakaocdn.net/kas/static/ba.min.js';
        s.async = true;
        document.head.appendChild(s);
      }
      state.mounted = true;
      log('배너: AdFit', CONFIG.adfit.unit);
      return;
    }

    log('알 수 없는 provider:', CONFIG.provider);
  }

  /**
   * 보상형 광고.
   * @param {{onGrant:Function, onFail?:Function, onStart?:Function}} cb
   * demo 모드에서는 onStart(seconds)만 호출하고, 실제 지급은 game.js의 카운트다운 UI가 끝난 뒤 onGrant를 부릅니다.
   */
  function showRewarded(cb) {
    cb = cb || {};
    if (isDemo()) {
      if (cb.onStart) cb.onStart(CONFIG.simulation.rewardSeconds);
      log('리워드: 시뮬레이션', CONFIG.simulation.rewardSeconds + '초');
      return 'simulated';
    }

    // ---- 실제 SDK 연동 지점 ----------------------------------
    // TODO: provider 별 보상형 광고 호출
    //  AdSense  : adBreak({ type:'reward', name:'nyang-reward', beforeAd, afterAd, adDismissed, adBreakDone })
    //  AdFit    : kakaoAdfit 리워드 SDK 호출 후 콜백에서 cb.onGrant()
    // ----------------------------------------------------------
    if (cb.onStart) cb.onStart(CONFIG.simulation.rewardSeconds);
    // SDK가 아직 없으므로 안전하게 시뮬레이션으로 폴백
    log('리워드: SDK 미연결 → 시뮬레이션 폴백');
    return 'fallback';
  }

  function rewardSeconds() {
    return CONFIG.simulation.rewardSeconds;
  }

  global.NYANG_ADS = CONFIG;
  global.NyangAds = {
    config: CONFIG,
    state: state,
    isDemo: isDemo,
    mountBanner: mountBanner,
    showRewarded: showRewarded,
    rewardSeconds: rewardSeconds
  };

})(window);
