-- Ajustes de dados para igualar o painel novo ao painel velho (referência), conferidos em 24/11/2026.
-- Rode no SQL Editor do Supabase (papel de serviço). Tudo em uma transação.
-- Efeito esperado: 9.860 -> 9.833 avaliações; 5.490 -> 5.489 comentários; sentimentos 4.071 / 397 / 1.021.

begin;

-- 1) Duplicata da resposta 966971 (18/11): mantém a linha antiga (CNH, como no painel velho), remove a nova
delete from public.avaliacoes where id = 'c0d99ba7-82b3-4f55-8fb0-9c3f60ce72b6' and id_resposta = '966971';
update public.avaliacoes set id_resposta = '966971' where id = 'ce64a77c-dc0a-5e84-8ecb-27ad311f9611' and id_resposta is null;

-- 2) 26 respostas incompletas (sem data de envio) de 19 a 22/11, que o painel velho não conta
delete from public.avaliacoes where id_resposta in (
  '967681',
  '967691',
  '967771',
  '967945',
  '968063',
  '968101',
  '968214',
  '968361',
  '968417',
  '968579',
  '968589',
  '968608',
  '968634',
  '968647',
  '968692',
  '968714',
  '968736',
  '968782',
  '968952',
  '969066',
  '969245',
  '969275',
  '969473',
  '969518',
  '969936',
  '970092'
);

-- 3) Sentimentos de 19 a 23/11 iguais aos do painel velho (inclui os 3 comentários de um caractere, como neutros)
update public.avaliacoes set sentimento = 'positivo' where id in (
  'd5593a9b-06f1-46e8-b617-cec302fe4a19',
  '3cddff4a-6a21-48d9-9dc0-00fa0034b858',
  'b74637d3-6917-44d1-8376-279bf88326e2',
  '825f0d57-ced3-4ed0-80b9-d0f88778cd11',
  '6133378e-e2fa-4cd1-bf30-60ebec31def0',
  'ecd6fa04-c7a7-480c-bfd3-7eec0fb364d6',
  '91268565-4813-4d3d-8c79-e033c00c6208',
  'dcea0ba9-0a2b-429a-9a62-d638327a587a',
  '1b38a6e4-54e8-4638-9b39-0b3d82bb7cde',
  '548e7063-2078-481c-a6be-65dadea1fc45'
);

update public.avaliacoes set sentimento = 'neutro' where id in (
  '453cfa77-3fc0-47af-9bd3-5242e875fba2',
  '948fd9ef-9a2a-42c9-bdf3-14363c1688c4',
  '417e8242-3d84-4391-b432-e15d917e1405',
  '23b56d2f-ca0a-4788-ae9c-0bb611966f4b',
  'd27df51a-d9ee-41f0-a4b8-a8ed4dcfc517',
  '2d6c0d33-ea17-44a5-9de9-cf4ab4a8744e',
  'dd3e6566-b104-41ca-8ac2-edde9522dd28'
);

update public.avaliacoes set sentimento = 'negativo' where id in (
  'e8c5f2ab-96a9-4889-ad9f-b0663cfd4448',
  '9e69e6f7-3b16-41a6-a3ce-051f7ca7c392',
  '83d9a3a6-69c9-40e4-aa1e-12832b06e895',
  '7fa592bb-ddef-4dc7-a285-a96c92671766',
  '7025b49b-4fb9-447b-8aee-cacb2819d35f',
  '682c64ba-6d86-40c5-9a5e-cbe4aa56fece',
  '532b8afa-bf4e-4561-a74e-270f613a06a1',
  '4be64f35-920a-407b-98f5-a3bcac9d9dc2',
  '34790160-f874-4aaa-a1d9-904fc4074d2c',
  '25b98596-c3a6-4ae6-9da5-d01fdd070776',
  'c06d23f7-8d3f-4356-a52c-cb6ce672c07d',
  '8177e74f-e65d-4a88-8d1d-cba598b9434c',
  'ae0590ab-163d-4341-a847-c14c6428c59b',
  'ed546c9b-e399-4247-ba59-d2a583f52e83',
  '9a58144c-4842-4006-8652-03e66a871609',
  '761d6b28-7cf6-40c7-af1a-6b1a0d380469',
  '48bafb7b-45fe-444a-96e4-0f99ad91c23f',
  '3018c528-974d-4e9a-9315-769dad92abd6',
  '280fe946-17eb-4b22-92ae-8b32639f8d8d',
  'ed54a246-64cc-42d5-8165-33b70c774e59',
  'afa51e4f-9fd5-4878-96fc-dbb44574bcfc',
  '972ee661-8660-4761-b843-01aec31f18cc',
  '6d0d1ae7-c5ae-4694-beeb-ccf164f35a75',
  '21c81e07-a1fe-4219-b68a-ca9ee0db933b'
);

-- Conferência (esperado: 9833 | 5489 | 4071 / 397 / 1021)
select count(*) as avaliacoes,
  count(*) filter (where btrim(comentario) <> '' and comentario !~* '^\s*teste') as comentarios,
  count(*) filter (where sentimento = 'positivo') as positivos,
  count(*) filter (where sentimento = 'neutro') as neutros,
  count(*) filter (where sentimento = 'negativo') as negativos
from public.avaliacoes;

-- Se os números não forem os esperados, rode 'rollback;' em vez de 'commit;'.
commit;
