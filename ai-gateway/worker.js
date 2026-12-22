// Gateway de IA: expõe o Workers AI (cota gratuita) para a Edge Function, protegido por token.
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('method not allowed', { status: 405 });
    if (request.headers.get('authorization') !== `Bearer ${env.GATEWAY_TOKEN}`) return new Response('unauthorized', { status: 401 });
    const { messages, max_tokens = 900 } = await request.json();
    if (!Array.isArray(messages) || JSON.stringify(messages).length > 24000) return Response.json({ error: 'invalid messages' }, { status: 400 });
    try {
      const out = await env.AI.run(MODEL, { messages, max_tokens: Math.min(max_tokens, 1200), temperature: 0.2 });
      return Response.json({ model: MODEL, response: out.response, usage: out.usage });
    } catch (e) {
      return Response.json({ error: String(e.message || e) }, { status: 502 });
    }
  }
};
