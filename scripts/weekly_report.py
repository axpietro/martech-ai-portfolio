#!/usr/bin/env python3
"""Relatório semanal em Markdown a partir da API pública. Uso: python3 scripts/weekly_report.py [dias]"""
import json
import os
import sys
import urllib.request

API = os.environ.get("API_URL", "https://kebxpycxixsdwtwrnwcm.supabase.co/functions/v1/api")


def brl(v) -> str:
    return "—" if v is None else "R$ " + f"{float(v):,.2f}".translate(str.maketrans(",.", ".,"))


def change(now, prev) -> str:
    return "—" if not prev or now is None else f"{(now - prev) / prev:+.0%}"


def build(data: dict) -> str:
    t, p, period = data["totals"], data["previous_totals"], data["period"]
    out = [f"# Relatório de marketing: {period['from']} a {period['to']}", "", "| Indicador | Valor | vs. período anterior |", "|---|---|---|"]
    for label, key, fmt in (("Investimento", "spend", brl), ("Leads", "leads", str), ("CPL", "cpl", brl),
                            ("Clientes", "customers", str), ("CPA", "cpa", brl), ("ROAS", "roas", lambda v: f"{v}x")):
        out.append(f"| {label} | {fmt(t[key])} | {change(t[key], p[key])} |")
    out += ["", "## Campanhas pagas", "", "| Campanha | Investimento | Leads | CPL |", "|---|---|---|---|"]
    for c in data["campaigns"]:
        if float(c["spend"]) > 0:
            out.append(f"| {c['campaign'].replace('|', '/')} | {brl(c['spend'])} | {c['leads']} | {brl(c['cpl'])} |")
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 7
    with urllib.request.urlopen(f"{API}/dashboard?days={days}", timeout=30) as r:
        print(build(json.load(r)), end="")
