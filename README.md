# Prumo Marketing · Artur Pietro

Operação de marketing B2B de uma empresa fictícia de viagens e despesas corporativas: um site que capta leads e um painel onde o time decide, acompanha e automatiza. **Os dados são fictícios** (mídia de Google, Meta e LinkedIn é simulada) e o custo recorrente é zero.

- **Painel:** https://martech-ai-portfolio.vercel.app
- **Site público:** https://martech-ai-portfolio.vercel.app/landing.html

## O que dá para fazer
| Tela | Função |
|---|---|
| Hoje | problemas detectados por regras viram decisões; aprovar altera a verba ou gera anúncios com IA, com desfazer |
| Leads | nota com o motivo de cada ponto, jornada de eventos, cadastro manual, envio ao HubSpot (com token) |
| Campanhas | gasto e retorno, primeiro x último toque, avaliação de anúncios por IA, gerador de UTM |
| Automações | cada execução passo a passo; disparo real do cenário no Make |
| Eventos | inscrição pelo site, ingresso, check-in e retorno |

Stack: TypeScript (Deno), JavaScript, Python, SQL, Supabase, Cloudflare Workers AI, Make, n8n, Vercel, GitHub Actions. Há também um [servidor MCP](mcp-server/README.md) para usar o Claude como analista.

## Rodar
```bash
npm test                                   # Node 22.6+
pip install pytest && pytest -q tests/test_python.py
ADMIN_KEY=... WEBHOOK_SECRET=... npm run test:e2e   # usa a API publicada; dispara o Make e grava dados de teste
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
[Arquitetura](docs/arquitetura.md) · [Métricas](docs/metricas.md) · [Segurança](docs/seguranca.md) · [Ferramentas e custos](docs/ferramentas-e-custos.md) · [Integrações](docs/integracoes.md) · [Automações](automations/README.md) · [MCP](mcp-server/README.md)

Projeto construído com auxílio de IA (Claude).
