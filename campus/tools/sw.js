const scope = self.registration.scope;
const prefix = "campus:" + scope + ":";
const key = prefix + version;
const urls = new Set(files.map(([p]) => new URL(p, scope).href));
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(key);
      await cache.addAll(
        files
          .filter(
            ([p]) => !/^\.\/(models|runtime)\//.test(p) && !p.endsWith(".wasm"),
          )
          .map(([p]) => p),
      );
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== key) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = e.request.url === scope ? scope + "index.html" : e.request.url;
  if (e.request.method !== "GET" || !urls.has(url)) return;
  e.respondWith(
    caches
      .open(key)
      .then(async (cache) => (await cache.match(url)) || fetch(e.request)),
  );
});
self.addEventListener("message", (e) =>
  e.waitUntil(
    (async () => {
      const send = (text) => e.ports[0].postMessage(text);
      try {
        const cache = await caches.open(key);
        const present = new Set((await cache.keys()).map((req) => req.url));
        const missing = files.filter(
          ([p]) => !present.has(new URL(p, scope).href),
        );
        const total = missing.reduce((a, [, n]) => a + n, 0);
        if (total && e.data !== "save")
          return send(
            "Download " + Math.ceil(total / 1e6) + " MB for offline use",
          );
        for (let i = 0; i < missing.length; i += 6) {
          send("Saving " + Math.floor((100 * i) / missing.length) + "%…");
          await cache.addAll(missing.slice(i, i + 6).map(([p]) => p));
        }
        send("Ready offline");
      } catch {
        send("Download incomplete. Check storage and connection, then retry.");
      }
    })(),
  ),
);
