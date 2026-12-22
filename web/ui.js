// Utilidades compartilhadas pelas telas. Sem framework e sem build.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// Tudo que vem da API passa por esc() antes de virar HTML (evita XSS).
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (v) => v == null ? '–' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
export const brl = (v, d = 0) => v == null ? '–' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
export const day = (s) => new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
export const moment = (s) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const PLATFORM = { google_ads: 'Google Ads', meta_ads: 'Meta Ads', linkedin_ads: 'LinkedIn', email: 'E-mail', event: 'Evento', organic: 'Orgânico' };
export const STAGE = { new: 'Novo', mql: 'Qualificado', sql: 'Em vendas', opportunity: 'Oportunidade', customer: 'Cliente', lost: 'Perdido' };
export const HEAT = { hot: 'Quente', warm: 'Morno', cold: 'Frio' };
const MANUAL = { indicacao: 'indicação', outbound: 'prospecção' };
export const origin = (s, m) => s ? `${MANUAL[s] ?? s}${m ? ' / ' + m : ''}` : 'direto';

export const state = { data: null, days: 30 };
export const key = {
  get: () => { try { return sessionStorage.getItem('prumo_key'); } catch { return null; } },
  set: (v) => { try { v ? sessionStorage.setItem('prumo_key', v) : sessionStorage.removeItem('prumo_key'); } catch { /* sem armazenamento */ } },
};

export async function api(path, { body, admin } = {}) {
  const headers = {};
  if (admin) headers['x-admin-key'] = key.get() ?? '';
  let r;
  try {
    r = await fetch(window.API_URL + path, body === undefined && !admin ? {} : { method: 'POST', headers, body: JSON.stringify(body ?? {}) });
  } catch { throw new Error('Sem conexão com o servidor. Tente de novo.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    const fields = out.fields ? ': ' + Object.values(out.fields).join(', ') : '';
    const msg = (out.error || 'Erro ' + r.status) + fields;
    throw Object.assign(new Error(msg.charAt(0).toUpperCase() + msg.slice(1)), { status: r.status });
  }
  return out;
}

let toastTimer;
export function toast(text, bad = false) {
  const el = $('#toast');
  el.textContent = text;
  el.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 4500);
}

// Desliga o botão enquanto a chamada acontece e mostra o erro se falhar.
export async function busy(button, label, work) {
  const old = button.innerHTML;
  button.disabled = true;
  button.innerHTML = `<i class="spin"></i>${esc(label)}`;
  try { return await work(); } catch (e) { toast(e.message, true); } finally { if (button.isConnected) { button.disabled = false; button.innerHTML = old; } }
}

export function askKey() {
  return new Promise((done) => {
    const m = $('#modal');
    m.innerHTML = `<form method="dialog"><h2>Acesso do operador</h2>
      <p>Check-in e envio ao CRM pedem a chave do operador. Ela fica só nesta aba.</p>
      <label>Chave<input type="password" name="k" autocomplete="off" required></label>
      <div class="row end"><button value="cancel" formnovalidate>Cancelar</button><button class="primary" value="ok">Entrar</button></div></form>`;
    m.onclose = () => {
      const ok = m.returnValue === 'ok';
      if (ok) key.set($('input', m).value.trim());
      document.dispatchEvent(new Event('prumo:key'));
      done(ok);
    };
    m.returnValue = '';
    m.showModal();
  });
}

export async function withKey(work) {
  if (!key.get() && !(await askKey())) return;
  try { return await work(); } catch (e) {
    if (e.status === 401) { key.set(null); document.dispatchEvent(new Event('prumo:key')); }
    throw e;
  }
}

// Gráfico de uma série, um eixo, com leitura ao passar o mouse ou tocar.
export function chart(rows, field, title, fmt) {
  const W = 320, H = 90, values = rows.map((r) => Number(r[field])), max = Math.max(...values, 1);
  const x = (i) => (i * W) / Math.max(values.length - 1, 1), y = (v) => H - 3 - ((H - 10) * v) / max;
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const total = values.reduce((a, b) => a + b, 0);
  return `<figure class="chart" data-title="${esc(title)}" data-points='${esc(JSON.stringify(rows.map((r) => [day(r.date), fmt(Number(r[field]))])))}'>
    <figcaption><span>${esc(title)}</span><output>${fmt(total)}</output></figcaption>
    <div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(title)} por dia, de ${esc(day(rows[0].date))} a ${esc(day(rows.at(-1).date))}">
      <path class="fill" d="${line}L${W} ${H}L0 ${H}Z"/><path class="stroke" d="${line}"/></svg><i class="cursor" hidden></i></div>
    <div class="axis"><span>${esc(day(rows[0].date))}</span><span>${esc(day(rows.at(-1).date))}</span></div>
  </figure>`;
}
export function bindCharts(root) {
  for (const fig of $$('.chart', root)) {
    const points = JSON.parse(fig.dataset.points), out = $('output', fig), cursor = $('.cursor', fig), plot = $('.plot', fig), total = out.textContent;
    plot.onpointermove = plot.onpointerdown = (e) => {
      const box = plot.getBoundingClientRect();
      const i = Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * (points.length - 1));
      cursor.hidden = false;
      cursor.style.left = (100 * i) / Math.max(points.length - 1, 1) + '%';
      out.textContent = `${points[i][0]}: ${points[i][1]}`;
    };
    plot.onpointerleave = () => { cursor.hidden = true; out.textContent = total; };
  }
}
