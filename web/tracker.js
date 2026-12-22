// Tracker próprio: captura UTMs, mantém ID anônimo, envia eventos à API e espelha no dataLayer (GTM/GA4).
(function () {
  const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* navegação privada */ } },
  };
  const anonymous_id = store.get('mt_id') || 'web-' + crypto.randomUUID();
  store.set('mt_id', anonymous_id);
  const q = new URLSearchParams(location.search);
  const fromUrl = Object.fromEntries(KEYS.filter((k) => q.get(k)).map((k) => [k, q.get(k)]));
  let saved = {};
  try { saved = JSON.parse(store.get('mt_utm') || '{}'); } catch { /* ignora */ }
  const utm = Object.keys(fromUrl).length ? fromUrl : saved; // último toque não direto
  store.set('mt_utm', JSON.stringify(utm));
  window.dataLayer = window.dataLayer || [];
  const load = (src) => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); };
  let gtag;
  if (window.GTM_ID) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    load('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(window.GTM_ID));
  } else if (window.GA4_ID) {
    gtag = function () { window.dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', window.GA4_ID, { send_page_view: false });
    load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(window.GA4_ID));
  }
  function track(event_name, properties = {}) {
    window.dataLayer.push({ event: event_name, ...utm, ...properties });
    if (gtag) gtag('event', event_name, { ...utm, ...properties });
    document.dispatchEvent(new CustomEvent('mt:event', { detail: { event_name, ...utm, ...properties } }));
    fetch(window.API_URL + '/track', { method: 'POST', keepalive: true,
      body: JSON.stringify({ anonymous_id, event_name, page_url: location.pathname, referrer: document.referrer, properties, ...utm }) }).catch(() => {});
  }
  window.mt = { anonymous_id, utm, track };
})();
