const $ = (s) => document.querySelector(s);
// Tudo que vem da API passa por esc() antes de virar HTML (evita XSS com nomes/empresas enviados por visitantes).
const esc = (v) => String(v ?? '—').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => v == null ? '—' : Number(v).toLocaleString('pt-BR');
const brl = (v) => v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
let data, tab = 'geral', lastAnalysis;

const api = async (path, options) => {
  const r = await fetch(window.API_URL + path, options);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'erro ' + r.status);
  return j;
};
const table = (head, rows, cls = '') => `<div class="scroll"><table class="${cls}"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
const card = (title, html) => `<section class="card"><h2>${title}</h2>${html}</section>`;
function kpi(label, key, fmt, lowerIsBetter) {
  const now = data.totals[key], prev = data.previous_totals[key];
  let delta = '';
  if (data.period && now != null && prev) {
    const p = ((now - prev) / prev) * 100;
    const good = lowerIsBetter ? p < 0 : p > 0;
    delta = `<span class="${lowerIsBetter === null ? '' : good ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}% vs. anterior</span>`;
  }
  return `<div class="card kpi"><span>${label}</span><b>${fmt(now)}</b>${delta}</div>`;
}
function line(rows, key, fmt) {
  const W = 520, H = 180, L = 52, B = 20, max = Math.max(...rows.map((r) => Number(r[key])), 1);
  const x = (i) => L + (i * (W - L - 8)) / Math.max(rows.length - 1, 1), y = (v) => 8 + (H - B - 8) * (1 - v / max);
  const day = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  return `<svg viewBox="0 0 ${W} ${H}" role="img">
    ${[0, .5, 1].map((t) => `<line x1="${L}" x2="${W}" y1="${y(max * t)}" y2="${y(max * t)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(max * t) + 4}" text-anchor="end">${num(Math.round(max * t))}</text>`).join('')}
    <polyline fill="none" stroke="var(--s1)" stroke-width="2" points="${rows.map((r, i) => `${x(i)},${y(Number(r[key]))}`).join(' ')}"/>
    ${rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(Number(r[key]))}" r="6" fill="transparent"><title>${day(r.date)}: ${fmt(r[key])}</title></circle>`).join('')}
    <text x="${L}" y="${H - 4}">${day(rows[0].date)}</text><text x="${W}" y="${H - 4}" text-anchor="end">${day(rows.at(-1).date)}</text></svg>`;
}
function bars(rows, fmt, max = Math.max(...rows.flatMap((r) => r.values.map(Number)), 1)) {
  return rows.map((r) => `<div class="bar"><span>${esc(r.label)}</span><div>${r.values.map((v, i) => `<i class="${i ? 'b2' : ''}" style="width:${(100 * v) / max}%" title="${fmt(v)}"></i>`).join('')}</div><span>${r.values.map(fmt).join('<br>')}</span></div>`).join('');
}

const views = {
  geral() {
    const paid = data.campaigns.filter((c) => Number(c.spend) > 0);
    return `<div class="grid">${kpi('Investimento', 'spend', brl, null)}${kpi('Leads', 'leads', num, false)}${kpi('CPL', 'cpl', brl, true)}${kpi('Clientes (conversões)', 'customers', num, false)}${kpi('CPA', 'cpa', brl, true)}${kpi('ROAS', 'roas', (v) => v == null ? '—' : v + 'x', false)}</div>
    <p class="muted">Coorte: clientes e receita são dos leads criados no período; leads recentes ainda não tiveram tempo de fechar.</p>
    <div class="two">${card('Investimento por dia (R$)', line(data.daily, 'spend', brl))}${card('Leads por dia', line(data.daily, 'leads', num))}</div>
    ${card('CPL por campanha paga (menor é melhor)', bars(paid.map((c) => ({ label: c.campaign, values: [Number(c.cpl ?? 0)] })), brl))}
    ${card('Campanhas', table(['Campanha', 'Investimento', 'Impr.', 'Cliques', 'CTR', 'Leads', 'MQL', 'CPL', 'Clientes', 'CPA', 'Receita', 'ROAS'],
      data.campaigns.map((c) => [esc(c.campaign), brl(c.spend), num(c.impressions), num(c.clicks), c.ctr == null ? '—' : c.ctr + '%', num(c.leads), num(c.mqls), brl(c.cpl), num(c.customers), brl(c.cpa), brl(c.revenue), c.roas == null ? '—' : c.roas + 'x'])))}`;
  },
  agente() {
    return card('Pergunte ao agente', `<form id="ask"><input name="q" maxlength="300" value="Onde estou desperdiçando verba?" aria-label="Pergunta"><button class="primary">Analisar</button></form>
      <p class="muted">Regras calculam os problemas; o modelo (Llama 3.3 no Workers AI) consulta ferramentas e interpreta. Se a IA falhar, a resposta sai só das regras.</p>`) + `<div id="answer">${lastAnalysis ?? ''}</div>`;
  },
  leads() {
    return card('Testar o pipeline de leads', `<form id="lead"><input name="name" placeholder="Nome fictício" required><input name="email" placeholder="email@example.com" required><input name="job_title" placeholder="Cargo (ex.: CFO)"><input name="company_size" type="number" min="1" placeholder="Nº de colaboradores"><textarea name="message" placeholder="Mensagem (a IA avalia a intenção)"></textarea><input class="hp" name="website" tabindex="-1" autocomplete="off"><button class="primary">Enviar (POST /leads)</button></form><p class="muted">Use apenas dados fictícios. Envie o mesmo e-mail duas vezes para ver a deduplicação.</p><pre id="out" hidden></pre>`)
      + card('Leads recentes (dados mascarados)', table(['Lead', 'E-mail', 'Score', 'Temp.', 'Segmento', 'Status', 'Vendedor', 'Envios', 'HubSpot'], data.recent_leads.map((l) => [esc(l.name), esc(l.email), `<span title="${esc(l.qualification_reason)}">${l.score}</span>`, esc(l.temperature), esc(l.segment), esc(l.status), esc(l.owner), l.submissions, l.hubspot_synced_at ? 'sincronizado' : 'pendente'])))
      + `<div class="two">${card('Log de ingestão', table(['Origem', 'Resultado'], data.ingestions.map((i) => [esc(i.source), esc(i.outcome)])))}${card('Log de integrações', table(['Integração', 'Ação', 'Status'], data.integration_logs.map((i) => [esc(i.integration), esc(i.action), esc(i.status)])))}</div>`;
  },
  atrib() {
    const f = data.funnel;
    return card('Funil de eventos no site', bars([['Visitas (page_view)', f.page_view], ['Início do formulário', f.form_start], ['Lead (generate_lead)', f.generate_lead]].map(([label, v]) => ({ label, values: [v] })), num))
      + card('Leads atribuídos: primeiro toque × último toque', `<div class="legend"><em style="background:var(--s1)"></em>Primeiro toque<em style="background:var(--s2)"></em>Último toque</div>` + bars(data.attribution.map((a) => ({ label: a.channel, values: [a.first_touch_leads, a.last_touch_leads] })), num))
      + card('Receita atribuída', table(['Canal', 'Primeiro toque', 'Último toque'], data.attribution.map((a) => [esc(a.channel), brl(a.first_touch_revenue), brl(a.last_touch_revenue)])));
  },
  eventos() {
    return card('Relatório de eventos', table(['Evento', 'Data', 'Local', 'Inscritos', 'Capacidade', 'Check-ins', 'Presença', 'Clientes', 'Receita', 'Custo'], data.events.map((e) => [esc(e.name), new Date(e.starts_at).toLocaleDateString('pt-BR'), esc(e.location), e.registered, e.capacity, e.checked_in, e.attendance_rate == null ? '—' : e.attendance_rate + '%', e.customers, brl(e.revenue), brl(e.cost)])))
      + card('Check-in (equipe)', `<form id="checkin"><input name="ticket_code" placeholder="Código do ingresso (TKT-…)" required><input name="key" type="password" placeholder="Chave de administrador" autocomplete="off" required><button class="primary">Fazer check-in</button></form><p class="muted">Inscreva-se pela landing page para gerar um ingresso.</p><pre id="out" hidden></pre>`);
  },
};

const show = (x) => { const o = $('#out'); o.hidden = false; o.textContent = typeof x === 'string' ? x : JSON.stringify(x, null, 2); };
function render() {
  if (!data) return;
  $('#view').innerHTML = views[tab]();
  $('#ask')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Analisando…';
    try {
      const a = await api('/agent/analyze', { method: 'POST', body: JSON.stringify({ question: e.target.q.value, days: Number($('#days').value) }) });
      lastAnalysis = card('Resposta', `<p>${esc(a.summary)}</p><ul>${a.actions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted">${esc(a.caveats)}<br>Provedor: ${esc(a.provider)} · Ferramentas usadas: ${esc(a.steps.map((s) => s.tool).join(', ') || 'nenhuma')}</p>`)
        + card('Problemas detectados (calculados por regras)', table(['Prioridade', 'Campanha', 'Problema', 'Evidência'], a.findings.map((f) => [`<span class="${f.priority}">${f.priority}</span>`, esc(f.campaign), esc(f.problem), esc(f.evidence)]), 'text'));
    } catch (err) { lastAnalysis = card('Não foi possível analisar', esc(err.message)); }
    render();
  });
  $('#lead')?.addEventListener('submit', async (e) => {
    e.preventDefault(); show('Enviando…');
    try {
      const r = await api('/leads', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      await load(); show(r);
    } catch (err) { show(err.message); }
  });
  $('#checkin')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { const r = await api('/events/checkin', { method: 'POST', headers: { 'x-admin-key': e.target.key.value }, body: JSON.stringify({ ticket_code: e.target.ticket_code.value }) }); await load(); show(r); }
    catch (err) { show(err.message); }
  });
}
async function load() {
  $('#status').textContent = 'Carregando dados…';
  try {
    data = await api('/dashboard?days=' + $('#days').value);
    $('#status').textContent = `Período: ${data.period.from.split('-').reverse().join('/')} a ${data.period.to.split('-').reverse().join('/')}`;
    render();
  } catch (e) { $('#status').textContent = 'Erro ao carregar: ' + e.message; }
}
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', x === b));
  render();
}));
$('#days').addEventListener('change', () => { lastAnalysis = undefined; load(); });
load();
