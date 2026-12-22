# Segurança

## O que está feito
- RLS em todas as tabelas, sem policies; `anon` e `authenticated` sem acesso a tabelas e funções.
- Segredos fora do repositório. No banco, a chave de administrador é guardada só como hash.
- Webhook assinado (HMAC-SHA256) com comparação em tempo constante.
- Validação e limite de tamanho das entradas; honeypot no formulário; saída escapada no front.
- Limite de requisições com IP guardado só como hash; teto diário de IA.
- Dados pessoais mascarados na API pública; o agente não recebe nomes nem e-mails.
- Texto livre do lead é tratado como dado, e o efeito da IA na nota é limitado a ±15.
- Erros internos não vazam para o cliente.

## Limitações (bom saber dizer na entrevista)
- O webhook não tem proteção contra repetição (falta timestamp na assinatura).
- O limite por IP confia no cabeçalho `x-forwarded-for`.
- O painel é público porque os dados são fictícios. Com dados reais, exigiria login.
- Sem banner de consentimento. Com usuários reais, o tracker precisa de consentimento (LGPD).
- Plano gratuito não tem backup automático.
