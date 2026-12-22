import { $, $$, api, busy, day, esc, HEAT, moment, num, origin, STAGE, state, toast, withKey } from './ui.js';

const filter = { q: '', heat: '', stage: '' };
const EVENT = { page_view: 'Visitou a página', form_start: 'Começou o formulário', generate_lead: 'Enviou o formulário', event_registration: 'Inscreveu-se no evento', cta_click: 'Clicou no botão', ad_click: 'Clicou no anúncio' };
const score = (l) => `<span class="score ${l.temperature}"><i style="--v:${l.score}"></i>${l.score}</span>`;

function rows() {
  const q = filter.q.toLowerCase();
  const list = state.data.leads.filter((l) => (!q || `${l.name} ${l.company} ${l.job_title}`.toLowerCase().includes(q))
    && (!filter.heat || l.temperature === filter.heat) && (!filter.stage || l.status === filter.stage));
  if (!list.length) return '<tr><td colspan="6" class="muted">Nenhum lead com esses filtros.</td></tr>';
  return list.map((l) => `<tr data-id="${l.id}" tabindex="0">
    <td><b>${esc(l.name)}</b><small>${esc([l.job_title, l.company].filter(Boolean).join(', ') || l.email)}</small></td>
    <td>${score(l)}</td><td><span class="tag">${STAGE[l.status] ?? esc(l.status)}</span></td>
    <td>${esc(origin(l.utm_source, l.utm_medium))}</td><td>${esc(l.owner ?? '–')}</td><td class="num">${day(l.created_at)}</td></tr>`).join('');
}

export async function openLead(id) {
  const box = document.getElementById('drawer');
  box.hidden = false;
  box.innerHTML = '<aside><div class="loading"><i></i>Carregando</div></aside>';
  const close = () => { box.hidden = true; if (location.hash.includes('/')) history.replaceState(null, '', '#leads'); };
  box.onclick = (e) => { if (e.target === box) close(); };
  document.onkeydown = (e) => { if (e.key === 'Escape' && !box.hidden) close(); };
  try {
    const l = await api('/leads/' + id);
    const reasons = String(l.qualification_reason ?? '').split('; ').filter((r) => r.startsWith('+'));
    const timeline = [
      ...l.events.map((e) => ({ at: e.occurred_at, title: EVENT[e.event_name] ?? e.event_name, note: [e.page_url, e.utm_source && origin(e.utm_source, e.utm_medium), e.utm_campaign].filter(Boolean).join(' · ') })),
      ...l.registrations.flatMap((r) => [{ at: r.at, title: 'Inscrição: ' + r.name, note: '' }, ...(r.checked_in_at ? [{ at: r.checked_in_at, title: 'Check-in: ' + r.name, note: '' }] : [])]),
      { at: l.created_at, title: 'Virou lead', note: origin(l.utm_source, l.utm_medium) },
    ].sort((a, b) => a.at.localeCompare(b.at));
    const crm = l.hubspot_synced_at ? `<p class="tag good">No HubSpot desde ${moment(l.hubspot_synced_at)}</p>`
      : state.data.integrations.hubspot === 'live' ? '<button class="primary" id="push">Enviar ao HubSpot</button>'
      : '<p class="muted">HubSpot ainda não conectado.</p>';
    box.innerHTML = `<aside aria-label="Ficha do lead"><button class="close" aria-label="Fechar">✕</button>
      <h2>${esc(l.name)}</h2><p class="muted">${esc([l.job_title, l.company].filter(Boolean).join(', '))}<br>${esc(l.email)}${l.company_size ? ` · ${num(l.company_size)} colaboradores` : ''}</p>
      <div class="row">${score(l)}<span class="tag">${HEAT[l.temperature]}</span><span class="tag">${STAGE[l.status]}</span><span class="tag">${esc(l.owner ?? 'sem responsável')}</span></div>
      ${reasons.length ? `<h3>Por que essa nota</h3><ul class="reasons">${reasons.map((r) => { const [p, ...t] = r.split(' '); return `<li><b>${esc(p)}</b>${esc(t.join(' '))}</li>`; }).join('')}</ul>` : ''}
      <h3>Jornada</h3><ol class="timeline">${timeline.map((t) => `<li><time>${moment(t.at)}</time><b>${esc(t.title)}</b>${t.note ? `<small>${esc(t.note)}</small>` : ''}</li>`).join('')}</ol>
      ${crm}</aside>`;
    $('.close', box).onclick = close;
    $('.close', box).focus();
    const push = $('#push', box);
    if (push) push.onclick = () => busy(push, 'Enviando', () => withKey(async () => {
      const r = await api(`/leads/${id}/hubspot`, { admin: true });
      if (r.error) throw new Error('HubSpot recusou: ' + r.error);
      toast('Contato enviado ao HubSpot.');
      openLead(id);
    }));
  } catch (e) { close(); toast(e.message, true); }
}

function newLead() {
  const m = $('#modal');
  m.innerHTML = `<form><h2>Novo lead</h2><div class="grid2">
    <label>Nome<input name="name" required></label><label>E-mail<input name="email" type="email" placeholder="nome@empresa.example" required></label>
    <label>Empresa<input name="company"></label><label>Cargo<input name="job_title"></label>
    <label>Colaboradores<input name="company_size" type="number" min="1"></label><label>Origem<select name="utm_source"><option value="indicacao">Indicação</option><option value="outbound">Prospecção</option><option value="evento">Evento</option></select></label></div>
    <label>O que a pessoa pediu<textarea name="message" rows="2" maxlength="1000"></textarea></label>
    <div class="row end"><button type="button" data-close>Cancelar</button><button class="primary">Salvar e qualificar</button></div></form>`;
  m.onclose = null;
  m.showModal();
  $('[data-close]', m).onclick = () => m.close();
  const form = $('form', m);
  form.onsubmit = (e) => {
    e.preventDefault();
    busy($('.primary', form), 'Qualificando', async () => {
      const r = await api('/leads', { body: Object.fromEntries(new FormData(form)) });
      m.close();
      toast(r.outcome === 'created' ? 'Lead salvo e qualificado.' : 'Esse e-mail já existia. Dados atualizados.');
      await state.refresh();
    });
  };
}

export default {
  html() {
    const options = (map, value, all) => `<option value="">${all}</option>` + Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${v}</option>`).join('');
    return `<header class="page"><div><p>${num(state.data.leads.length)} mais recentes</p><h1>Leads</h1></div><button class="primary" id="new">Novo lead</button></header>
    <div class="filters"><input type="search" id="q" placeholder="Buscar por nome, empresa ou cargo" value="${esc(filter.q)}" aria-label="Buscar">
      <select id="heat" aria-label="Temperatura">${options(HEAT, filter.heat, 'Qualquer temperatura')}</select>
      <select id="stage" aria-label="Etapa">${options(STAGE, filter.stage, 'Qualquer etapa')}</select></div>
    <section class="card scroll"><table class="clickable"><thead><tr><th>Contato</th><th>Nota</th><th>Etapa</th><th>Origem</th><th>Responsável</th><th class="num">Chegou</th></tr></thead><tbody id="rows">${rows()}</tbody></table></section>`;
  },
  bind(root) {
    const body = $('#rows', root);
    const open = () => $$('tr[data-id]', body).forEach((tr) => {
      const go = () => { history.replaceState(null, '', '#leads/' + tr.dataset.id); openLead(Number(tr.dataset.id)); };
      tr.onclick = go;
      tr.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    });
    for (const [id, field] of [['q', 'q'], ['heat', 'heat'], ['stage', 'stage']]) {
      $('#' + id, root).oninput = (e) => { filter[field] = e.target.value; body.innerHTML = rows(); open(); };
    }
    $('#new', root).onclick = newLead;
    open();
  },
};
