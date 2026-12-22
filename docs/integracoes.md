# Como conectar o que depende de credenciais

## HubSpot (ativo, via Make)

O botão "Enviar ao HubSpot", na ficha do lead (pede a chave do operador), chama a API, que envia o contato a um segundo cenário do Make: webhook → HubSpot (criar ou atualizar por e-mail) → resposta com o ID. A conexão é por OAuth, sem token no código. O endereço do webhook fica na tabela `app_secrets`.

- Vão para o contato: nome, empresa, cargo, nota, temperatura, segmento, UTMs e vendedor (propriedades `martech_*`).
- Os dados fictícios usam o domínio `.example`; no envio ele vira `.example.com`, que também é reservado para testes.
- Cada envio gasta 3 operações do plano gratuito do Make; o envio em lote para em 5 leads.
- O acesso pode ser revogado no Make, em Credentials.

Testado em 22/12/2026 com dois leads fictícios, conferidos no HubSpot.

Caminho alternativo, sem o Make: criar um app privado no HubSpot com os escopos `crm.objects.contacts.read` e `.write` e salvar `HUBSPOT_TOKEN` nos Secrets do Supabase. A API passa a usar o upsert em lote da v3. Esse caminho não foi testado.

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
