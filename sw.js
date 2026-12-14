/* ============================================================
   L'APP VELLA S'HA TANCAT (14/12/2026)
   ------------------------------------------------------------
   VedrunApp és ara a https://escorialvic.org/vedrunapp/. Aquest service
   worker substitueix el de l'app vella i només fa una cosa: treure-la del
   navegador. Esborra les còpies guardades de l'app vella (les caixes
   «vedruna-…»; cap altra), es dóna de baixa i torna a carregar les
   pestanyes que la tenien oberta, que així reben la pàgina que porta a
   l'app nova.

   No toca el localStorage: el que l'app vella no havia enviat s'hi queda,
   i la pàgina nova ho detecta (js/tancada.js).
   ============================================================ */
self.addEventListener('install', function () { self.skipWaiting(); });

/* ⚠ L'ORDRE IMPORTA. Mentre aquest worker s'activa, el navegador fa esperar
   les peticions que li passen; si es recarregués una pestanya ABANS de donar-lo
   de baixa i s'esperés que acabés, tot es quedaria encallat (provat el
   14/12/2026). Primer es dóna de baixa, i després es recarreguen les
   pestanyes, que ja van directes a la xarxa. */
self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    try {
      var caixes = await caches.keys();
      await Promise.all(caixes.filter(function (k) { return k.indexOf('vedruna-') === 0; })
        .map(function (k) { return caches.delete(k); }));
    } catch (x) {}
    try { await self.clients.claim(); } catch (x) {}
    var finestres = [];
    try { finestres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); } catch (x) {}
    try { await self.registration.unregister(); } catch (x) {}
    var carpeta = new URL(self.registration.scope).pathname;
    finestres.forEach(function (f) {
      try {
        var u = new URL(f.url);
        /* Només les d'aquesta app (a la mateixa adreça n'hi ha d'altres).
           app-vella.html és on s'envia el que quedava: no s'hi toca. I una
           pestanya que ja ve d'aquí no es torna a carregar. */
        if (u.pathname.indexOf(carpeta) !== 0) return;
        if (/app-vella\.html$/.test(u.pathname) || u.searchParams.has('tancada')) return;
        /* Una adreça nova, perquè el navegador no la tregui de la seva
           còpia de deu minuts (GitHub Pages) amb l'app vella. */
        u.searchParams.set('tancada', String(Date.now()));
        u.hash = '';
        f.navigate(u.href).catch(function () {});
      } catch (x) {}
    });
  })());
});
