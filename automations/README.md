# Automações (n8n e Make)

Os dois fluxos fazem o mesmo trabalho (formulário externo → API de leads), para comparar as ferramentas.

| | n8n (`n8n/captura-de-leads.json`) | Make (`make/cenario.json`) |
|---|---|---|
| Hospedagem | própria (open source, sem cobrança por execução) | SaaS, plano Free |
| Autenticação | assinatura HMAC-SHA256 em `/webhooks/leads` | endpoint público `/leads`, com validação e limite de requisições |
| Teste feito | execução local, resposta 201 da API | 2 execuções com sucesso; o reenvio foi deduplicado |

## n8n
Requer Node 24 ou mais novo.

```bash
export WEBHOOK_SECRET=...   # o mesmo valor guardado na API
export NODE_FUNCTION_ALLOW_BUILTIN=crypto N8N_BLOCK_ENV_ACCESS_IN_NODE=false
npx n8n import:workflow --input=automations/n8n/captura-de-leads.json
npx n8n publish:workflow --id=martechLeadForm1
npx n8n start
curl -X POST http://localhost:5678/webhook/lead-form -H 'content-type: application/json' \
  -d '{"name":"Ana Teste","email":"ana@example.com","job_title":"CFO","company_size":300}'
```

No ambiente de teste foi preciso também `N8N_EXPRESSION_ENGINE=legacy`, porque o módulo nativo `isolated-vm` não inicializou.
As duas variáveis `NODE_FUNCTION_ALLOW_BUILTIN` e `N8N_BLOCK_ENV_ACCESS_IN_NODE` afrouxam o isolamento do n8n: use só em instância própria.

## Make
`make/cenario.json` é uma **descrição** do cenário, não um blueprint importável. Para recriar: módulo *Custom webhook* seguido de *HTTP > Make a request* com os campos do arquivo.
Limitação conhecida: o corpo é montado como texto, então aspas digitadas num campo quebram o JSON (a API responde 400). A correção é usar um *Data structure* no módulo HTTP.
A URL do webhook não está no repositório de propósito: quem tem a URL consegue disparar o cenário e gastar créditos.
