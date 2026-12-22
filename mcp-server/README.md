# Servidor MCP: o Claude como analista

Dá ao Claude três ferramentas de leitura: `campaign_performance`, `attribution` e `funnel_and_events`.
Quem raciocina é o Claude que você já usa, então não há chave de API nem cobrança extra.

```bash
python3 -m venv .venv && .venv/bin/pip install -r mcp-server/requirements.txt
```

No Claude Desktop (Settings → Developer → Edit Config), com caminhos absolutos:

```json
{ "mcpServers": { "martech": {
  "command": "/caminho/.venv/bin/python",
  "args": ["/caminho/mcp-server/server.py"]
} } }
```

No Claude Code: `claude mcp add martech -- /caminho/.venv/bin/python /caminho/mcp-server/server.py`

Perguntas para demonstrar: "Qual campanha devo pausar e por quê?" ou "Compare primeiro e último toque nos últimos 90 dias."
