# Monitoramento de Serviços WhatsApp

Painel React (Vite + TanStack Router + Recharts + Tailwind 4) com Supabase.

- Leitura é pública (RLS só permite SELECT). **Toda escrita** passa pela Edge Function `supabase/functions/config-api`, que exige e-mail autorizado + senha comum (aba Configurações).
- A senha comum fica só como hash bcrypt em `config_senha`. Nunca registre a senha em arquivos do repositório.
- Atualização diária: duas planilhas XLSX, reconhecidas pelo conteúdo. **Bigdata** (quantitativos): usa só a coluna WhatsApp (hoje, D); a data vem de "Filtros aplicados" e o export deve cobrir um único dia; serviço monitorado ausente = 0. **Canais Digitais** (avaliações, LimeSurvey): colunas por letra G data, J nota canal, K–V critérios canal, W nota serviço, X–AH critérios serviço, AI comentário, AJ canal, AO ID do serviço, AP nome; só linhas WHATSAPP com nota em W e serviço preenchido. Leitura em `src/lib/wa/importacao.ts`. Serviços com o mesmo ID são unificados (ID prevalece sobre o nome). Reenviar o mesmo dia atualiza as quantidades (marcar "substituir") e não duplica avaliações.
- Comentário que começa com "teste" não entra na análise. CPF, nome e IP da planilha nunca são lidos nem gravados.
- Comentário válido = todo registro não vazio (mesmo de um caractere, como "K" ou "."); sem sinal avaliativo, o sentimento é "neutro". Só o comentário vazio fica sem sentimento.
- Não duplicar: pela ID da resposta e, nas linhas antigas sem ID, pela impressão digital (data, serviço, notas, comentário, critérios). Se a planilha trouxer o ID de um serviço e o nome de outro, a impressão é testada com os dois serviços, porque a linha antiga foi gravada pelo nome.
- Testes: `npm test` (Node 22+). `supabase/ajustes_dados_alinhar_painel_velho.sql` é um ajuste pontual de dados (24/11/2026) para igualar o painel novo ao velho; não é uma migração.
- O período automático do Monitoramento fica em `src/lib/wa/periodo-monitoramento.ts` e só vale nessa tela.
- Tema: variáveis em `src/styles.css` (paleta Modelo Cores: tinta #14282A, papel #EFE9DC, dourado #B3862F, verde #2F6B63, alerta #9B4A3D).
