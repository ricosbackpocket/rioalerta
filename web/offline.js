async function offline() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  try {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const reg = await navigator.serviceWorker.ready;
    const send = () => {
      try {
        const files = [...document.querySelectorAll('script[src],link[rel="stylesheet"]')].map(el => new URL(el.src || el.href))
          .filter(u => u.origin === location.origin && u.pathname.startsWith('/a/')).map(u => u.pathname + u.search);
        const lang = location.pathname.split('/')[1], zone = document.body.dataset.reg || '', key = 'offline/' + lang + '/' + zone;
        const version = files.find(p => p.startsWith('/a/app.'));
        let done = false;
        try { done = version && localStorage.getItem(key) === version; } catch { /* almacenamiento privado */ }
        // La portada general sirve sin señal para una zona que nunca se abrió: los datos guardados son de todas.
        const tabs = navigator.connection?.saveData || !lang || done ? [] : ['/' + lang + '/', document.querySelector('footer .ver')?.href, ...zone ? [...document.querySelectorAll('nav.tabs a[href]')].map(a => a.href) : []];
        const msg = { type: 'offline', files, tabs: ['/', ...tabs.filter(Boolean)] };
        if (!tabs.length || !version || !window.MessageChannel) return reg.active?.postMessage(msg);
        // No repetir la descarga de toda la zona cuando se retire una página por el límite de espacio.
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = e => {
          port1.close();
          if (e.data) try { localStorage.setItem(key, version); } catch { /* sin espacio */ }
        };
        reg.active?.postMessage(msg, [port2]);
      } catch { /* puede haber cambiado el controlador */ }
    };
    if (window.requestIdleCallback) window.requestIdleCallback(send, { timeout: 3000 }); else setTimeout(send, 0);
  } catch { /* sin almacenamiento disponible */ }
}
