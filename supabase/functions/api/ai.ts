import { secret } from './db.ts';

export type Msg = { role: 'system' | 'user' | 'assistant'; content: string };
export type Reply = { provider: string; text: unknown };

// Ordem: Claude (opcional, pago, só se a chave existir) → Workers AI (cota gratuita) → sem IA.
export async function complete(messages: Msg[], maxTokens = 900): Promise<Reply | null> {
  const claudeKey = Deno.env.get('ANTHROPIC_API_KEY');
  try {
    if (claudeKey) {
      const model = Deno.env.get('CLAUDE_MODEL') ?? 'claude-haiku-5-5';
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': claudeKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: maxTokens,
          system: messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n'),
          messages: messages.filter((m) => m.role !== 'system') }),
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Error(`Claude ${r.status}`);
      return { provider: model, text: (await r.json()).content?.[0]?.text };
    }
    const url = await secret('ai_gateway_url'), token = await secret('ai_gateway_token');
    if (!url || !token) return null;
    const r = await fetch(url, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messages, max_tokens: maxTokens }), signal: AbortSignal.timeout(40000),
    });
    if (!r.ok) throw new Error(`gateway ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const out = await r.json();
    return { provider: out.model, text: out.response };
  } catch (e) {
    console.error('IA indisponível, usando regras:', String(e));
    return null;
  }
}
