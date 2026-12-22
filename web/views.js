// Demais telas: lead ao vivo, agente, atribuição, eventos, arquitetura e modo apresentação.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Lead ao vivo: cada etapa reflete a resposta real da API. */
const run = Date.now().toString(36).slice(-4);
const presets = {
  cfo: ['CFO de empresa grande', { name: 'Helena Prado', email: `helena.${run}@example.com`, company: 'Atlas Mineração', job_title: 'CFO', company_size: 900, message: 'Queremos uma demonstração e proposta ainda este mês.', utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'search_viagens_corp' }],
  analista: ['Analista de empresa pequena', { name: 'Caio Nunes', email: `caio.${run}@example.com`, company: 'Padaria Aurora', job_title: 'Analista', company_size: 12, message: 'Só estou pesquisando.', utm_source: 'facebook', utm_medium: 'paid_social', utm_campaign: 'meta_lal_financeiro' }],
  duplicado: ['Mesmo e-mail de novo', { name: 'Helena Prado', email: `helena.${run}@example.com`, phone: '31999990000', utm_source: 'linkedin', utm_medium: 'paid_social', utm_campaign: 'linkedin_abm' }],
  erro: ['Dados inválidos', { name: 'X', email: 'sem-arroba', company_size: -3 }],
};
const STEPS = [['Recebido', 'A API recebe o JSON do formulário ou do webhook.'], ['Validado', 'E-mail, nome, telefone e tamanho da empresa.'], ['Deduplicado', 'O e-mail é a chave. A primeira origem é preservada.'], ['Qualificado', 'Regras dão a nota e a IA ajusta pela mensagem.'], ['Distribuído', 'Rodízio entre vendedores do segmento.'], ['Pronto para o CRM', 'Entra na fila do HubSpot com nota e UTMs.']];
const live = { preset: 'cfo' };

function boardingPass(l) {
  const temp = { hot: ['Quente', 'bad'], warm: ['Morno', 'warn'], cold: ['Frio', 'info'] }[l.temperature] || [l.temperature, 'info'];
  return `<article class="pass"><div>
    <h3>Cartão de embarque do lead ${esc(l.email)}</h3>
    <div class="leg"><strong>${esc(l.campaign || 'direto')}</strong><s></s><strong>${esc(l.owner || 'sem vendedor')}</strong></div>
    <dl><div><dt>Temperatura</dt><dd><span class="pill ${temp[1]}">${esc(temp[0])}</span></dd></div><div><dt>Segmento</dt><dd>${esc(l.segment)}</dd></div><div><dt>Etapa</dt><dd>${esc(l.status)}</dd></div><div><dt>Qualificado por</dt><dd>${l.qualified_by === 'rules+ai' ? 'regras e IA' : 'regras'}</dd></div></dl>
    <p class="note" style="margin-top:12px">${esc(l.reason)}</p></div>
    <div class="stub"><span>Nota</span><b>${Number(l.score)}</b><span>de 100</span></div></article>`;
}

views['ao-vivo'] = {
  html() {
    const f = presets[live.preset][1];
    const field = (n, label, type = 'text') => `<label>${label}<input name="${n}" type="${type}" value="${esc(f[n] ?? '')}"></label>`;
    return head('Envie um lead e acompanhe', 'Isto chama a API publicada e grava no banco. Escolha um perfil, envie e veja a validação, a nota e o vendedor definido.')
      + `<div class="live"><section class="panel"><h2>Quem está chegando?</h2>
        <div class="presets">${Object.entries(presets).map(([k, [label]]) => `<button type="button" data-preset="${k}" aria-pressed="${k === live.preset}">${label}</button>`).join('')}</div>
        <form id="lead" novalidate>${field('name', 'Nome fictício')}${field('email', 'E-mail')}${field('company', 'Empresa')}${field('job_title', 'Cargo')}${field('company_size', 'Colaboradores', 'number')}
        <label>Mensagem<textarea name="message" rows="2">${esc(f.message ?? '')}</textarea></label><button class="btn">Enviar lead</button></form></section>
      <div><div id="pass"></div><section class="panel"><h2>Rota do lead</h2><ol class="steps">${STEPS.map(([t, d]) => `<li><i></i><div><h3>${t}</h3><p>${d}</p></div></li>`).join('')}</ol></section>
      <details class="panel" id="wire"><summary>Ver a requisição e a resposta em JSON</summary><pre id="json">Envie um lead para ver.</pre></details></div></div>`;
  },
  bind(el) {
    $$('[data-preset]', el).forEach((b) => b.onclick = () => { live.preset = b.dataset.preset; render(); });
    $('#lead', el).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('button', e.target), steps = $$('.steps li', el);
      const { utm_source, utm_medium, utm_campaign } = presets[live.preset][1];
      const payload = Object.fromEntries(Object.entries({ ...Object.fromEntries(new FormData(e.target)), utm_source, utm_medium, utm_campaign }).filter(([, v]) => v));
      btn.disabled = true; btn.textContent = 'Enviando';
      $('#pass').innerHTML = ''; steps.forEach((s) => s.className = ''); steps[0].className = 'run';
      const t0 = performance.now();
      let res, error;
      try { res = await api('/leads', { method: 'POST', body: JSON.stringify(payload) }); } catch (err) { error = err; }
      const ms = Math.round(performance.now() - t0);
      $('#json').textContent = `POST ${window.API_URL}/leads\n${JSON.stringify(payload, null, 2)}\n\nResposta em ${ms} ms\n${JSON.stringify(res ?? error.body, null, 2)}`;
      if (error) {
        const invalid = error.status === 422;
        steps[0].className = invalid ? 'ok' : 'fail';
        if (invalid) steps[1].className = 'fail';
        const why = invalid ? 'Recusado: ' + Object.values(error.body.fields || {}).join(', ') + '. Nada foi criado.' : error.message;
        $('p', steps[invalid ? 1 : 0]).textContent = why;
      } else {
        for (const [i, s] of steps.entries()) { s.className = 'run'; await wait(260); s.className = 'ok'; if (i === 2) $('p', s).textContent = res.outcome === 'merged' ? 'E-mail já existia: cadastros mesclados, sem duplicar.' : 'E-mail novo: contato criado.'; }
        $('#pass').innerHTML = boardingPass(res.lead);
        $('#pass').scrollIntoView({ block: 'nearest' });
        load(); // atualiza os números das outras telas em segundo plano
      }
      btn.disabled = false; btn.textContent = 'Enviar lead';
    };
  },
};

/* Agente de IA */
const agent = { q: 'Onde estou desperdiçando verba?' };
const TOOLS = { performance: 'desempenho das campanhas', campaign_performance: 'desempenho das campanhas', get_performance: 'desempenho das campanhas', attribution: 'atribuição', events: 'eventos', daily_trend: 'tendência diária', lead_quality: 'qualidade dos leads' };
const PRIORITY = { alta: ['Urgente', 'bad'], media: ['Atenção', 'warn'], baixa: ['Oportunidade', 'good'] };
function answerHtml(a) {
  return `<section class="panel"><p class="note">Consultou: ${esc(['desempenho das campanhas', 'regras de diagnóstico', ...new Set(a.steps.map((s) => TOOLS[s.tool] || s.tool))].join(', '))}. Modelo: ${esc(a.provider)}.</p>
    <p class="answer">${esc(a.summary)}</p><ul>${a.actions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="note">${esc(a.caveats)}</p></section>
    <section class="panel"><h2>Problemas calculados pelas regras</h2><p class="note">Os números vêm do banco; a IA só interpreta.</p>
    ${a.findings.map((f) => { const [label, cls] = PRIORITY[f.priority]; return `<div class="finding"><div><span class="pill ${cls}">${label}</span></div><div><h3>${esc(f.campaign)}: ${esc(f.problem)}</h3><p>${esc(f.evidence)}</p><strong>${esc(f.action)}</strong></div></div>`; }).join('')}</section>`;
}
views.agente = {
  html() {
    return head('Agente de campanhas', 'Faça uma pergunta. Ele consulta os dados do período selecionado, aplica as regras e recomenda o que fazer.')
      + `<section class="panel"><div class="presets">${['Onde estou desperdiçando verba?', 'Qual campanha devo escalar?', 'Algum criativo está cansado?', 'Qual canal mais traz receita?'].map((q) => `<button type="button" data-q="${q}">${q}</button>`).join('')}</div>
      <form id="ask" class="ask"><input name="q" maxlength="300" value="${esc(agent.q)}" aria-label="Sua pergunta" required><button class="btn">Analisar</button></form></section>
      <div id="answer">${agent.answer ?? ''}</div>`;
  },
  bind(el) {
    const form = $('#ask', el);
    $$('[data-q]', el).forEach((b) => b.onclick = () => { form.q.value = b.dataset.q; form.requestSubmit(); });
    form.onsubmit = async (e) => {
      e.preventDefault();
      agent.q = form.q.value;
      const btn = $('button', form); btn.disabled = true;
      $('#answer').innerHTML = '<div class="panel thinking"><i></i>Consultando campanhas e calculando. Leva alguns segundos.</div>';
      try {
        agent.answer = answerHtml(await api('/agent/analyze', { method: 'POST', body: JSON.stringify({ question: agent.q, days: Number($('#days').value) }) }));
      } catch (err) { agent.answer = `<div class="panel">Não deu para analisar agora: ${esc(err.message)}. ${err.status === 429 ? 'O limite protege a cota gratuita de IA.' : ''}</div>`; }
      const out = $('#answer'); if (out) out.innerHTML = agent.answer;
      btn.disabled = false;
    };
  },
};

/* Atribuição */
views.atribuicao = {
  html() {
    const rows = data.attribution, f = data.funnel;
    const pairs = (a, b, fmt) => { const max = Math.max(...rows.flatMap((r) => [Number(r[a]), Number(r[b])]), 1); return rows.map((r) => `<div class="pair"><strong>${esc(r.channel)}</strong><div>${[a, b].map((k, i) => `<span class="v"><i class="${i ? 'b' : ''}" style="width:${80 * Number(r[k]) / max}%"></i>${fmt(r[k])}</span>`).join('')}</div></div>`).join(''); };
    const key = '<div class="key"><span><i></i>Primeiro toque</span><span><i style="background:var(--s2)"></i>Último toque</span></div>';
    const fmax = Math.max(f.page_view, 1);
    return head('De onde vem o cliente', 'Cada visita guarda as UTMs. Comparar o primeiro e o último toque mostra qual canal apresenta a marca e qual fecha.')
      + `<div class="split"><section class="panel"><h2>Leads por canal</h2>${key}${pairs('first_touch_leads', 'last_touch_leads', num)}</section>
      <section class="panel"><h2>Receita por canal</h2>${key}${pairs('first_touch_revenue', 'last_touch_revenue', (v) => brl(v, 0))}</section></div>
      <section class="panel"><h2>Eventos registrados no site</h2>${[['Visitou a página', 'page_view', f.page_view], ['Começou o formulário', 'form_start', f.form_start], ['Virou lead', 'generate_lead', f.generate_lead]].map(([l, e, v]) => `<div class="rank"><span>${l} <span class="note">(${e})</span></span><div class="track"><i style="width:${Math.min(100, 100 * v / fmax)}%"></i></div><b>${num(v)}</b></div>`).join('')}
      <p class="note">Os mesmos eventos vão para o dataLayer, no formato que o Google Tag Manager lê.</p></section>`;
  },
};

/* Eventos */
views.eventos = {
  html() {
    return head('Eventos', 'Inscrição, ingresso, check-in e retorno de cada evento.', '<a href="landing.html?utm_source=evento&utm_medium=offline&utm_campaign=summit_2026#evento"><button class="btn">Fazer uma inscrição</button></a>')
      + data.events.map((e) => {
        const past = new Date(e.starts_at) < new Date(), pct = Math.min(100, 100 * e.registered / e.capacity);
        return `<section class="panel event"><h2>${esc(e.name)}</h2><p class="note">${new Date(e.starts_at).toLocaleDateString('pt-BR', { dateStyle: 'long' })}, ${esc(e.location)} <span class="pill ${past ? '' : 'info'}">${past ? 'Encerrado' : 'Inscrições abertas'}</span></p>
          <div class="track"><i style="width:${pct}%"></i></div>
          <div class="nums"><span><b>${num(e.registered)}/${num(e.capacity)}</b>inscritos</span><span><b>${num(e.checked_in)}</b>check-ins</span><span><b>${past && e.attendance_rate != null ? num(e.attendance_rate) + '%' : '—'}</b>presença</span><span><b>${num(e.customers)}</b>clientes</span><span><b>${brl(e.revenue, 0)}</b>receita</span><span><b>${brl(e.cost, 0)}</b>custo</span></div></section>`;
      }).join('')
      + `<section class="panel"><h2>Check-in da equipe</h2><p class="note">Exige a chave de administrador, enviada só no cabeçalho da requisição.</p><form id="checkin" style="max-width:420px;margin-top:12px"><label>Código do ingresso<input name="code" placeholder="TKT-" required></label><label>Chave de administrador<input name="key" type="password" autocomplete="off" required></label><button class="btn">Fazer check-in</button></form><p id="ci" role="status"></p></section>`;
  },
  bind(el) {
    $('#checkin', el).onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await api('/events/checkin', { method: 'POST', headers: { 'x-admin-key': e.target.key.value }, body: JSON.stringify({ ticket_code: e.target.code.value }) }); $('#ci').textContent = `Check-in feito: ${r.name}`; }
      catch (err) { $('#ci').textContent = err.body?.outcome === 'already_checked_in' ? 'Este ingresso já fez check-in.' : 'Não foi possível: ' + err.message; }
    };
  },
};

/* Como foi feito: arquitetura e, com franqueza, o estado de cada requisito. */
const STATUS = { ok: ['Funcionando', 'good'], sim: ['Simulado', 'warn'], prep: ['Preparado', 'info'], no: ['Fora deste projeto', ''] };
const REQS = [
  ['Agentes de IA e arquitetura de agente', 'ok', 'Agente com ferramentas no Workers AI, regras como garantia e servidor MCP para usar com Claude. Adaptador da API do Claude pronto e desligado, por ser paga.'],
  ['APIs, webhooks e JSON', 'ok', 'API REST própria e webhook com assinatura HMAC.'],
  ['n8n', 'ok', 'Fluxo testado de ponta a ponta em instalação local.'],
  ['Make', 'ok', 'Cenário ativo que recebe um formulário e chama a API.'],
  ['Zapier', 'no', 'Webhooks no Zapier exigem plano pago. Make e n8n cumprem o papel de graça.'],
  ['HubSpot CRM', 'sim', 'Propriedades e 5 contatos fictícios criados. O envio pela API roda em simulação.'],
  ['Banco de dados, SQL e Supabase', 'ok', 'Postgres com RLS, funções SQL e rotina diária agendada.'],
  ['Google Ads e Meta Ads', 'sim', 'Dados fictícios e importação por CSV em Python.'],
  ['UTMs, eventos e atribuição', 'ok', 'Tracker próprio com primeiro e último toque.'],
  ['GA4 e Google Tag Manager', 'prep', 'Eventos no dataLayer e carregador pronto. Falta informar os IDs de uma conta Google.'],
  ['JavaScript e Python', 'ok', 'API em TypeScript, painel em JavaScript, scripts em Python.'],
  ['Hospedagem, segurança e custo', 'ok', 'Vercel e Supabase gratuitos, limite de requisições, segredos fora do código.'],
  ['Testes, documentação e Git', 'ok', 'Testes unitários e de ponta a ponta, documentação em docs/ e histórico em Git.'],
];
views.como = {
  html() {
    const col = (title, items) => `<div><h3>${title}</h3>${items.map(([a, b]) => `<span>${a}<small>${b}</small></span>`).join('')}</div>`;
    const flow = (names) => `<div class="flow">${names.map((n) => `<span>${n}</span>`).join('<s>›</s>')}</div>`;
    return head('Como foi feito', 'Arquitetura, automações e o que cada requisito da vaga tem de concreto aqui. Custo mensal: zero.')
      + `<section class="panel"><h2>Arquitetura</h2><div class="arch">
        ${col('Entradas', [['Landing page', 'formulários e UTMs'], ['Make e n8n', 'webhooks'], ['CSV de mídia', 'script Python']])}
        ${col('Processamento', [['Edge Function', 'validação, limites, HMAC'], ['Qualificação', 'regras mais IA'], ['Agente', 'ferramentas e regras']])}
        ${col('Dados e IA', [['Supabase Postgres', 'RLS e funções SQL'], ['Workers AI', 'Llama 3.3 70B'], ['pg_cron', 'rotina diária']])}
        ${col('Saídas', [['Este painel', 'Vercel'], ['HubSpot', 'contatos e UTMs'], ['Relatório semanal', 'Python']])}</div></section>
      <div class="split"><section class="panel"><h2>Automação no Make</h2>${flow(['Webhook do formulário', 'HTTP POST na API', 'Lead qualificado'])}<p class="note">Cenário ativo, sem dados sensíveis no repositório.</p></section>
      <section class="panel"><h2>Automação no n8n</h2>${flow(['Webhook', 'Normaliza os campos', 'Assina com HMAC', 'API'])}<p class="note">Arquivo importável em automations/n8n.</p></section></div>
      <section class="panel"><h2>Requisitos da vaga</h2><div class="scroll"><table class="req"><thead><tr><th>Requisito</th><th>Estado</th><th>O que existe</th></tr></thead><tbody>${REQS.map(([r, s, d]) => `<tr><td><strong>${r}</strong></td><td><span class="pill ${STATUS[s][1]}">${STATUS[s][0]}</span></td><td>${d}</td></tr>`).join('')}</tbody></table></div></section>`;
  },
};

/* Modo apresentação: roteiro de seis passos, navegável com as setas do teclado. */
const TOUR = [
  ['painel', 'O problema', 'Marketing precisa ver investimento, leads e retorno no mesmo lugar e saber onde agir.'],
  ['ao-vivo', 'Um lead de verdade', 'Envie o perfil CFO. Depois, o mesmo e-mail de novo e os dados inválidos.'],
  ['agente', 'O agente', 'Pergunte onde há desperdício. As regras calculam, o modelo explica.'],
  ['atribuicao', 'Atribuição', 'O canal que apresenta a marca nem sempre é o que fecha.'],
  ['eventos', 'Eventos', 'Do ingresso ao check-in e à receita que o evento gerou.'],
  ['como', 'Arquitetura e honestidade', 'O que funciona, o que é simulado e o que vem depois, com custo zero.'],
];
let step = -1;
function tour(i) {
  const box = $('#tour');
  step = i < 0 || i >= TOUR.length ? -1 : i;
  box.hidden = step < 0;
  if (step < 0) return;
  const [tab, title, text] = TOUR[step];
  box.innerHTML = `<div><h3>${step + 1} de ${TOUR.length}: ${title}</h3><p>${text}</p></div><button data-go="-1">Sair</button>${step ? `<button data-go="${step - 1}">Voltar</button>` : ''}<button class="gold" data-go="${step + 1}">${step === TOUR.length - 1 ? 'Concluir' : 'Avançar'}</button>`;
  $$('[data-go]', box).forEach((b) => b.onclick = () => tour(Number(b.dataset.go)));
  location.hash = tab;
  scrollTo({ top: 0 });
}

$('#present').onclick = () => tour(0);
addEventListener('keydown', (e) => {
  if (step < 0 || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight') tour(step + 1);
  if (e.key === 'ArrowLeft' && step) tour(step - 1);
  if (e.key === 'Escape') tour(-1);
});
addEventListener('hashchange', render);
$('#days').onchange = async () => { agent.answer = undefined; data = null; render(); await load(); render(); };
render();
load().then(render);
