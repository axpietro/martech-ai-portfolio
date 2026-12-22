# Arquitetura

```mermaid
flowchart LR
  LP[Landing page + tracker.js] -->|leads, eventos, UTMs| API
  N8N[n8n] -->|webhook assinado| API
  MK[Make] -->|POST| API
  DASH[Dashboard web] -->|leitura| API
  MCP[Claude via MCP] -->|leitura| DASH_API[GET /dashboard]
  DASH_API --- API
  CSV[CSV Google/Meta] -->|Python: SQL de upsert| DB
  API[Edge Function api<br/>Deno + TypeScript] --> DB[(Postgres<br/>Supabase)]
  API -->|token| GW[Worker Cloudflare] --> LLM[Llama 3.3 70B]
  API -.opcional.-> CLAUDE[API do Claude]
  API -->|webhook| MH[Make] -->|criar ou atualizar| HS[HubSpot]
```

## Os seis módulos pedidos

| Módulo | Onde está |
|---|---|
| Marketing Intelligence | `web/`, `002_functions.sql` |
| Agente de IA | `agent.ts`, `ai.ts`, `mcp-server/` |
| Automação de leads | `leads.ts`, `core.ts`, `automations/` |
| HubSpot | `hubspot.ts` (via cenário do Make; API v3 se houver token) |
| Tracking e atribuição | `web/tracker.js`, `attribution_report` |
| Eventos | rotas `/events/*`, `event_report` |

## Decisões que valem explicar
- **O navegador nunca acessa o banco.** RLS ligado sem nenhuma policy; só a Edge Function usa a service role.
- **Números vêm de SQL e regras; a IA interpreta.** `diagnose()` calcula os problemas; o modelo escolhe ferramentas, prioriza e escreve. Sem IA disponível, a análise continua funcionando por regras.
- **Deduplicação por e-mail** (restrição `unique`). Reenvio preenche lacunas e preserva a origem do primeiro cadastro.
- **Distribuição** round-robin por segmento, atômica com `for update skip locked`.

## Fluxo de um lead
validação → mesclagem → pontuação por regras → ajuste de IA (±15, só se houver mensagem) → segmento e temperatura → vendedor → log em `lead_ingestions`.

## API
| Rota | Proteção |
|---|---|
| `GET /health`, `GET /app?days=7\|30\|90`, `GET /runs`, `GET /leads/:id` | pública, dados pessoais mascarados |
| `POST /actions/:id/approve\|dismiss\|undo` | pública com limite (demonstração) |
| `POST /creatives/review`, `POST /automations/send` | pública com limite por minuto e teto diário |
| `POST /leads/:id/hubspot` | chave do operador |
| `GET /dashboard?days=` | pública; usada pelo MCP e pelo relatório semanal |
| `POST /leads`, `/track`, `/events/:slug/register` | limite por IP, validação |
| `POST /webhooks/leads` | HMAC-SHA256 em `x-signature` |
| `POST /agent/analyze` | 4/min por IP, 60/dia no total |
| `POST /events/checkin`, `/hubspot/sync` | `x-admin-key` |
