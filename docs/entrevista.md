# Roteiro de entrevista

Seja direto: os projetos foram construídos com ajuda de IA (Claude). Para uma vaga de AI Builder isso é positivo, desde que você saiba explicar e alterar o que está aqui. Não descreva como experiência profissional o que é projeto de portfólio.

## Antes da entrevista (faça com as próprias mãos)
1. Rodar `npm test` e ler `core.ts` até conseguir explicar `validateLead`, `scoreLead` e `diagnose`.
2. Enviar um lead pela landing page e achá-lo no banco com SQL.
3. Escrever uma consulta: leads e CPL por campanha.
4. Mudar uma regra de pontuação, ajustar o teste e publicar.
5. Executar o fluxo no Make e no n8n.

## Perguntas da pré-candidatura (rascunhos, ajuste com a sua verdade)
- **APIs, webhooks e JSON:** "No portfólio construí uma API REST com validação, um webhook assinado com HMAC e fluxos no n8n e no Make que enviam JSON para ela."
- **Ferramentas de IA:** "Uso Claude para construir. No projeto há um agente com chamada de ferramentas, um servidor MCP e um LLM aberto no Workers AI." Some as outras que você realmente usa.
- **Python ou JavaScript:** "A API é em TypeScript, o front em JavaScript, e há scripts e o servidor MCP em Python." Diga o seu nível real.
- **Banco de dados:** "Postgres no Supabase: modelagem, índices, funções SQL e RLS."
- **GitHub e portfólio:** link do repositório e da demo (https://martech-ai-portfolio.vercel.app).

## Por módulo
| Módulo | Demonstre | Pergunta provável | Resposta curta |
|---|---|---|---|
| Dashboard | trocar 7, 30 e 90 dias | Como calcula o ROAS? | coorte; ver `metricas.md` |
| Agente | pedir uma análise | E se a IA inventar números? | números vêm de SQL e regras; há fallback |
| Leads | enviar duas vezes | Como evita duplicados? | `unique` no e-mail e mesclagem |
| HubSpot | simulação | Como lida com limite de API? | lote e nova tentativa no erro 429 |
| Tracking | abrir a LP com UTMs | Primeiro ou último toque? | mostro os dois; respondem perguntas diferentes |
| Eventos | inscrição e check-in | E check-in duplo? | a API recusa com 409 |

## O que eu faria a seguir
Login no painel, consentimento LGPD, proteção contra repetição no webhook, integração direta com as APIs de anúncios e alertas automáticos de CPL.

## Erros reais que valem como história
- O agente respondia sem consultar ferramentas e ignorava um alerta: o prompt passou a exigir a consulta e a cobertura dos alertas.
- A regra sugeria escalar uma campanha com fadiga de criativo: agora só sugere escala sem outros alertas.
