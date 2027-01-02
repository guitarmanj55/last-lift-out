/* Last Lift Out service worker: works offline once opened online.
   Every file the game needs is in SHELL and comes from the phone first, so it opens at once on
   any signal. Those files change only as a whole set, in install: bump CACHE on every release or
   nobody gets the change. Only ever delete this app's own caches ("last-lift-out-"): GitHub Pages
   shares one origin between all of Oli's apps. */
var CACHE = "last-lift-out-v16";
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
  "fonts/stencil.woff2",
  "fonts/speed.woff2",
  "fonts/round.woff2",
  "fonts/curse.woff2",
  "fonts/slab.woff2",
  "src/audio.js",
  "src/music.js",
  "src/music-worker.js",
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

/* "reload" skips the HTTP cache: GitHub Pages sends max-age=600, so plain fetches could get a
   copy up to 10 minutes old. No skipWaiting here: see message. */
self.addEventListener("install", function(e){
  e.waitUntil(caches.open(CACHE).then(function(cache){
    return cache.addAll(SHELL.map(function(u){ return new Request(u, {cache: "reload"}); }));
  }));
});

/* The page sends this once all its own files have loaded, so no page gets half of each version. */
self.addEventListener("message", function(e){ if(e.data === "use-new-version") e.waitUntil(self.skipWaiting()); });

self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE && k.indexOf("last-lift-out-") === 0; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

function kept(what){
  return caches.open(CACHE).then(function(c){ return c.match(what, {ignoreSearch: true}); });
}

self.addEventListener("fetch", function(e){
  var req = e.request;
  if(req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(kept(req).then(function(hit){ return hit || fetch(req); }).catch(function(){
    return (req.mode === "navigate" ? kept("index.html") : Promise.resolve()).then(function(hit){ return hit || Response.error(); });
  }));
});
