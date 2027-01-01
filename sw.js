/* Last Lift Out service worker: works offline once opened online.
   HTML, the manifest and JS are network-first so updates arrive as soon as you're online;
   icons and other files are cache-first. Bump CACHE on every release and list every file
   the app needs in SHELL, or the app breaks offline. Only ever delete this app's own
   caches ("last-lift-out-"): GitHub Pages shares one origin between all of Oli's apps. */
var CACHE = "last-lift-out-v11";
var SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "style.css",
  "art/horde.jpg",
  "art/title.png",
  "src/audio.js",
  "src/data/cards.js",
  "src/data/guns.js",
  "src/data/downtown.js",
  "src/data/roof.js",
  "src/data/zombies.js",
  "src/debug.js",
  "src/main.js",
  "src/render/city.js",
  "src/render/escape.js",
  "src/render/fx.js",
  "src/render/hero.js",
  "src/render/horde.js",
  "src/render/kit.js",
  "src/render/quality.js",
  "src/render/view.js",
  "src/rules/cards.js",
  "src/rules/city.js",
  "src/rules/combat.js",
  "src/rules/day.js",
  "src/rules/effects.js",
  "src/rules/guns.js",
  "src/rules/horde.js",
  "src/rules/quest.js",
  "src/rules/resume.js",
  "src/rules/rng.js",
  "src/rules/score.js",
  "src/save.js",
  "src/timing.js",
  "src/synth.js",
  "src/ui/choice.js",
  "src/ui/collection.js",
  "src/ui/doors.js",
  "src/ui/hud.js",
  "src/ui/icons.js",
  "src/ui/input.js",
  "src/ui/morning.js",
  "src/ui/night.js",
  "src/ui/settings.js",
  "vendor/three.module.min.js"
];

/* "reload" (install) and "no-cache" (network-first) skip the HTTP cache: GitHub Pages
   sends max-age=600, so plain fetches could get a copy up to 10 minutes old. */
self.addEventListener("install", function(e){
  e.waitUntil(caches.open(CACHE).then(function(cache){
    return cache.addAll(SHELL.map(function(u){ return new Request(u, {cache: "reload"}); }));
  }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE && k.indexOf("last-lift-out-") === 0; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

function cacheFirst(req){
  return caches.match(req).then(function(hit){
    return hit || fetch(req).then(function(res){
      // clone() before anything else touches the body, or the cached copy silently never updates
      if(res.ok){ var copy = res.clone(); caches.open(CACHE).then(function(c){ c.put(req, copy); }); }
      return res;
    });
  });
}
function fromCache(req){
  return caches.match(req, {ignoreSearch: true}).then(function(hit){
    return hit || (req.mode === "navigate" ? caches.match("index.html") : undefined);
  });
}
/* Slow wifi is common, so after 3 s fall back to the cached copy instead of waiting;
   the fetch still finishes and refreshes the cache. */
function networkFirst(req){
  var net = fetch(new Request(req.url, {cache: "no-cache", credentials: "same-origin"})).then(function(res){
    if(res.ok){ var copy = res.clone(); caches.open(CACHE).then(function(c){ c.put(req, copy); }); }
    return res;
  });
  var slow = new Promise(function(resolve){ setTimeout(resolve, 3000); }).then(function(){
    return fromCache(req).then(function(hit){ return hit || net; });
  });
  return Promise.race([net, slow]).catch(function(){
    return fromCache(req).then(function(hit){ return hit || Response.error(); });
  });
}

self.addEventListener("fetch", function(e){
  var req = e.request;
  if(req.method !== "GET") return;
  var url = new URL(req.url);
  if(url.origin === location.origin){
    var p = url.pathname;
    if(req.mode === "navigate" || p.endsWith(".html") || p.endsWith(".webmanifest") || p.endsWith(".js") || p.endsWith(".css")) e.respondWith(networkFirst(req));
    else e.respondWith(cacheFirst(req));
  }
});
