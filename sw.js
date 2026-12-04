/* =========================================================
   🐱 냥냥 타워 팝! — sw.js (오프라인 캐시)
   게임 한 판은 비행기 모드에서도 돌아가도록 앱 셸을 캐시합니다.
   새 버전을 배포할 때는 CACHE_VERSION 숫자를 올려주세요.
   ========================================================= */
const CACHE_VERSION = 'nyang-block-pop-v4.1.0';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=4.1.0',
  './game.js?v=4.1.0',
  './sound.js',
  './ads-config.js',
  './manifest.json',
  './assets/mascot-sm.jpg',
  './assets/mascot.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // 광고 스크립트 등 외부 도메인은 네트워크 우선
  if (new URL(req.url).origin !== self.location.origin) return;

  // 화면(index.html) 요청은 네트워크 우선 → 새 버전이 바로 뜬다. 오프라인일 때만 캐시.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) {
        // 백그라운드 갱신
        fetch(req).then((res) => {
          if (res && res.ok) caches.open(CACHE_VERSION).then((c) => c.put(req, res.clone()));
        }).catch(() => {});
        return hit;
      }
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
