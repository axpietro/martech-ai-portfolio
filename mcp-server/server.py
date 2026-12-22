#!/usr/bin/env python3
"""Servidor MCP: dá ao Claude ferramentas de leitura sobre o Marketing Intelligence.

Com ele, o próprio Claude é o agente (sem custo de API): escolhe ferramentas, cruza dados e recomenda.
Instalação: pip install -r mcp-server/requirements.txt  (ver README.md nesta pasta)
"""
import json
import os
import urllib.request

from mcp.server.mcpserver import MCPServer

API = os.environ.get("API_URL", "https://kebxpycxixsdwtwrnwcm.supabase.co/functions/v1/api")
server = MCPServer("martech-intelligence")


def dashboard(days: int) -> dict:
    if days not in (7, 30, 90):
        raise ValueError("days deve ser 7, 30 ou 90")
    with urllib.request.urlopen(f"{API}/dashboard?days={days}", timeout=30) as r:
        return json.load(r)


@server.tool()
def campaign_performance(days: int = 30) -> dict:
    """Investimento, leads, CPL, CPA, ROAS e CTR por campanha, com o período anterior. days: 7, 30 ou 90."""
    d = dashboard(days)
    return {k: d[k] for k in ("period", "totals", "previous_totals", "campaigns")}


@server.tool()
def attribution(days: int = 30) -> list:
    """Leads e receita por canal em primeiro toque e último toque. days: 7, 30 ou 90."""
    return dashboard(days)["attribution"]


@server.tool()
def funnel_and_events(days: int = 30) -> dict:
    """Funil do site (visita, formulário, lead) e relatório de eventos. days: 7, 30 ou 90."""
    d = dashboard(days)
    return {"funnel": d["funnel"], "events": d["events"]}


if __name__ == "__main__":
    server.run()
