import { $, $$, api, bindCharts, brl, busy, chart, esc, num, PLATFORM, state, toast } from './ui.js';

const TOOL = { attribution: 'atribuição', daily_trend: 'tendência semanal', lead_quality: 'qualidade dos leads' };
const APPROVE = { cut_budget: 'Aprovar corte', scale_budget: 'Aprovar aumento', refresh_creative: 'Criar variações', follow_up: 'Marcar para vendas' };
const PRIORITY = { alta: 'crit', media: 'warn', baixa: 'good' };
let answer = null, question = '';

export const periodPicker = () => `<label class="period">Período<select name="days">${[7, 30, 90]
  .map((d) => `<option value="${d}" ${d === state.days ? 'selected' : ''}>Últimos ${d} dias</option>`).join('')}</select></label>`;

function metric(label, field, fmt, better) {
  const now = state.data.totals[field], before = state.data.previous_totals[field];
  // Sem venda no período o retorno não é zero, é desconhecido: a venda leva semanas para fechar.
  const unsold = field === 'roas' && !now;
  let delta = `<em>${unsold ? 'sem vendas no período' : 'sem base anterior'}</em>`;
  if (!unsold && now != null && before) {
    const p = ((now - before) / before) * 100;
    const tone = better ? ((p > 0) === (better === 'up') ? 'good' : 'crit') : '';
    delta = `<em class="${tone}">${p >= 0 ? '↑' : '↓'} ${Math.abs(p).toFixed(0)}% que o período anterior</em>`;
  }
  return `<div class="metric"><span>${label}</span><b>${unsold ? '–' : fmt(now)}</b>${delta}</div>`;
}

function decision(a) {
  return `<li class="decision ${PRIORITY[a.priority] ?? 'warn'}" data-id="${a.id}">
    <div><h3>${esc(a.title)}</h3><p class="where">${esc(a.campaigns.name)} <span>${esc(PLATFORM[a.campaigns.platform])}</span></p>
    <p class="why"><strong>${esc(a.problem)}.</strong> ${esc(a.evidence)}.</p></div>
    <div class="row"><button class="primary" data-verb="approve">${APPROVE[a.kind]}</button><button data-verb="dismiss">Dispensar</button></div></li>`;
}

function done(a) {
  const variants = a.payload?.variants?.map((v) => `<li><b>${esc(v.headline)}</b> ${esc(v.body)}</li>`).join('');
  return `<li data-id="${a.id}"><div><span class="tag ${a.status === 'applied' ? 'good' : ''}">${a.status === 'applied' ? 'Aprovada' : 'Dispensada'}</span> ${esc(a.title)}
    <small>${esc(a.campaigns.name)}</small>${variants ? `<ul class="variants">${variants}</ul>` : ''}</div>
    <button class="link" data-verb="undo">Desfazer</button></li>`;
}

function answerBox() {
  if (!answer) return '';
  const used = [...new Set(answer.steps.map((s) => TOOL[s.tool] ?? s.tool))];
  return `<div class="answer"><p>${esc(answer.summary)}</p><ul>${answer.actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
    <small>${used.length ? 'Consultou ' + esc(used.join(' e ')) + '. ' : ''}${esc(answer.caveats)}</small></div>`;
}

export default {
  html() {
    const d = state.data;
    const pending = d.actions.filter((a) => a.status === 'pending');
    const decided = d.actions.filter((a) => a.status !== 'pending').slice(0, 5);
    const hour = new Date().getHours();
    const title = pending.length === 0 ? 'Nada esperando por você' : pending.length === 1 ? '1 decisão esperando você' : `${pending.length} decisões esperando você`;
    const funnel = [['Visitas no site', d.funnel.page_view], ['Começaram o formulário', d.funnel.form_start], ['Enviaram', d.funnel.generate_lead]];
    const top = Math.max(...funnel.map((f) => f[1]), 1);
    return `<header class="page"><div><p>${hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'}</p><h1>${title}</h1></div>${periodPicker()}</header>
    <div class="metrics">${metric('Investimento', 'spend', brl)}${metric('Leads de campanha', 'leads', num, 'up')}${metric('Custo por lead', 'cpl', (v) => brl(v, 2), 'down')}${metric('Retorno por real', 'roas', (v) => v == null ? '–' : num(v) + 'x', 'up')}</div>
    <div class="cols">
      <div class="stack">
        <section class="card">${pending.length ? `<ul class="decisions">${pending.map(decision).join('')}</ul>` : '<p class="muted pad">As campanhas estão dentro do esperado. Novas decisões aparecem aqui.</p>'}</section>
        <section class="card pad"><h2>Pergunte aos seus dados</h2>
          <form id="ask" class="ask"><input name="q" value="${esc(question)}" placeholder="Onde estou desperdiçando verba?" maxlength="300" aria-label="Pergunta"><button class="primary">Analisar</button></form>
          <div class="chips">${['Onde estou desperdiçando verba?', 'Qual canal traz os melhores clientes?', 'Por que o custo por lead subiu?'].map((q) => `<button type="button">${q}</button>`).join('')}</div>
          <div id="answer" aria-live="polite">${answerBox()}</div></section>
        ${decided.length ? `<section class="card pad"><h2>Decididas</h2><ul class="history">${decided.map(done).join('')}</ul></section>` : ''}
      </div>
      <div class="stack">
        <section class="card pad">${chart(d.daily, 'leads', 'Leads', num)}${chart(d.daily, 'spend', 'Investimento', brl)}</section>
        <section class="card pad"><h2>No site</h2><ul class="bars">${funnel.map(([l, v]) => `<li><span>${l}</span><b>${num(v)}</b><i style="width:${(100 * v) / top}%"></i></li>`).join('')}</ul></section>
      </div>
    </div>`;
  },
  bind(root) {
    bindCharts(root);
    $$('[data-verb]', root).forEach((button) => {
      button.onclick = () => {
        const id = button.closest('[data-id]').dataset.id, verb = button.dataset.verb;
        busy(button, verb === 'approve' ? 'Aplicando' : 'Salvando', async () => {
          await api(`/actions/${id}/${verb}`, { body: {} });
          toast(verb === 'approve' ? 'Feito. A alteração já vale na campanha.' : verb === 'undo' ? 'Desfeito.' : 'Decisão dispensada.');
          await state.refresh(); // o botão só volta depois que a tela mostra o novo estado
        });
      };
    });
    const form = $('#ask', root), input = form.q;
    const send = () => {
      question = input.value.trim() || input.placeholder;
      input.value = question;
      busy($('button', form), 'Analisando', async () => {
        answer = await api('/agent/analyze', { body: { question, days: state.days } });
        const box = $('#answer');
        if (box) box.innerHTML = answerBox();
      });
    };
    form.onsubmit = (e) => { e.preventDefault(); send(); };
    $$('.chips button', root).forEach((c) => { c.onclick = () => { input.value = c.textContent; send(); }; });
  },
};
