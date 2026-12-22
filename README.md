# MarTech AI Portfolio · Artur Pietro

Plataforma de marketing B2B de uma empresa fictícia de viagens corporativas ("Voyora"): dashboard, agente de IA, captação e qualificação de leads, HubSpot, atribuição e eventos. **Todos os dados são fictícios** e o custo recorrente é zero.

**Demo no ar:** https://martech-ai-portfolio.vercel.app (publicada na Vercel a partir de `web/`)

## O que tem aqui
- **Marketing Intelligence:** investimento, leads, CPL, CPA, ROAS e conversão por campanha
- **Agente de IA** com chamada de ferramentas, e **servidor MCP** para usar o Claude como analista
- **Leads:** API e webhook assinado, validação, deduplicação, pontuação e distribuição
- **HubSpot:** upsert em lote (em simulação até configurar o token)
- **Tracking:** UTMs, eventos, primeiro e último toque, `dataLayer`
- **Eventos:** inscrição, ingresso, check-in e relatório
- **Automações** em n8n e Make; **scripts Python** para importar CSV e gerar relatório

Stack: TypeScript (Deno), JavaScript, Python, SQL, Supabase, Cloudflare Workers AI, n8n, Make, GitHub Actions.

## Rodar
```bash
npm test                                   # Node 22.6+
pip install pytest && pytest -q tests/test_python.py
ADMIN_KEY=... WEBHOOK_SECRET=... npm run test:e2e   # usa a API publicada e grava dados de teste
python3 -m http.server 8000 -d web         # http://localhost:8000 e /landing.html
python3 scripts/weekly_report.py 7
```

## Recriar do zero
1. Criar projeto no Supabase; aplicar `supabase/migrations/` e `supabase/seed.sql`.
2. Publicar `supabase/functions/api` sem verificação de JWT (a função faz a própria proteção).
3. Publicar `ai-gateway/worker.js` com binding `AI` e secret `GATEWAY_TOKEN`.
4. Em `app_secrets`, gravar `admin_key_sha256`, `webhook_secret`, `ai_gateway_url` e `ai_gateway_token`.
5. Ajustar a URL em `web/config.js`.

## Documentação
[Arquitetura](docs/arquitetura.md) · [Métricas](docs/metricas.md) · [Segurança](docs/seguranca.md) · [Ferramentas e custos](docs/ferramentas-e-custos.md) · [Integrações](docs/integracoes.md) · [Entrevista](docs/entrevista.md) · [Automações](automations/README.md) · [MCP](mcp-server/README.md)

Projeto construído com auxílio de IA (Claude).
