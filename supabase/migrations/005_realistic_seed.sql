-- Dados fictícios com aparência de operação real: e-mail no domínio .example da própria empresa
-- e cargo sem marca de gênero trocada. O sufixo vem do e-mail original, então o demo_tick continua idempotente.
create or replace function fictional_email(p_name text, p_company text, p_seed text) returns text
language sql immutable set search_path = public as $$
  select translate(lower(replace(p_name, ' ', '.')), 'áàâãéêíóôõúç', 'aaaaeeiooouc') || (abs(hashtext(p_seed)::bigint) % 100000) || '@' ||
         regexp_replace(translate(lower(coalesce(p_company, 'empresa')), 'áàâãéêíóôõúç', 'aaaaeeiooouc'), '[^a-z0-9]', '', 'g') || '.example';
$$;

create or replace function tidy_seed_lead() returns trigger language plpgsql set search_path = public as $$
begin
  if new.email ~ '^[a-z0-9_]+\.[0-9]+@example\.com$' and not new.is_test then
    new.email := fictional_email(new.name, new.company, new.email);
  end if;
  new.job_title := replace(new.job_title, 'Coordenadora de RH', 'Coordenação de RH');
  -- A carga fictícia recebe a mesma pontuação por regras da aplicação, com o motivo de cada ponto.
  if new.qualification_reason = 'Carga inicial fictícia' then
    declare
      size_p int := case when new.company_size >= 500 then 35 when new.company_size >= 50 then 25 else 10 end;
      job_p int := case when new.job_title ~* '\m(cfo|ceo|coo|diretor|diretora|head|vp)\M' then 30 when new.job_title ~* 'gerente|coordena' then 20 else 5 end;
      intent_p int := case when new.status in ('sql','opportunity','customer') then 20 else 0 end;
    begin
      if intent_p > 0 then new.message := coalesce(new.message, 'Quero uma demonstração para o time financeiro.'); end if;
      new.score := size_p + job_p + intent_p + 10;
      new.temperature := case when new.score >= 70 then 'hot' when new.score >= 45 then 'warm' else 'cold' end;
      new.qualification_reason := concat_ws('; ',
        '+' || size_p || case size_p when 35 then ' empresa enterprise' when 25 then ' empresa mid-market' else ' empresa pequena' end,
        '+' || job_p || case job_p when 30 then ' cargo decisor' when 20 then ' cargo influenciador' else ' cargo operacional' end,
        case when intent_p > 0 then '+20 intenção de compra na mensagem' end,
        '+10 e-mail corporativo');
    end;
  end if;
  return new;
end $$;

drop trigger if exists tidy_seed_lead on leads;
create trigger tidy_seed_lead before insert or update on leads for each row execute function tidy_seed_lead();
update leads set job_title = job_title where not is_test;
revoke all on function fictional_email(text, text, text), tidy_seed_lead() from public, anon, authenticated;
