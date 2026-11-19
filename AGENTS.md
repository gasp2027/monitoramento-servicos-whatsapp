# Monitoramento de Serviços WhatsApp

Painel React (Vite + TanStack Router + Recharts + Tailwind 4) com Supabase.

- Leitura é pública (RLS só permite SELECT). **Toda escrita** passa pela Edge Function `supabase/functions/config-api`, que exige e-mail autorizado + senha comum (aba Configurações).
- A senha comum fica só como hash bcrypt em `config_senha`. Nunca registre a senha em arquivos do repositório.
- Atualização diária: Word (data, quantitativos, regras) + planilha LimeSurvey. A leitura está em `src/lib/wa/importacao.ts` (colunas por letra: G data, J nota canal, K–V critérios canal, W nota serviço, X–AH critérios serviço, AI comentário, AJ canal, AO ID do serviço, AP nome). Serviços com o mesmo ID são unificados (ID prevalece sobre o nome).
- Comentário que começa com "teste" não entra na análise. CPF, nome e IP da planilha nunca são lidos nem gravados.
- O período automático do Monitoramento fica em `src/lib/wa/periodo-monitoramento.ts` e só vale nessa tela.
- Tema: variáveis em `src/styles.css` (paleta Modelo Cores: tinta #14282A, papel #EFE9DC, dourado #B3862F, verde #2F6B63, alerta #9B4A3D).
