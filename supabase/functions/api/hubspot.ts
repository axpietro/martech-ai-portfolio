import { db, must } from './db.ts';
import { maskEmail, toHubSpot } from './core.ts';


// Distribuição e segmentação: nota, temperatura, segmento, UTMs e vendedor vão como propriedades do contato.
// Upsert em lote por e-mail na API v3. Sem HUBSPOT_TOKEN roda em modo simulação (dry run).
export async function syncHubSpot(limit = 10, leadId?: number) {
  let query = db.from('leads').select('*, sales_reps(name)').eq('is_test', false);
  query = leadId ? query.eq('id', leadId) : query.is('hubspot_synced_at', null);
  const leads = await must(query.order('created_at', { ascending: false }).limit(Math.min(Math.max(limit, 1), 100))) as Record<string, any>[];
  const inputs = leads.map((l) => ({ idProperty: 'email', id: l.email, properties: toHubSpot(l) }));
  const token = Deno.env.get('HUBSPOT_TOKEN');
  const log = (status: string, detail: unknown) => must(db.from('integration_logs').insert({ integration: 'hubspot', action: 'contacts.upsert', status, detail }));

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
