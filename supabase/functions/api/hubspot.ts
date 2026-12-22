import { db, must, secret } from './db.ts';
import { maskEmail, toHubSpot } from './core.ts';


// Distribuição e segmentação: nota, temperatura, segmento, UTMs e vendedor vão como propriedades do contato.
// Dois caminhos reais: API v3 (com HUBSPOT_TOKEN) ou um cenário do Make conectado ao HubSpot.
// Sem nenhum dos dois, roda em modo simulação (dry run).
async function viaMake(hook: string, leads: Record<string, any>[]) {
  let synced = 0;
  for (const l of leads.slice(0, 5)) { // o plano gratuito do Make cobra por operação
    const props = toHubSpot(l);
    // O HubSpot não aceita o domínio .example dos dados fictícios; example.com também é reservado para testes.
    props.email = props.email.replace(/\.example$/, '.example.com');
    const r = await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(props), signal: AbortSignal.timeout(20000) });
    const id = /"id"\s*:\s*"(\d+)"/.exec(await r.text())?.[1];
    if (!r.ok || !id) {
      await must(db.from('integration_logs').insert({ integration: 'hubspot', action: 'contacts.upsert', status: 'error', detail: { via: 'make', status: r.status } }));
      return { mode: 'live', synced, error: 'o Make não confirmou o envio', status: r.status };
    }
    await must(db.from('leads').update({ hubspot_id: id, hubspot_synced_at: new Date().toISOString() }).eq('id', l.id));
    synced++;
  }
  await must(db.from('integration_logs').insert({ integration: 'hubspot', action: 'contacts.upsert', status: 'success', detail: { via: 'make', count: synced } }));
  return { mode: 'live', synced };
}
export async function syncHubSpot(limit = 10, leadId?: number) {
  let query = db.from('leads').select('*, sales_reps(name)').eq('is_test', false);
  query = leadId ? query.eq('id', leadId) : query.is('hubspot_synced_at', null);
  const leads = await must(query.order('created_at', { ascending: false }).limit(Math.min(Math.max(limit, 1), 100))) as Record<string, any>[];
  const inputs = leads.map((l) => ({ idProperty: 'email', id: l.email, properties: toHubSpot(l) }));
  const token = Deno.env.get('HUBSPOT_TOKEN');
  const log = (status: string, detail: unknown) => must(db.from('integration_logs').insert({ integration: 'hubspot', action: 'contacts.upsert', status, detail }));
  const hook = token ? null : await secret('make_hubspot_webhook');
  if (hook && inputs.length) return viaMake(hook, leads);

  if (!token || !inputs.length) {
    await log('dry_run', { count: inputs.length });
    const sample = inputs[0] && { ...inputs[0], id: maskEmail(inputs[0].id), properties: { ...inputs[0].properties, email: maskEmail(inputs[0].id), phone: undefined } };
    return { mode: 'dry_run', pending: inputs.length, sample: sample ?? null };
  }
  for (let attempt = 0; ; attempt++) {
    const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ inputs }),
    });
    if (r.status === 429 && attempt < 3) { await new Promise((ok) => setTimeout(ok, 1000 * 2 ** attempt)); continue; }
    const out = await r.json();
    if (!r.ok) { await log('error', { status: r.status, message: out.message }); return { mode: 'live', error: out.message, status: r.status }; }
    for (const res of out.results ?? []) {
      await must(db.from('leads').update({ hubspot_id: res.id, hubspot_synced_at: new Date().toISOString() }).eq('email', res.properties.email));
    }
    await log('success', { count: out.results?.length ?? 0 });
    return { mode: 'live', synced: out.results?.length ?? 0 };
  }
}
