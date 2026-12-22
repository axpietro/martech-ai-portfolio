# Definição das métricas

Datas no fuso America/Sao_Paulo. Leads, clientes e receita seguem a **coorte**: contam os leads criados no período e o que aconteceu com eles até hoje.

| Métrica | Cálculo |
|---|---|
| CTR | cliques ÷ impressões |
| CPC | investimento ÷ cliques |
| Conversão | leads ÷ cliques |
| CPL | investimento ÷ leads |
| CPA | investimento ÷ clientes |
| ROAS | receita ÷ investimento |
| MQL | pontuação ≥ 45, ou estágio já mais avançado |

Divisão por zero aparece como vazio. Em B2B o ROAS de períodos recentes tende a parecer baixo, porque a venda demora.

## Atribuição
Primeiro toque: primeiro evento com UTM antes da conversão. Último toque: o mais recente. Sem eventos, vale a UTM do próprio lead; sem UTM, "direto".

## Pontuação (0 a 100)
Porte: 35, 25 ou 10. Cargo: decisor 30, influenciador 20, outros 5. Intenção na mensagem: 20. E-mail corporativo: 10. Telefone: 5. IA: de -15 a +15.

## Regras de diagnóstico
- CPL acima de 2x a média paga (alta)
- CTR abaixo de 70% do período anterior (alta)
- ROAS abaixo de 1 com no máximo 1 cliente (média)
- ROAS de 4 ou mais e CPL até a média, sem outro alerta: escalar (baixa)
