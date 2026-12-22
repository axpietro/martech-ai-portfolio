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
  function track(event_name, properties = {}) {
    window.dataLayer.push({ event: event_name, ...utm, ...properties });
    document.dispatchEvent(new CustomEvent('mt:event', { detail: { event_name, ...utm, ...properties } }));
    fetch(window.API_URL + '/track', { method: 'POST', keepalive: true,
      body: JSON.stringify({ anonymous_id, event_name, page_url: location.pathname, referrer: document.referrer, properties, ...utm }) }).catch(() => {});
  }
  window.mt = { anonymous_id, utm, track };
})();
