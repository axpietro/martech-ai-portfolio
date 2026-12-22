#!/usr/bin/env python3
"""Normaliza exportações CSV do Google Ads / Meta Ads para a tabela ad_metrics.

Uso: python3 scripts/import_ads.py arquivo.csv > upsert.sql
Gera um SQL idempotente (ON CONFLICT) e rejeita linhas inválidas com o motivo no stderr.
Somente biblioteca padrão.
"""
import csv
import re
import sys
from datetime import datetime

# nomes de coluna de cada plataforma (pt e en) -> nome interno
ALIASES = {
    "date": ("date", "day", "dia", "data", "reporting starts"),
    "utm_campaign": ("utm_campaign", "campaign", "campaign name", "campanha", "nome da campanha"),
    "impressions": ("impressions", "impr.", "impressões"),
    "clicks": ("clicks", "link clicks", "cliques"),
    "spend": ("spend", "cost", "custo", "amount spent (brl)", "valor usado (brl)"),
}


def number(text: str) -> float:
    """Aceita '1.234,56' (pt-BR), '1,234.56' (en-US), 'R$ 10' e inteiros."""
    s = re.sub(r"[^\d,.\-]", "", text or "")
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".") if s.rfind(",") > s.rfind(".") else s.replace(",", "")
    elif "," in s:
        s = s.replace(",", "") if re.fullmatch(r"\d{1,3}(,\d{3})+", s) else s.replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(\.\d{3})+", s):
        s = s.replace(".", "")
    value = float(s)
    if value < 0:
        raise ValueError("valor negativo")
    return value


def parse_date(text: str) -> str:
    for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(text.strip(), fmt).date().isoformat()
        except ValueError:
            pass
    raise ValueError(f"data inválida: {text!r}")


def normalize(rows):
    """Retorna (linhas válidas agregadas por data+campanha, erros)."""
    totals, errors = {}, []
    for line, raw in enumerate(rows, start=2):
        low = {(k or "").strip().lower(): v for k, v in raw.items()}
        try:
            found = {key: next(low[a] for a in names if a in low) for key, names in ALIASES.items()}
            date = parse_date(found["date"])
            campaign = found["utm_campaign"].strip().lower()
            if not re.fullmatch(r"[a-z0-9_\-]{1,100}", campaign):
                raise ValueError(f"utm_campaign fora do padrão: {campaign!r}")
            imp, clk, spend = int(number(found["impressions"])), int(number(found["clicks"])), number(found["spend"])
            if clk > imp:
                raise ValueError("cliques maiores que impressões")
        except StopIteration:
            errors.append((line, "coluna obrigatória ausente"))
            continue
        except (ValueError, AttributeError) as e:
            errors.append((line, str(e)))
            continue
        t = totals.setdefault((date, campaign), [0, 0, 0.0])
        t[0] += imp
        t[1] += clk
        t[2] += spend
    return [(d, c, i, k, round(s, 2)) for (d, c), (i, k, s) in sorted(totals.items())], errors


def to_sql(rows) -> str:
    if not rows:
        return "-- nada para importar\n"
    # date e campaign já passaram por validação estrita (regex/strptime), sem risco de injeção
    values = ",\n".join(f"  (date '{d}', '{c}', {i}, {k}, {s})" for d, c, i, k, s in rows)
    return (
        "insert into ad_metrics (date, campaign_id, impressions, clicks, spend)\n"
        "select v.date, c.id, v.impressions, v.clicks, v.spend from (values\n"
        f"{values}\n) as v(date, utm_campaign, impressions, clicks, spend)\n"
        "join campaigns c using (utm_campaign)\n"
        "on conflict (date, campaign_id) do update set\n"
        "  impressions = excluded.impressions, clicks = excluded.clicks, spend = excluded.spend;\n"
    )


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    with open(sys.argv[1], newline="", encoding="utf-8-sig") as f:
        sample = f.read(2048)
        f.seek(0)
        rows, errors = normalize(csv.DictReader(f, delimiter=";" if sample.split("\n")[0].count(";") else ","))
    for line, msg in errors:
        print(f"linha {line}: {msg}", file=sys.stderr)
    print(to_sql(rows), end="")
    print(f"{len(rows)} registros válidos, {len(errors)} rejeitados", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
