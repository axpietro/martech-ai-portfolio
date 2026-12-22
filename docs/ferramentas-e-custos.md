# Ferramentas, alternativas e custos

Custo recorrente atual: **R$ 0**. Limites conferidos em dezembro de 2026; confirme antes de citar.

| Necessidade | Escolha | Alternativas | Por quê |
|---|---|---|---|
| Banco e API | Supabase Free | Neon, Cloudflare D1, Firebase | Postgres real, funções SQL e Edge Functions; está na vaga |
| IA | Cloudflare Workers AI | API do Claude, Gemini, Ollama local | cota diária gratuita; o Claude entra por MCP ou por chave opcional |
| Site | Vercel Hobby | Cloudflare Pages, GitHub Pages | deploy simples de arquivos estáticos |
| Automação | n8n próprio e Make Free | Zapier | n8n não cobra por execução; o Make está na vaga |
| CRM | HubSpot Free | Pipedrive, RD Station | requisito da vaga |
| CI | GitHub Actions | nenhum | já vem com o GitHub |

## Limites do plano gratuito
| Serviço | Limite | Se estourar ou parar |
|---|---|---|
| Supabase | 500 MB de banco, 500 mil chamadas de função/mês, 2 projetos ativos | pausa após ~7 dias sem uso (há um workflow de keep-alive) |
| Workers AI | 10.000 neurons/dia | no plano Free as chamadas falham, sem cobrança; a análise cai para regras |
| Make | 1.000 créditos/mês, 2 cenários ativos | os cenários param |
| Vercel Hobby | uso **não comercial** | para uso em empresa seria preciso o plano Pro ou outra hospedagem |
| HubSpot Free | cerca de 10 propriedades personalizadas | o projeto usa 7 |

A API do Claude é **paga** e fica desligada; só é usada se `ANTHROPIC_API_KEY` for configurada.
