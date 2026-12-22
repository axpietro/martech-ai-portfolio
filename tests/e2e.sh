#!/usr/bin/env bash
# Teste ponta a ponta contra a API publicada. Uso: ADMIN_KEY=... WEBHOOK_SECRET=... ./tests/e2e.sh
set -u
B=${API_URL:-https://kebxpycxixsdwtwrnwcm.supabase.co/functions/v1/api}
RUN=$(date +%s); pass=0; fail=0
check() { # nome, status esperado, curl args...
  local name=$1 want=$2; shift 2
  code=$(curl -s -m 90 -o /tmp/e2e.json -w '%{http_code}' "$@")
  if [ "$code" = "$want" ]; then pass=$((pass+1)); echo "ok   $code  $name"; else fail=$((fail+1)); echo "FAIL $code (esperado $want)  $name: $(head -c 300 /tmp/e2e.json)"; fi
}
LEAD="{\"name\":\"Teste E2E\",\"email\":\"e2e.$RUN@example.com\",\"job_title\":\"CFO\",\"company_size\":300,\"message\":\"Quero uma demonstração\",\"utm_campaign\":\"search_viagens_corp\"}"
check 'health' 200 $B/health
check 'dashboard' 200 "$B/dashboard?days=30"
check 'lead criado' 201 -X POST $B/leads -d "$LEAD"
check 'lead duplicado é mesclado' 200 -X POST $B/leads -d "$LEAD"
check 'validação rejeita' 422 -X POST $B/leads -d '{"name":"x","email":"nao"}'
check 'JSON inválido' 400 -X POST $B/leads -H 'content-type: application/json' -d 'isto não é json'
check 'webhook sem assinatura' 401 -X POST $B/webhooks/leads -d '{}'
P="{\"name\":\"Via Webhook\",\"email\":\"hook.$RUN@example.com\",\"company_size\":900}"
S=$(printf '%s' "$P" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" | awk '{print $NF}')
check 'webhook assinado' 201 -X POST $B/webhooks/leads -H "x-signature: sha256=$S" -H 'x-source: e2e' -d "$P"
check 'tracking aceito' 202 -X POST $B/track -d "{\"anonymous_id\":\"e2e-$RUN\",\"event_name\":\"page_view\",\"utm_source\":\"google\"}"
check 'tracking inválido' 422 -X POST $B/track -d '{"event_name":"X Y"}'
check 'inscrição em evento' 201 -X POST $B/events/workshop-despesas-2027/register -d "{\"name\":\"Inscrita E2E\",\"email\":\"evt.$RUN@example.com\"}"
T=$(python3 -c "import json;print(json.load(open('/tmp/e2e.json')).get('ticket_code',''))")
check 'check-in sem chave' 401 -X POST $B/events/checkin -d "{\"ticket_code\":\"$T\"}"
check 'check-in' 200 -X POST $B/events/checkin -H "x-admin-key: $ADMIN_KEY" -d "{\"ticket_code\":\"$T\"}"
check 'check-in repetido' 409 -X POST $B/events/checkin -H "x-admin-key: $ADMIN_KEY" -d "{\"ticket_code\":\"$T\"}"
check 'hubspot sync' 200 -X POST $B/hubspot/sync -H "x-admin-key: $ADMIN_KEY" -d '{"limit":3}'
check 'agente de IA' 200 -X POST $B/agent/analyze -d '{"question":"Onde estou desperdiçando verba?","days":30}'
cp /tmp/e2e.json /tmp/e2e-agent.json
J='content-type: application/json'
check 'visão geral do produto' 200 "$B/app?days=30"
ID=$(python3 -c "import json;print(json.load(open('/tmp/e2e.json'))['leads'][0]['id'])")
check 'execuções' 200 $B/runs
check 'ficha do lead' 200 $B/leads/$ID
check 'ficha inexistente' 404 $B/leads/999999999
check 'ação inexistente' 404 -X POST $B/actions/999999/approve
check 'revisão de anúncio' 200 -X POST $B/creatives/review -H "$J" -d '{"headline":"Feche o mês sem caçar recibo","body":"Viagem, despesa e aprovação no mesmo lugar.","cta":"Ver demo"}'
check 'anúncio sem texto' 422 -X POST $B/creatives/review -H "$J" -d '{}'
check 'automação sem nome' 422 -X POST $B/automations/send -H "$J" -d '{}'
check 'envio ao CRM sem chave' 401 -X POST $B/leads/$ID/hubspot
cp /tmp/e2e-agent.json /tmp/e2e.json
python3 -c "import json;d=json.load(open('/tmp/e2e.json'));print(' provedor:',d.get('provider'),'| ferramentas:',d.get('steps'));print(' resumo:',d.get('summary'));[print('  -',a) for a in d.get('actions',[])];print(' ressalva:',d.get('caveats'));[print('  achado:',f['priority'],f['campaign'],f['problem']) for f in d.get('findings',[])]"
echo "== $pass ok, $fail falhas"; [ $fail -eq 0 ]
