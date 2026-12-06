/* 篆刻生成 · 离线缓存 Service Worker
 *
 * 同一个文件放在应用根目录（sw.js）或 assets/ 目录下都能工作：
 * 它按自身所在位置推导出应用根目录，再预缓存全部文件。
 * 首次联网打开页面并注册成功后，HTML、清单、图标、12 个字体、
 * 20 张背景图全部进入缓存；之后断网打开（包括 iPhone 主屏幕图标）
 * 直接由缓存响应，不再需要联网。
 */
'use strict';

var VERSION = 'zk-shell-v3';
var FONT_KEYS = ['csj-xyz', 'csj-cyz', 'whz-yz', 'jd-ffz', 'mn-ffz', 'hk-tky',
  'hk-kkz', 'zy-jdyz', 'csj-cgy', 'yw-xs', 'wzm-xs', 'csj-xxs'];
var BG_KEYS = ['su', 'shan', 'zhu', 'he', 'mei', 'zhou'];
var FRAME_KEYS = ['ruyi', 'huiwen', 'chuangge', 'mei'];

/* 本文件可能位于 <root>/sw.js 或 <root>/assets/sw.js，据此推导应用根目录 */
var scriptUrl = self.location.href;
var ROOT = scriptUrl.slice(0, scriptUrl.length -
  (scriptUrl.endsWith('/assets/sw.js') ? 'assets/sw.js'.length : 'sw.js'.length));

function assetList() {
  var list = ['', 'index.html',
    'assets/manifest.webmanifest',
    'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png'];
  FONT_KEYS.forEach(function (k) { list.push('assets/fonts/' + k + '.woff2'); });
  BG_KEYS.forEach(function (k) {
    list.push('assets/bg/' + k + '.jpg');
    list.push('assets/bg/' + k + '-thumb.jpg');
  });
  FRAME_KEYS.forEach(function (k) {
    list.push('assets/bg/frame-' + k + '.webp');
    list.push('assets/bg/frame-' + k + '-thumb.jpg');
  });
  return list;
}

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSION).then(function (cache) {
      /* 逐个加入：单个文件失败不拖垮整批缓存 */
      return Promise.all(assetList().map(function (p) {
        return cache.add(ROOT + p).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        /* 只清理旧版 shell 缓存；页面自用的 zk-fonts-1 / zk-bg-1 保留 */
        if (k !== VERSION && k.indexOf('zk-shell-') === 0) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; /* 跨域请求不拦截 */

  /* 页面导航：优先缓存里的 index.html，断网也能打开 */
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.match(ROOT + 'index.html', { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(VERSION).then(function (c) {
              c.put(ROOT + 'index.html', copy);
            }).catch(function () {});
          }
          return res;
        }).catch(function () {
          return caches.match(ROOT, { ignoreSearch: true });
        });
      })
    );
    return;
  }

  /* 其余同源资源（字体、背景图、图标、清单）：缓存优先，未命中再联网并回填 */
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && url.href.indexOf(ROOT) === 0) {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      });
    })
  );
});
