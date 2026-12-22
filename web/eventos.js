import { $, $$, api, brl, busy, day, esc, moment, num, state, toast, withKey } from './ui.js';

let selected = null;

function people(slug) {
  const list = state.data.registrations.filter((r) => r.slug === slug);
  if (!list.length) return '<p class="muted pad">Ainda não há inscritos.</p>';
  return `<table><thead><tr><th>Participante</th><th>Empresa</th><th>Inscrição</th><th>Presença</th></tr></thead><tbody>${list.map((r) => `<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.company)}</td><td>${moment(r.at)}</td><td>${r.checked_in_at ? '<span class="tag good">Presente</span>' : '<span class="tag">Aguardando</span>'}</td></tr>`).join('')}</tbody></table>`;
}

export default {
  html() {
    const events = state.data.events;
    // Abre no próximo evento futuro.
    selected ??= (events.find((e) => new Date(e.starts_at) > new Date()) ?? events.at(-1))?.slug;
    return `<header class="page"><div><p>Inscrições, presença e retorno</p><h1>Eventos</h1></div></header>
    <div class="events">${events.map((e) => {
      const past = new Date(e.starts_at) < new Date();
      return `<button class="card event" data-slug="${esc(e.slug)}" aria-pressed="${e.slug === selected}">
        <span class="tag ${past ? '' : 'good'}">${past ? 'Realizado' : 'Inscrições abertas'}</span><h2>${esc(e.name)}</h2><p class="muted">${day(e.starts_at)} · ${esc(e.location)}</p>
        <div class="meter"><i style="width:${Math.min(100, (100 * e.registered) / e.capacity)}%"></i></div>
        <dl><div><dt>Inscritos</dt><dd>${num(e.registered)}<small> de ${num(e.capacity)}</small></dd></div><div><dt>Presentes</dt><dd>${num(e.checked_in)}</dd></div><div><dt>Receita</dt><dd>${brl(e.revenue)}</dd></div><div><dt>Custo</dt><dd>${brl(e.cost)}</dd></div></dl></button>`;
    }).join('')}</div>
    <div class="cols">
      <section class="card scroll">${people(selected)}</section>
      <div class="stack"><section class="card pad"><h2>Check-in</h2><form id="checkin"><label>Código do ingresso<input name="code" placeholder="TKT-" required autocomplete="off" maxlength="20"></label><button class="primary">Confirmar presença</button></form><p id="checked" role="status"></p></section>
        <section class="card pad"><h2>Inscrição pelo site</h2><a class="button" href="landing.html?utm_source=prumo&utm_medium=referral&utm_campaign=workshop#workshop" target="_blank" rel="noopener">Abrir página do evento</a></section></div>
    </div>`;
  },
  bind(root) {
    $$('[data-slug]', root).forEach((b) => { b.onclick = () => { selected = b.dataset.slug; root.innerHTML = this.html(); this.bind(root); }; });
    const form = $('#checkin', root);
    form.onsubmit = (e) => {
      e.preventDefault();
      busy($('button', form), 'Conferindo', () => withKey(async () => {
        try {
          const r = await api('/events/checkin', { admin: true, body: { ticket_code: form.code.value.trim() } });
          toast(`Presença confirmada: ${r.name}.`);
          form.reset();
          await state.refresh();
        } catch (err) {
          if (err.status === 409) throw new Error('Esse ingresso já fez check-in.');
          throw err;
        }
      }));
    };
  },
};
