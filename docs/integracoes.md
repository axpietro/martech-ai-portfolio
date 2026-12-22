# Como conectar o que depende de credenciais

## HubSpot (hoje em simulação)

Na conta de demonstração já existem as 7 propriedades `martech_*` e 5 contatos fictícios, criados pelo conector do HubSpot no Claude, não pela API deste projeto.
1. Criar as propriedades de contato (texto, exceto a nota, que é número): `martech_lead_score`, `martech_temperature`, `martech_segment`, `martech_utm_source`, `martech_utm_medium`, `martech_utm_campaign`, `martech_sales_rep`.
2. Em Settings → Integrations, criar um app privado com os escopos `crm.objects.contacts.read` e `crm.objects.contacts.write`.
3. No Supabase (Edge Functions → Secrets), criar `HUBSPOT_TOKEN`. Não cole o token em código ou chat.
4. `curl -X POST $API_URL/hubspot/sync -H "x-admin-key: $ADMIN_KEY" -d '{"limit":10}'`

Com o token configurado, a ficha de cada lead ganha o botão "Enviar ao HubSpot" (pede a chave do operador). Há cerca de 800 leads fictícios na base; envie um de cada vez ou em lotes pequenos. O envio real ainda não foi testado contra o HubSpot.

## API do Claude (opcional, paga)
Secret `ANTHROPIC_API_KEY` (e `CLAUDE_MODEL`, se quiser). Defina um limite de gasto no console antes.

## Google Ads e Meta Ads
Hoje os dados são simulados. Para dados reais: exportar CSV e rodar
`python3 scripts/import_ads.py arquivo.csv > upsert.sql`, depois executar o SQL no Supabase.
A integração direta por API exigiria developer token (Google) e app aprovado (Meta).

## GA4 e GTM
`tracker.js` publica cada evento no `window.dataLayer`. Falta só instalar o snippet do GTM com o seu ID e criar os gatilhos para `page_view`, `form_start` e `generate_lead`. Isso não foi configurado nem testado.

## Zapier
Não foi usado; o n8n e o Make cobrem o mesmo papel.
