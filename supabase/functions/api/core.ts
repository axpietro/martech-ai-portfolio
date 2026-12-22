// Regras de negócio puras (sem rede nem banco), testadas em tests/core.test.ts
export type Errors = Record<string, string>;
export type LeadInput = {
  email: string; name: string; company: string | null; job_title: string | null; phone: string | null;
  company_size: number | null; message: string | null; anonymous_id: string | null;
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null;
  utm_content: string | null; utm_term: string | null;
};
export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

export const clean = (v: unknown, max = 200): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
  return s || null;
};

export function validateLead(body: unknown): { lead?: LeadInput; errors?: Errors } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: Errors = {};
  const email = clean(b.email, 254)?.toLowerCase() ?? '';
  if (!/^[^\s@<>(),;]+@[^\s@<>(),;]+\.[a-z]{2,}$/.test(email)) errors.email = 'e-mail inválido';
  const name = clean(b.name, 120) ?? '';
  if (name.length < 2) errors.name = 'nome obrigatório';
  const phoneDigits = clean(b.phone, 30)?.replace(/\D/g, '') ?? '';
  if (phoneDigits && (phoneDigits.length < 10 || phoneDigits.length > 13)) errors.phone = 'telefone deve ter 10 a 13 dígitos';
  let company_size: number | null = null;
  if (b.company_size !== undefined && b.company_size !== null && b.company_size !== '') {
    company_size = Number(b.company_size);
    if (!Number.isInteger(company_size) || company_size < 1 || company_size > 1_000_000) errors.company_size = 'número de colaboradores inválido';
  }
  if (Object.keys(errors).length) return { errors };
  const lead = {
    email, name, company_size, phone: phoneDigits || null,
    company: clean(b.company, 120), job_title: clean(b.job_title, 120),
    message: clean(b.message, 1000), anonymous_id: clean(b.anonymous_id, 64),
  } as LeadInput;
  for (const k of UTM_KEYS) lead[k] = clean(b[k], 100)?.toLowerCase() ?? null;
  return { lead };
}

export const segmentOf = (size: number | null) => !size || size < 50 ? 'smb' : size < 500 ? 'mid_market' : 'enterprise';
export const temperatureOf = (score: number) => score >= 70 ? 'hot' : score >= 45 ? 'warm' : 'cold';

export function scoreLead(l: Partial<LeadInput>): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const add = (p: number, why: string) => { score += p; reasons.push(`+${p} ${why}`); };
  const size = l.company_size ?? 0;
  if (size >= 500) add(35, 'empresa enterprise'); else if (size >= 50) add(25, 'empresa mid-market'); else add(10, 'empresa pequena ou não informada');
  const job = l.job_title ?? '';
  if (/\b(cfo|ceo|coo|diretor|diretora|head|vp)\b/i.test(job)) add(30, 'cargo decisor');
  else if (/gerente|coordenador|manager/i.test(job)) add(20, 'cargo influenciador');
  else add(5, 'cargo operacional ou não informado');
  if (/demonstra|demo\b|proposta|orçamento|orcamento|cotaç|contratar|preço|preco/i.test(l.message ?? '')) add(20, 'intenção de compra na mensagem');
  if (l.email && !/@(gmail|hotmail|outlook|yahoo|icloud|live)\./.test(l.email)) add(10, 'e-mail corporativo');
  if (l.phone) add(5, 'telefone informado');
  return { score: Math.min(100, score), reasons };
}

// Extrai o primeiro objeto JSON da resposta de um modelo (que pode vir com texto em volta).
export function parseModelJson(raw: unknown): Record<string, any> | null {
  if (raw && typeof raw === 'object') return raw as Record<string, any>;
  const s = String(raw ?? '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

export type Campaign = {
  campaign: string; platform: string; status: string; impressions: number; clicks: number; spend: number;
  leads: number; mqls: number; customers: number; revenue: number; ctr: number | null; cpl: number | null; roas: number | null;
};
export type Finding = { campaign: string; problem: string; evidence: string; action: string; priority: 'alta' | 'media' | 'baixa' };

export const totals = (rows: Campaign[]) => {
  const sum = (k: keyof Campaign) => rows.reduce((t, r) => t + Number(r[k] ?? 0), 0);
  const spend = sum('spend'), clicks = sum('clicks'), leads = sum('leads'), customers = sum('customers'), revenue = sum('revenue'), impressions = sum('impressions');
  const div = (a: number, b: number) => b ? Math.round((a / b) * 100) / 100 : null;
  return { spend: Math.round(spend * 100) / 100, impressions, clicks, leads, mqls: sum('mqls'), customers, revenue,
    ctr: div(100 * clicks, impressions), cpl: div(spend, leads), cpa: div(spend, customers), roas: div(revenue, spend),
    conversion_rate: div(100 * leads, clicks) };
};

const brl = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Diagnóstico determinístico: a IA interpreta, mas os números vêm sempre daqui.
export function diagnose(current: Campaign[], previous: Campaign[]): Finding[] {
  const paid = current.filter((c) => Number(c.spend) > 0);
  const paidSpend = paid.reduce((t, c) => t + Number(c.spend), 0);
  const paidLeads = paid.reduce((t, c) => t + Number(c.leads), 0);
  const avgCpl = paidLeads ? paidSpend / paidLeads : 0;
  const out: Finding[] = [];
  for (const c of paid) {
    const spend = Number(c.spend), cpl = c.cpl === null ? null : Number(c.cpl), roas = Number(c.roas ?? 0);
    const prev = previous.find((p) => p.campaign === c.campaign);
    if (avgCpl && (cpl === null || cpl > 2 * avgCpl)) out.push({ campaign: c.campaign, priority: 'alta', problem: 'CPL muito acima da média paga',
      evidence: `CPL ${cpl === null ? 'sem leads' : brl(cpl)} contra média de ${brl(avgCpl)}; investimento ${brl(spend)}`,
      action: 'Reduzir orçamento em 30–50%, revisar segmentação e oferta antes de escalar.' });
    const ctrNow = Number(c.ctr ?? 0), ctrPrev = Number(prev?.ctr ?? 0);
    if (ctrPrev > 0 && ctrNow < ctrPrev * 0.7) out.push({ campaign: c.campaign, priority: 'alta', problem: 'Queda de CTR (possível fadiga de criativo)',
      evidence: `CTR caiu de ${ctrPrev.toLocaleString('pt-BR')}% para ${ctrNow.toLocaleString('pt-BR')}% em relação ao período anterior`,
      action: 'Testar novos criativos e revisar frequência do público.' });
    if (roas < 1 && Number(c.customers) <= 1) out.push({ campaign: c.campaign, priority: 'media', problem: 'Retorno abaixo do investimento',
      evidence: `ROAS ${roas.toLocaleString('pt-BR')} com ${c.customers} cliente(s); ciclo B2B pode atrasar a receita`,
      action: 'Acompanhar por coorte de 90 dias e conferir a qualidade dos leads no CRM.' });
    // Nunca recomendar escala para campanha que já tem um alerta.
    if (!out.some((f) => f.campaign === c.campaign) && roas >= 4 && avgCpl && cpl !== null && cpl <= avgCpl) out.push({ campaign: c.campaign, priority: 'baixa', problem: 'Oportunidade de escala',
      evidence: `ROAS ${roas.toLocaleString('pt-BR')} e CPL ${brl(cpl)}`, action: 'Aumentar orçamento em 15–20% e monitorar o CPL semanalmente.' });
  }
  const rank = { alta: 0, media: 1, baixa: 2 };
  return out.sort((a, b) => rank[a.priority] - rank[b.priority]);
}

export function toHubSpot(l: Record<string, any>) {
  const [firstname, ...rest] = String(l.name).split(' ');
  const props: Record<string, string> = {
    email: l.email, firstname, lastname: rest.join(' '), company: l.company ?? '', jobtitle: l.job_title ?? '', phone: l.phone ?? '',
    martech_lead_score: String(l.score), martech_temperature: l.temperature, martech_segment: l.segment,
    martech_utm_source: l.utm_source ?? '', martech_utm_medium: l.utm_medium ?? '', martech_utm_campaign: l.utm_campaign ?? '',
    martech_sales_rep: l.sales_reps?.name ?? '',
  };
  return Object.fromEntries(Object.entries(props).filter(([, v]) => v !== ''));
}

export const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, '$1***$2');
export const maskName = (n: string) => n.split(' ').map((p, i) => i ? p[0] + '.' : p).join(' ');

export async function hmacHex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function sha256Hex(s: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
