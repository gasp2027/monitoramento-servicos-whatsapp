-- Corrige a Saneago (gravada como "SANEAGO - Saneamento de Goiás S.A.", o que duplicava sigla e nome no painel)
update servicos
   set orgao = 'Saneamento de Goiás S.A. (SANEAGO)'
 where orgao = 'SANEAGO - Saneamento de Goiás S.A.';

-- Trava: órgão vazio (serviço sem órgão) ou no formato "Nome (SIGLA)"
alter table servicos
  add constraint servicos_orgao_formato
  check (orgao = '' or orgao ~ '\S.*\s\([A-Z0-9]{2,15}\)$');
