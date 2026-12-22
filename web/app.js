import { $, $$, api, askKey, esc, key, state, toast } from './ui.js';
import hoje from './hoje.js';
import leads, { openLead } from './leads.js';
import campanhas from './campanhas.js';
import automacoes from './automacoes.js';
import eventos from './eventos.js';

const views = { hoje, leads, campanhas, automacoes, eventos };
const ICONS = {
  hoje: '<path d="M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 14l3 3 5-6"/>',
  leads: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5.5a3.5 3.5 0 010 6M17.5 14.5c2.1.8 3.5 2.9 3.5 5.5"/>',
  campanhas: '<path d="M4 20V11M10 20V4M16 20v-6M22 20H2"/>',
  automacoes: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H15a3 3 0 010 6H9a3 3 0 000 6h6.5"/>',
  eventos: '<path d="M3 8a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4zM14 6v12"/>',
};
$$('[data-icon]').forEach((el) => { el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[el.dataset.icon]}</svg>`; });

const main = $('#main');
const current = () => { const n = location.hash.slice(1).split('/')[0]; return n in views ? n : 'hoje'; };

export function render() {
  const name = current();
  $$('nav a').forEach((a) => a.removeAttribute('aria-current'));
  $(`nav a[href="#${name}"]`).setAttribute('aria-current', 'page');
  if (!state.data) return;
  const view = views[name];
  main.innerHTML = view.html();
  view.bind(main);
  const pending = state.data.actions.filter((a) => a.status === 'pending').length;
  $('#badge').hidden = !pending;
  $('#badge').textContent = pending;
}

// Recarrega os dados do banco e redesenha a tela atual.
let asked = 0;
export async function refresh() {
  const mine = ++asked;
  main.setAttribute('aria-busy', 'true');
  try {
    const data = await api('/app?days=' + state.days);
    if (mine !== asked) return; // chegou uma resposta antiga: a mais nova vence
    state.data = data;
    main.removeAttribute('aria-busy');
    render();
  } catch (e) {
    if (mine !== asked) return;
    main.removeAttribute('aria-busy');
    if (state.data) return toast(e.message, true);
    main.innerHTML = `<div class="empty"><h2>Não foi possível carregar</h2><p>${esc(e.message)}</p><button class="primary" id="retry">Tentar de novo</button></div>`;
    $('#retry').onclick = () => location.reload();
  }
}

function route() {
  $('#drawer').hidden = true;
  render();
  const [, id] = location.hash.slice(1).split('/');
  if (current() === 'leads' && id) openLead(Number(id));
  window.scrollTo(0, 0);
}

const operator = $('#operator');
const label = () => { operator.textContent = key.get() ? 'Sair do modo operador' : 'Entrar como operador'; };
operator.onclick = async () => { if (key.get()) { key.set(null); label(); } else await askKey(); };
document.addEventListener('prumo:key', label);
state.refresh = refresh;
document.addEventListener('change', (e) => {
  if (e.target.name === 'days') { state.days = Number(e.target.value); refresh(); }
});
addEventListener('hashchange', route);
label();
await refresh();
route();
