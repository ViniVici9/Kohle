/* Service Worker: macht die App offline-fähig und nimmt auf Android
   Dateien entgegen, die aus anderen Apps (z. B. MEGA) geteilt werden.
   Er sendet keinerlei Daten irgendwohin. */
const VERSION = "finanzen-v2";
const APP_FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== "share-inbox").map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  // Geteilte Dateien (Android „Teilen → Finanzen“)
  if (event.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    event.respondWith((async () => {
      const form = await event.request.formData();
      const inbox = await caches.open("share-inbox");
      let i = 0;
      for (const f of form.getAll("file")) {
        if (!(f instanceof File)) continue;
        await inbox.put(new Request(`./shared/${Date.now()}-${i++}`), new Response(f, {
          headers: { "content-type": f.type || "application/octet-stream", "x-file-name": encodeURIComponent(f.name || "datei") }
        }));
      }
      return Response.redirect("./?share=1", 303);
    })());
    return;
  }

  if (event.request.method !== "GET" || url.origin !== location.origin) return;

  // Zuerst aus dem Speicher (schnell & offline), im Hintergrund aktualisieren
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const key = url.pathname.endsWith("/") ? "./" : event.request;
    const cached = await cache.match(key, { ignoreSearch: true });
    const network = fetch(event.request).then(res => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    return cached || (await network) || new Response("Offline", { status: 503 });
  })());
});
