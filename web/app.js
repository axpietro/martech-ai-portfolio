// Núcleo do painel: dados, navegação e a visão geral. Sem framework e sem build.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// Tudo que vem da API passa por esc() antes de virar HTML (evita XSS).
const esc = (v) => String(v ?? '—').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => v == null ? '—' : Number(v).toLocaleString('pt-BR');
const brl = (v, d = 2) => v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const times = (v) => v == null ? '—' : num(v) + 'x';
const dm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
let data, notice = '';
const views = {};

async function api(path, options) {
  const r = await fetch(window.API_URL + path, options);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || 'erro ' + r.status), { status: r.status, body });
  return body;
}

async function load() {
  const key = 'voyora_dash_' + $('#days').value;
  try {
    data = await api('/dashboard?days=' + $('#days').value);
    notice = '';
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* sem armazenamento */ }
  } catch (e) {
    // Se a API falhar no meio de uma apresentação, mostra a última leitura salva neste navegador.
    try { data = JSON.parse(localStorage.getItem(key)); } catch { data = null; }
    notice = data ? 'Sem resposta da API. Mostrando a última leitura salva neste navegador.' : 'Não foi possível carregar os dados: ' + e.message;
  }
}

const current = () => (location.hash.slice(1) in views ? location.hash.slice(1) : 'painel');
function render() {
  const tab = current();
  $$('nav a').forEach((a) => a.toggleAttribute('aria-current', false));
  $(`nav a[href="#${tab}"]`).setAttribute('aria-current', 'page');
  const view = $('#view');
  if (!data) { view.innerHTML = `<div class="panel">${notice ? esc(notice) + ' <button onclick="location.reload()">Tentar de novo</button>' : '<div class="thinking"><i></i>Carregando dados do banco</div>'}</div>`; return; }
  view.innerHTML = (notice ? `<p class="panel">${esc(notice)}</p>` : '') + views[tab].html();
  views[tab].bind?.(view);
}

const head = (title, text, extra = '') => `<div class="head"><div><h1>${title}</h1><p>${text}</p></div>${extra}</div>`;

// Elemento principal: o funil desenhado como uma rota de voo.
function route() {
  const t = data.totals;
  const stops = [['Cliques em anúncios', t.clicks], ['Leads', t.leads], ['Leads qualificados', t.mqls], ['Clientes', t.customers]];
  const pos = [[60, 170], [390, 110], [720, 150], [1040, 80]];
  const rate = (i) => stops[i][1] ? (100 * stops[i + 1][1] / stops[i][1]).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—';
  const path = 'M60 170 C160 40 290 30 390 110 S620 250 720 150 S940 0 1040 80';
  return `<section class="route"><h2>Do clique ao cliente</h2>
  <svg viewBox="0 0 1100 250" role="img" aria-label="${stops.map(([l, v]) => `${l}: ${num(v)}`).join(', ')}">
    <path class="path" d="${path}"/>
    <g><text font-size="28" style="fill:#ffb81c" text-anchor="middle" dy="10">✈<animateMotion dur="3.2s" fill="freeze" rotate="auto" keyPoints="0;.955" keyTimes="0;1" calcMode="spline" keySplines=".4 0 .2 1" path="${path}"/></text></g>
    ${stops.map(([label, v], i) => { const [x, y] = pos[i]; return `<circle class="dot" cx="${x}" cy="${y}" r="8"/><text class="big" x="${x - 14}" y="${y + 52}">${num(v)}</text><text class="lbl" x="${x - 14}" y="${y + 76}">${label}</text>`; }).join('')}
    ${[[225, 40], [555, 240], [880, 22]].map(([x, y], i) => `<text class="rate" x="${x}" y="${y}" text-anchor="middle">${rate(i)} avançam</text>`).join('')}
  </svg>
  <ol>${stops.map(([l, v]) => `<li><b>${num(v)}</b><span>${l}</span></li>`).join('')}</ol></section>`;
}

function kpi(label, key, fmt, better) {
  const now = data.totals[key], prev = data.previous_totals[key];
  let delta = '<em>sem base anterior</em>';
  if (now != null && prev) {
    const p = (now - prev) / prev * 100;
    const cls = !better ? '' : (p > 0) === (better === 'up') ? 'up' : 'down';
    delta = `<em class="${cls}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}% no período</em>`;
  }
  return `<div class="kpi"><span>${label}</span><b>${fmt(now)}</b>${delta}</div>`;
}

// Gráfico de área com leitura por ponto ao passar o mouse ou tocar.
function area(key) {
  const rows = data.daily, W = 600, H = 220, max = Math.max(...rows.map((r) => Number(r[key])), 1) * 1.1;
  const x = (i) => i * W / Math.max(rows.length - 1, 1), y = (v) => H - 4 - (H - 24) * v / max;
  const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(Number(r[key])).toFixed(1)}`).join(' ');
  return `<div class="chart" data-key="${key}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="g-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f3fd0" stop-opacity=".3"/><stop offset="1" stop-color="#1f3fd0" stop-opacity="0"/></linearGradient></defs>
      ${[.33, .66, 1].map((f) => `<line class="grid" x1="0" x2="${W}" y1="${y(max / 1.1 * f)}" y2="${y(max / 1.1 * f)}"/>`).join('')}
      <polygon fill="url(#g-${key})" points="0,${H} ${pts} ${W},${H}"/>
      <polyline fill="none" stroke="#1f3fd0" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${pts}"/>
    </svg>
    <span class="ylab" style="left:0;top:0">máx. ${key === 'spend' ? brl(max / 1.1, 0) : num(Math.round(max / 1.1))}</span>
    <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted)"><span>${dm(rows[0].date)}</span><span>${dm(rows.at(-1).date)}</span></div>
    <div class="cursor" hidden></div><div class="tip" hidden></div></div>`;
}
function bindCharts(el) {
  $$('.chart', el).forEach((c) => {
    const tip = $('.tip', c), cur = $('.cursor', c), key = c.dataset.key;
    c.onpointermove = (e) => {
      const box = c.getBoundingClientRect();
      const i = Math.max(0, Math.min(data.daily.length - 1, Math.round((e.clientX - box.left) / box.width * (data.daily.length - 1))));
      const left = i / Math.max(data.daily.length - 1, 1) * box.width, r = data.daily[i];
      tip.hidden = cur.hidden = false;
      tip.textContent = `${dm(r.date)}: ${key === 'spend' ? brl(r[key]) : num(r[key]) + ' leads'}`;
      tip.style.left = Math.max(60, Math.min(box.width - 60, left)) + 'px'; tip.style.top = '40px'; cur.style.left = left + 'px';
    };
    c.onpointerleave = () => { tip.hidden = cur.hidden = true; };
  });
}

function cplRanking() {
  const paid = data.campaigns.filter((c) => Number(c.spend) > 0).sort((a, b) => Number(a.cpl ?? Infinity) - Number(b.cpl ?? Infinity));
  const spend = paid.reduce((t, c) => t + Number(c.spend), 0), leads = paid.reduce((t, c) => t + Number(c.leads), 0);
  const avg = leads ? spend / leads : 0, max = Math.max(...paid.map((c) => Number(c.cpl ?? 0)), avg, 1);
  return paid.map((c) => `<div class="rank"><span>${esc(c.campaign)}</span><div class="track"><i class="${Number(c.cpl) > 2 * avg ? 'worst' : ''}" style="width:${100 * Number(c.cpl ?? 0) / max}%"></i><u style="left:${100 * avg / max}%" title="média ${brl(avg)}"></u></div><b>${brl(c.cpl)}</b></div>`).join('')
    + `<p class="note">A linha vertical é o CPL médio pago: ${brl(avg)}. Vermelho passa do dobro da média.</p>`;
}

const roasPill = (v) => v == null ? '—' : `<span class="pill ${v >= 3 ? 'good' : v < 1 ? 'bad' : 'warn'}">${times(v)}</span>`;

views.painel = {
  html() {
    const t = data.totals;
    const worst = data.campaigns.filter((c) => Number(c.spend) > 0).sort((a, b) => Number(b.cpl ?? 0) - Number(a.cpl ?? 0))[0];
    return head('Marketing Intelligence', `De ${dm(data.period.from)} a ${dm(data.period.to)}: ${brl(t.spend, 0)} investidos, ${num(t.leads)} leads e ${brl(t.revenue, 0)} em receita atribuída.`,
      worst ? `<a href="#agente"><button class="btn">Perguntar ao agente o que corrigir</button></a>` : '')
      + route()
      + `<div class="kpis">${kpi('Investimento', 'spend', (v) => brl(v, 0))}${kpi('Leads', 'leads', num, 'up')}${kpi('Custo por lead', 'cpl', brl, 'down')}${kpi('Clientes', 'customers', num, 'up')}${kpi('Custo por cliente', 'cpa', (v) => brl(v, 0), 'down')}${kpi('Retorno (ROAS)', 'roas', times, 'up')}</div>
      <div class="split"><section class="panel"><h2>Investimento por dia</h2>${area('spend')}</section><section class="panel"><h2>Leads por dia</h2>${area('leads')}</section></div>
      <section class="panel"><h2>Custo por lead em cada campanha paga</h2>${cplRanking()}</section>
      <section class="panel"><h2>Todas as campanhas</h2><div class="scroll"><table><thead><tr>${['Campanha', 'Investimento', 'Impressões', 'Cliques', 'CTR', 'Leads', 'CPL', 'Clientes', 'CPA', 'Receita', 'ROAS'].map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>
      ${data.campaigns.map((c) => `<tr><td>${esc(c.campaign)}</td><td>${brl(c.spend, 0)}</td><td>${num(c.impressions)}</td><td>${num(c.clicks)}</td><td>${c.ctr == null ? '—' : num(c.ctr) + '%'}</td><td>${num(c.leads)}</td><td>${brl(c.cpl)}</td><td>${num(c.customers)}</td><td>${brl(c.cpa, 0)}</td><td>${brl(c.revenue, 0)}</td><td>${roasPill(c.roas == null ? null : Number(c.roas))}</td></tr>`).join('')}
      </tbody></table></div><p class="note">Clientes e receita são dos leads criados no período. Os mais recentes ainda não tiveram tempo de fechar.</p></section>`;
  },
  bind: bindCharts,
};
