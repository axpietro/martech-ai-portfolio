import { $, $$, api, brl, busy, esc, num, PLATFORM, state, toast } from './ui.js';
import { periodPicker } from './hoje.js';

let sort = 'spend', draft = null;
const COLS = [['spend', 'Investido', brl], ['clicks', 'Cliques', num], ['ctr', 'CTR', (v) => v == null ? '–' : num(v) + '%'], ['leads', 'Leads', num],
  ['cpl', 'Custo por lead', (v) => brl(v, 2)], ['customers', 'Clientes', num], ['revenue', 'Receita', brl], ['roas', 'Retorno', (v) => v == null ? '–' : num(v) + 'x']];

function table() {
  const list = [...state.data.campaigns].sort((a, b) => Number(b[sort] ?? -1) - Number(a[sort] ?? -1));
  return `<table><thead><tr><th>Campanha</th><th class="num">Verba por dia</th>${COLS.map(([k, l]) => `<th class="num" aria-sort="${sort === k ? 'descending' : 'none'}"><button data-sort="${k}">${l}</button></th>`).join('')}</tr></thead>
  <tbody>${list.map((c) => `<tr><td><b>${esc(c.campaign)}</b><small>${esc(PLATFORM[c.platform])}${c.status !== 'active' ? ' · encerrada' : ''}</small></td><td class="num">${Number(c.daily_budget) ? brl(c.daily_budget) : '–'}</td>${COLS.map(([k, , f]) => `<td class="num">${Number(c.spend) === 0 && ['spend', 'clicks', 'ctr', 'cpl', 'roas'].includes(k) ? '–' : f(c[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function review(r) {
  if (!r) return '';
  const tone = r.score >= 70 ? 'good' : r.score >= 45 ? 'warn' : 'crit';
  return `<div class="review"><p><span class="grade ${tone}">${num(r.score)}</span>${esc(r.verdict)}</p>
    ${r.strengths.length ? `<ul class="plus">${r.strengths.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${r.problems.length ? `<ul class="minus">${r.problems.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${r.rewrite ? `<div class="rewrite"><small>Sugestão</small><b>${esc(r.rewrite.headline)}</b><span>${esc(r.rewrite.body)}</span><em>${esc(r.rewrite.cta)}</em></div>` : ''}</div>`;
}

export default {
  html() {
    const d = state.data;
    const revenue = d.attribution.filter((a) => Number(a.first_touch_revenue) || Number(a.last_touch_revenue));
    const max = Math.max(...d.attribution.flatMap((a) => [Number(a.first_touch_revenue), Number(a.last_touch_revenue)]), 1);
    const paid = d.campaigns.filter((c) => c.platform !== 'event');
    return `<header class="page"><div><p>${num(d.campaigns.length)} campanhas</p><h1>Campanhas</h1></div>${periodPicker()}</header>
    <section class="card scroll" id="table">${table()}</section>
    <div class="cols even">
      <section class="card pad"><h2>De onde vem a receita</h2>
        <div class="legend"><span class="first">Primeiro contato</span><span class="last">Último antes de converter</span></div>
        <ul class="attribution">${revenue.map((a) => `<li><span>${esc(a.channel)}</span><div><i class="first" style="width:${(100 * a.first_touch_revenue) / max}%"></i><b>${brl(a.first_touch_revenue)}</b></div><div><i class="last" style="width:${(100 * a.last_touch_revenue) / max}%"></i><b>${brl(a.last_touch_revenue)}</b></div></li>`).join('') || '<li class="muted">Sem conversões no período.</li>'}</ul></section>
      <section class="card pad"><h2>Link de campanha</h2>
        <form id="utm" class="grid2"><label>Campanha<select name="c">${paid.map((c) => `<option value="${c.campaign_id}">${esc(c.campaign)}</option>`).join('')}</select></label><label>Variação do anúncio<input name="content" placeholder="video-30s" maxlength="40"></label></form>
        <output id="link" class="link-out"></output><div class="row"><button class="primary" id="copy">Copiar link</button><a class="button" id="visit" target="_blank" rel="noopener">Abrir</a></div></section>
    </div>
    <div class="cols even">
      <section class="card pad"><h2>Anúncios no ar</h2><ul class="ads">${d.creatives.map((c) => `<li data-id="${c.id}">
        <div><b>${esc(c.headline)}</b><span>${esc(c.body)}</span><small>${esc(c.campaigns.name)} · ${c.impressions ? num((100 * c.clicks) / c.impressions) + '% de cliques' : 'ainda não publicado'}</small></div>
        ${c.review ? `<span class="grade ${c.review.score >= 70 ? 'good' : c.review.score >= 45 ? 'warn' : 'crit'}" title="${esc(c.review.verdict)}">${num(c.review.score)}</span>` : '<button data-review>Avaliar</button>'}</li>`).join('')}</ul></section>
      <section class="card pad" id="studio"><h2>Testar um anúncio</h2>
        <form id="ad"><label>Título<input name="headline" maxlength="80" required value="${esc(draft?.headline)}"></label><label>Texto<textarea name="body" rows="3" maxlength="250" required>${esc(draft?.body)}</textarea></label><label>Botão<input name="cta" maxlength="30" value="${esc(draft?.cta)}"></label><button class="primary">Avaliar com IA</button></form>
        <div id="result" aria-live="polite">${review(draft?.review)}</div></section>
    </div>`;
  },
  bind(root) {
    const bindSort = () => $$('[data-sort]', root).forEach((b) => { b.onclick = () => { sort = b.dataset.sort; $('#table', root).innerHTML = table(); bindSort(); }; });
    bindSort();

    const utm = $('#utm', root), out = $('#link', root);
    const build = () => {
      const c = state.data.campaigns.find((x) => String(x.campaign_id) === utm.c.value);
      const source = { google_ads: ['google', 'cpc'], meta_ads: ['facebook', 'paid_social'], linkedin_ads: ['linkedin', 'paid_social'], email: ['newsletter', 'email'] }[c.platform] ?? ['outro', 'referral'];
      const url = new URL('landing.html', location.href);
      url.hash = '';
      url.searchParams.set('utm_source', source[0]);
      url.searchParams.set('utm_medium', source[1]);
      url.searchParams.set('utm_campaign', c.utm_campaign ?? c.campaign.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_'));
      const content = utm.content.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
      if (content) url.searchParams.set('utm_content', content);
      out.textContent = url.href;
      $('#visit', root).href = url.href;
    };
    utm.oninput = build;
    utm.onsubmit = (e) => e.preventDefault();
    build();
    $('#copy', root).onclick = async () => {
      try { await navigator.clipboard.writeText(out.textContent); toast('Link copiado.'); } catch { toast('Selecione o link e copie.', true); }
    };

    const ad = $('#ad', root);
    const run = (button, id) => busy(button, 'Avaliando', async () => {
      const data = { id, ...Object.fromEntries(new FormData(ad)) };
      const r = await api('/creatives/review', { body: data });
      draft = { ...data, review: r };
      const saved = state.data.creatives.find((c) => c.id === id);
      if (saved) saved.review = r;
      const box = $('#result');
      if (box) box.innerHTML = review(r);
    });
    ad.onsubmit = (e) => { e.preventDefault(); run($('button', ad)); };
    $$('[data-review]', root).forEach((button) => {
      button.onclick = () => {
        const c = state.data.creatives.find((x) => x.id === Number(button.closest('li').dataset.id));
        ad.headline.value = c.headline; ad.body.value = c.body; ad.cta.value = c.cta;
        $('#result', root).innerHTML = '';
        $('#studio', root).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        run(button, c.id);
      };
    });
  },
};
