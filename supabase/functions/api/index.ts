import { analyze, performance, range } from './agent.ts';
import { clean, hmacHex, maskEmail, maskName, safeEqual, sha256Hex, totals, UTM_KEYS, validateLead } from './core.ts';
import { db, must, secret } from './db.ts';
import { syncHubSpot } from './hubspot.ts';
import { decide, HttpError, leadDetail, listRuns, overview, reviewAd, sendViaMake } from './product.ts';
import { ingestLead, publicLead } from './leads.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, x-admin-key, x-signature, x-source',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

async function limit(req: Request, scope: string, max: number) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'desconhecido';
  const bucket = `${scope}:${(await sha256Hex(ip)).slice(0, 16)}`; // nunca guardamos o IP
  if (!(await must(db.rpc('hit_rate_limit', { p_bucket: bucket, p_max: max })))) throw new HttpError(429, 'muitas requisições, aguarde 1 minuto');
}
async function admin(req: Request) {
  await limit(req, 'admin', 30);
  const expected = await secret('admin_key_sha256');
  const given = req.headers.get('x-admin-key') ?? '';
  if (!expected || !safeEqual(await sha256Hex(given), expected)) throw new HttpError(401, 'chave de administrador inválida');
}
async function body(req: Request): Promise<{ raw: string; data: any }> {
  const raw = await req.text();
  if (raw.length > 10_000) throw new HttpError(413, 'payload muito grande');
  // curl -d manda JSON com o tipo de formulário: o conteúdo decide.
  if (req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') && !raw.trimStart().startsWith('{')) return { raw, data: Object.fromEntries(new URLSearchParams(raw)) };
  try { return { raw, data: JSON.parse(raw || '{}') }; } catch { throw new HttpError(400, 'JSON inválido'); }
}

async function lead(data: unknown, source: string) {
  const { lead, errors } = validateLead(data);
  if (!lead) {
    await must(db.from('lead_ingestions').insert({ source, outcome: 'rejected', errors }));
    await must(db.from('runs').insert({ source, status: 'error', steps: [{ name: 'Recebido', detail: source }, { name: 'Validação', status: 'error', detail: Object.values(errors!).join(', ') }] }));
    return json({ error: 'validação falhou', fields: errors }, 422);
  }
  const { outcome, lead: saved } = await ingestLead(lead, source);
  return json({ outcome, lead: publicLead(saved) }, outcome === 'created' ? 201 : 200);
}

async function dashboard(days: number) {
  const r = range(days);
  const [campaigns, previous, daily, attribution, events, recent, ingestions, logs] = await Promise.all([
    performance(r.from, r.to), performance(r.prevFrom, r.prevTo),
    must(db.rpc('daily_performance', { p_from: r.from, p_to: r.to })),
    must(db.rpc('attribution_report', { p_from: r.from, p_to: r.to })),
    must(db.rpc('event_report')),
    must(db.from('leads').select('name,email,company,score,temperature,segment,status,utm_campaign,qualification_reason,qualified_by,submissions,hubspot_synced_at,created_at,sales_reps(name)').order('updated_at', { ascending: false }).limit(15)),
    must(db.from('lead_ingestions').select('source,outcome,errors,created_at').order('id', { ascending: false }).limit(10)),
    must(db.from('integration_logs').select('integration,action,status,created_at').order('id', { ascending: false }).limit(10)),
  ]);
  const count = async (event_name: string) => (await db.from('tracking_events').select('*', { count: 'exact', head: true })
    .eq('event_name', event_name).gte('occurred_at', `${r.from}T00:00:00-03:00`)).count ?? 0;
  const funnel = { page_view: await count('page_view'), form_start: await count('form_start'), generate_lead: await count('generate_lead') };
  return json({
    period: r, totals: totals(campaigns), previous_totals: totals(previous), campaigns, daily, attribution, events, funnel,
    recent_leads: (recent as any[]).map((l) => ({ ...l, name: maskName(l.name), email: maskEmail(l.email), owner: l.sales_reps?.name ?? null, sales_reps: undefined })),
    ingestions, integration_logs: logs,
  });
}

async function register(slug: string, data: any) {
  const event = await must(db.from('events').select('id,capacity,starts_at').eq('slug', slug).maybeSingle()) as any;
  if (!event) throw new HttpError(404, 'evento não encontrado');
  if (new Date(event.starts_at) < new Date()) throw new HttpError(409, 'evento encerrado');
  const { lead: input, errors } = validateLead(data);
  if (!input) return json({ error: 'validação falhou', fields: errors }, 422);
  const { lead: saved } = await ingestLead(input, `evento:${slug}`);
  const found = await must(db.from('registrations').select('ticket_code').eq('event_id', event.id).eq('lead_id', saved.id).maybeSingle()) as any;
  // Não devolve o ingresso de quem só informou um e-mail já inscrito.
  if (found) return json({ outcome: 'already_registered' });
  const { count } = await db.from('registrations').select('*', { count: 'exact', head: true }).eq('event_id', event.id);
  if ((count ?? 0) >= event.capacity) throw new HttpError(409, 'evento lotado');
  const ticket_code = 'TKT-' + crypto.randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
  await must(db.from('registrations').insert({ event_id: event.id, lead_id: saved.id, ticket_code }));
  return json({ outcome: 'registered', ticket_code }, 201);
}

async function checkin(code: string) {
  const reg = await must(db.from('registrations').select('id,checked_in_at,events(name),leads(name)').eq('ticket_code', code).maybeSingle()) as any;
  if (!reg) throw new HttpError(404, 'ingresso não encontrado');
  if (reg.checked_in_at) return json({ outcome: 'already_checked_in', at: reg.checked_in_at, name: reg.leads.name }, 409);
  await must(db.from('registrations').update({ checked_in_at: new Date().toISOString() }).eq('id', reg.id).is('checked_in_at', null));
  return json({ outcome: 'checked_in', name: reg.leads.name, event: reg.events.name });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^.*?\/api(?=\/|$)/, '') || '/';
  const route = `${req.method} ${path}`;
  try {
    if (route === 'GET /health') return json({ ok: true, hubspot: Deno.env.get('HUBSPOT_TOKEN') || await secret('make_hubspot_webhook') ? 'live' : 'dry_run', claude: !!Deno.env.get('ANTHROPIC_API_KEY') });
    if (route === 'GET /dashboard') {
      await limit(req, 'dashboard', 60);
      const days = Number(url.searchParams.get('days') ?? 30);
      return await dashboard([7, 30, 90].includes(days) ? days : 30);
    }
    if (route === 'POST /leads') {
      await limit(req, 'leads', 10);
      const { data } = await body(req);
      if (data.website) return json({ outcome: 'created' }, 201); // honeypot: robôs preenchem, humanos não veem
      const origin = req.headers.get('x-source');
      return await lead(data, origin === 'make' || origin === 'n8n' ? origin : 'formulario');
    }
    if (route === 'POST /webhooks/leads') {
      await limit(req, 'webhook', 60);
      const { raw, data } = await body(req);
      const key = await secret('webhook_secret');
      const given = (req.headers.get('x-signature') ?? '').replace(/^sha256=/, '');
      if (!key || !safeEqual(given, await hmacHex(key, raw))) throw new HttpError(401, 'assinatura inválida');
      return await lead(data, `webhook:${clean(req.headers.get('x-source'), 40) ?? 'externo'}`);
    }
    if (route === 'POST /track') {
      await limit(req, 'track', 60);
      const { data } = await body(req);
      const anonymous_id = clean(data.anonymous_id, 64), event_name = clean(data.event_name, 40);
      if (!anonymous_id || !/^[a-z][a-z0-9_]{1,39}$/.test(event_name ?? '')) throw new HttpError(422, 'anonymous_id e event_name são obrigatórios');
      const props = data.properties && typeof data.properties === 'object' && JSON.stringify(data.properties).length <= 2000 ? data.properties : {};
      await must(db.from('tracking_events').insert({
        anonymous_id, event_name, page_url: clean(data.page_url, 500), referrer: clean(data.referrer, 500), properties: props,
        ...Object.fromEntries(UTM_KEYS.map((k) => [k, clean(data[k], 100)?.toLowerCase() ?? null])),
      }));
      return json({ ok: true }, 202);
    }
    if (route === 'GET /app') {
      await limit(req, 'dashboard', 90);
      const days = Number(url.searchParams.get('days') ?? 30);
      return json(await overview([7, 30, 90].includes(days) ? days : 30));
    }
    if (route === 'GET /runs') { await limit(req, 'runs', 90); return json(await listRuns()); }
    const detail = path.match(/^\/leads\/(\d{1,9})$/);
    if (req.method === 'GET' && detail) { await limit(req, 'detail', 90); return json(await leadDetail(Number(detail[1]))); }
    const push = path.match(/^\/leads\/(\d{1,9})\/hubspot$/);
    if (req.method === 'POST' && push) { await admin(req); return json(await syncHubSpot(1, Number(push[1]))); }
    const act = path.match(/^\/actions\/(\d{1,9})\/(approve|dismiss|undo)$/);
    if (req.method === 'POST' && act) { await limit(req, 'actions', 20); return json(await decide(Number(act[1]), act[2] as 'approve')); }
    if (route === 'POST /creatives/review') {
      await limit(req, 'review', 6);
      const { count } = await db.from('ai_analyses').select('*', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 86400e3).toISOString());
      if ((count ?? 0) >= 150) throw new HttpError(429, 'limite diário de análises atingido');
      return json(await reviewAd((await body(req)).data));
    }
    if (route === 'POST /automations/send') { await limit(req, 'automation', 4); return json(await sendViaMake((await body(req)).data)); }
    const reg = path.match(/^\/events\/([a-z0-9-]{1,60})\/register$/);
    if (req.method === 'POST' && reg) { await limit(req, 'register', 10); return await register(reg[1], (await body(req)).data); }
    if (route === 'POST /events/checkin') {
      await admin(req);
      return await checkin(clean((await body(req)).data.ticket_code, 30)?.toUpperCase() ?? '');
    }
    if (route === 'POST /agent/analyze') {
      await limit(req, 'agent', 4);
      // Teto diário global: protege a cota gratuita de IA.
      const { count } = await db.from('ai_analyses').select('*', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 86400e3).toISOString());
      if ((count ?? 0) >= 150) throw new HttpError(429, 'limite diário de análises atingido');
      const { data } = await body(req);
      const days = [7, 30, 90].includes(Number(data.days)) ? Number(data.days) : 30;
      return json(await analyze(clean(data.question, 300) ?? 'Quais campanhas precisam de atenção?', days));
    }
    if (route === 'POST /hubspot/sync') { await admin(req); return json(await syncHubSpot(Number((await body(req)).data.limit ?? 10))); }
    return json({ error: 'rota não encontrada' }, 404);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(route, e);
    return json({ error: 'erro interno' }, 500); // detalhe só no log do servidor
  }
});
