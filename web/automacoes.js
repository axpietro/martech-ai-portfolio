import { $, $$, api, busy, esc, moment, num, state, toast } from './ui.js';

const SOURCE = { make: 'Make', n8n: 'n8n', formulario: 'Formulário', 'webhook:e2e': 'Webhook' };
const source = (s) => SOURCE[s] ?? (s.startsWith('evento:') ? 'Inscrição em evento' : s.startsWith('webhook:') ? 'Webhook' : s);
const open = new Set();

function runs(list) {
  if (!list.length) return '<p class="muted pad">Nenhuma execução ainda. Envie um contato para ver a primeira.</p>';
  // Recusas seguidas viram uma linha só, para não esconder os contatos que entraram.
  const rows = [];
  for (const r of list) {
    const last = rows.at(-1);
    if (r.status === 'error' && last?.status === 'error') last.times += 1;
    else rows.push({ ...r, times: 1 });
  }
  return `<ul class="runs">${rows.map((r) => `<li><details data-run="${r.id}" ${open.has(r.id) ? 'open' : ''}>
    <summary><span class="dot ${r.status === 'success' ? 'good' : 'crit'}" title="${r.status === 'success' ? 'Concluída' : 'Falhou'}"></span><b>${esc(source(r.source))}</b>
      <span>${r.lead ? esc(r.lead.name) + (r.lead.company ? ', ' + esc(r.lead.company) : '') : r.times > 1 ? r.times + ' contatos recusados' : 'Contato recusado'}</span>
      <span class="num">${r.duration_ms != null ? num(r.duration_ms / 1000) + ' s' : ''}</span><time>${moment(r.created_at)}</time></summary>
    <ol class="steps">${r.steps.map((s) => `<li class="${s.status === 'error' ? 'crit' : ''}"><b>${esc(s.name)}</b><span>${esc(s.name === 'Recebido' ? source(s.detail) : s.detail)}</span><time>${s.ms != null ? num(s.ms) + ' ms' : ''}</time></li>`).join('')}</ol>
    ${r.lead_id && r.lead ? `<a href="#leads/${r.lead_id}">Ver o lead</a>` : ''}</details></li>`).join('')}</ul>`;
}

const bindRuns = (root) => $$('[data-run]', root).forEach((d) => { d.ontoggle = () => { d.open ? open.add(Number(d.dataset.run)) : open.delete(Number(d.dataset.run)); }; });

export default {
  html() {
    const make = state.data.integrations.make;
    return `<header class="page"><div><p>Cada contato que entra, passo a passo</p><h1>Automações</h1></div></header>
    <div class="cols">
      <section class="card"><div class="row between pad"><h2>Execuções</h2><button id="reload">Atualizar</button></div><div id="runs">${runs(state.data.runs)}</div></section>
      <div class="stack">
        <section class="card pad"><div class="row between"><h2>Captura pelo Make</h2><span class="tag ${make ? 'good' : ''}">${make ? 'Ativa' : 'Desligada'}</span></div>
          <ol class="flow"><li>Webhook</li><li>Make</li><li>API</li><li>IA</li><li>Vendedor</li></ol>
          <form id="send"><div class="grid2"><label>Nome<input name="name" required value="Helena Prado"></label><label>Empresa<input name="company" value="Vértice Logística"></label>
            <label>Cargo<input name="job_title" value="Diretora Financeira"></label><label>Colaboradores<input name="company_size" type="number" min="1" value="320"></label></div>
            <label>Mensagem<textarea name="message" rows="3" maxlength="300">Precisamos controlar as despesas de viagem. Podem mandar uma proposta?</textarea></label>
            <button class="primary" ${make ? '' : 'disabled'}>Enviar contato</button></form></section>
      </div>
    </div>`;
  },
  bind(root) {
    bindRuns(root);
    const paint = (list) => { state.data.runs = list; const box = document.getElementById('runs'); if (box) { box.innerHTML = runs(list); bindRuns(box); } };
    $('#reload', root).onclick = (e) => busy(e.currentTarget, 'Atualizando', async () => paint(await api('/runs')));
    const form = $('#send', root);
    form.onsubmit = (e) => {
      e.preventDefault();
      busy($('button', form), 'Aguardando o Make', async () => {
        const top = Math.max(0, ...state.data.runs.map((r) => r.id));
        await api('/automations/send', { body: Object.fromEntries(new FormData(form)) });
        // O Make responde de imediato e processa em seguida: espera a execução aparecer no banco.
        for (let i = 0; i < 15; i++) {
          await new Promise((ok) => setTimeout(ok, 2000));
          const list = await api('/runs');
          const fresh = list.find((r) => r.id > top && r.source === 'make');
          if (fresh) {
            open.add(fresh.id);
            paint(list);
            toast('Contato processado pelo Make.');
            return;
          }
        }
        toast('O Make ainda está processando. Atualize em instantes.', true);
      });
    };
  },
};
