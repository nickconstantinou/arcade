// Keep the original worker URL so existing Hidden Atlas installs receive this update.
const CACHE = "arcade-app-v45";
const gameRoots = [
  "/box/", "/paint/", "/honey/", "/sock/", "/puff/", "/hog/", "/reef/",
  "/potion/", "/jet/", "/yacht/", "/rummy/", "/pinball/", "/kart/", "/splat/", "/find/", "/mahjong/", "/starstep/", "/ride/", "/gear/", "/laststand/",
];
const files = new Set([
  "/", "/arcade.webmanifest", "/arcade-192.png", "/arcade-512.png",
  "/menu.js", "/saved-game.js", "/play-points.js", "/players.js", "/player-credit.js", "/players.css", "/arcade.js", "/music.js", "/pwa.js",
  "/vendor/press-start-2p.woff2", "/vendor/three.module.js", "/vendor/three.core.js",
  ...["game.js","engine.mjs","levels.mjs","art.mjs","style.css"].map(file => "/starstep/" + file),
  ...["game.js","engine.mjs","levels.mjs","art.mjs","style.css"].map(file => "/laststand/" + file),
  "/ride/game.js", "/ride/rules.mjs", "/ride/style.css",
  "/gear/game.js", "/gear/engine.mjs", "/gear/style.css",
  "/mahjong/game.js", "/mahjong/rules.mjs", "/mahjong/style.css",
  "/find/pwa.js", "/find/style.css", "/find/game.js",
  "/find/glasshouse.webp", "/find/harbour.webp", "/find/observatory.webp",
  "/find/clockmaker.webp", "/find/toyshop.webp", "/find/grotto.webp",
  ...["key", "teacup", "butterfly", "pear", "watch", "envelope", "feather", "scallop",
    "lantern", "violin", "ink", "crescent", "ring", "scissors"].map(name => `/find/objects/${name}.webp`),
  ...gameRoots.flatMap(root => {
    const stem = root === "/find/" ? "atlas" : "app";
    return [root, root + "app.webmanifest", root + stem + "-192.png", root + stem + "-512.png"];
  }),
]);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([...files].map(path => new Request(path, { cache: "reload" })))));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key =>
      key === "hidden-atlas-v1" || (key.startsWith("arcade-app-") && key !== CACHE)
    ).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const key = url.pathname.replace(/\/index\.html$/, "/");
  if (!files.has(key)) return;
  event.respondWith(fetch(request).catch(async error => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    if (hit) return hit;
    throw error;
  }));
});
