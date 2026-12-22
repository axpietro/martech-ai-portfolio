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


## Roteiro de apresentação (cerca de 5 minutos)

Abra https://martech-ai-portfolio.vercel.app alguns minutos antes e clique em **Apresentar**. As setas do teclado avançam e voltam.

1. **Painel.** "Do clique ao cliente em uma tela." Mostre a rota do funil e o CPL do LinkedIn em vermelho.
2. **Lead ao vivo.** Envie o CFO e mostre o cartão de embarque (nota, segmento, vendedor). Depois "Mesmo e-mail de novo" (mescla) e "Dados inválidos" (recusa). Abra o JSON se perguntarem sobre API.
3. **Agente.** "Onde estou desperdiçando verba?" Explique: as regras calculam os números, o modelo só interpreta, e sem IA o painel continua respondendo.
4. **Atribuição.** LinkedIn gera muita receita no primeiro toque e pouca no último: cortar verba olhando só o último toque seria um erro.
5. **Eventos.** Inscrição, ingresso, check-in e receita por evento.
6. **Como foi feito.** Diga com clareza o que funciona, o que é simulado e o que falta.

Se perguntarem "isso é real?": a API, o banco, a IA e o Make são reais; os dados de mídia, leads e eventos são fictícios; o envio ao HubSpot pela API roda em simulação até configurar o token.

As quedas em relação ao período anterior vêm da carga fictícia e de leads recentes que ainda não tiveram tempo de virar cliente.

## Ligar GA4 ou Google Tag Manager

Edite `web/config.js` e preencha `GTM_ID` (GTM-XXXX) **ou** `GA4_ID` (G-XXXX). O `tracker.js` carrega o script e envia `page_view`, `form_start`, `generate_lead` e `event_registration`. No GTM, crie um acionador de evento personalizado para cada nome. Este carregamento ainda não foi testado com uma conta Google.

## Por que não há Zapier

No Zapier, o app Webhooks é premium e exige plano pago. Make e n8n fazem o mesmo papel sem custo neste projeto.
