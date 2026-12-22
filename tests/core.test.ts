import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnose, hmacHex, maskEmail, parseModelJson, safeEqual, scoreLead, segmentOf, totals, toHubSpot, validateLead, type Campaign } from '../supabase/functions/api/core.ts';

const camp = (o: Partial<Campaign>): Campaign => ({ campaign: 'A', platform: 'google_ads', status: 'active', impressions: 10000, clicks: 400, spend: 1000,
  leads: 20, mqls: 10, customers: 2, revenue: 9000, ctr: 4, cpl: 50, roas: 9, ...o });

test('normaliza e-mail, telefone e UTMs', () => {
  const { lead } = validateLead({ email: '  Ana@Empresa.COM ', name: 'Ana', phone: '(31) 99999-0000', utm_source: 'Google' });
  assert.equal(lead!.email, 'ana@empresa.com');
  assert.equal(lead!.phone, '31999990000');
  assert.equal(lead!.utm_source, 'google');
});
test('rejeita entradas inválidas com mensagem por campo', () => {
  const { errors } = validateLead({ email: 'x@y', name: '', phone: '123', company_size: -1 });
  assert.deepEqual(Object.keys(errors!).sort(), ['company_size', 'email', 'name', 'phone']);
  assert.ok(validateLead(null).errors);
});
test('pontua decisor de empresa grande acima de lead genérico', () => {
  const hot = scoreLead({ email: 'cfo@corp.com', job_title: 'CFO', company_size: 900, message: 'quero proposta' });
  const cold = scoreLead({ email: 'a@gmail.com' });
  assert.ok(hot.score >= 90 && cold.score < 45);
  assert.equal(segmentOf(900), 'enterprise');
});
test('totais evitam divisão por zero', () => {
  assert.equal(totals([]).cpl, null);
  assert.equal(totals([camp({})]).roas, 9);
});
test('detecta CPL alto e fadiga, e não sugere escalar campanha com alerta', () => {
  const now = [camp({}), camp({ campaign: 'B', leads: 100, cpl: 10, ctr: 1 }), camp({ campaign: 'C', leads: 1, cpl: 1000, roas: 0.1, customers: 0 })];
  const f = diagnose(now, [camp({ campaign: 'B', ctr: 3 })]);
  assert.ok(f.some((x) => x.campaign === 'C' && x.problem.includes('CPL')));
  assert.ok(f.some((x) => x.campaign === 'B' && x.problem.includes('CTR')));
  assert.ok(!f.some((x) => x.campaign === 'B' && x.problem.includes('escala')));
});
test('lê JSON de resposta do modelo com texto em volta', () => {
  assert.deepEqual(parseModelJson('Claro! {"a":1} fim'), { a: 1 });
  assert.equal(parseModelJson('sem json'), null);
});
test('mapeia lead para propriedades do HubSpot sem campos vazios', () => {
  const p = toHubSpot({ email: 'a@b.com', name: 'Ana Maria Souza', score: 80, temperature: 'hot', segment: 'smb', sales_reps: { name: 'Ana' } });
  assert.equal(p.firstname, 'Ana');
  assert.equal(p.lastname, 'Maria Souza');
  assert.ok(!('phone' in p));
});
test('assinatura HMAC e mascaramento', async () => {
  assert.equal(await hmacHex('k', 'msg'), 'bf1a0c1242929b6464a6c0a9ac6298a67e09bd1cd4ef1f182ce0141691fc17a0');
  assert.ok(safeEqual('abc', 'abc') && !safeEqual('abc', 'abd'));
  assert.equal(maskEmail('joao@x.com'), 'j***@x.com');
});
