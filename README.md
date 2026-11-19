# Monitoramento de Serviços WhatsApp

Acompanhamento diário da utilização e da avaliação dos serviços públicos disponibilizados pelo WhatsApp.

## Como funciona
- **Painel público** (sem senha): Monitoramento, Registros Diários, Avaliações, e Comentários.
- **Configurações** (e-mail autorizado + senha comum): envio das duas planilhas diárias (Bigdata + Canais Digitais), com prévia e conferência de duplicidades; gestão de e-mails e da senha comum (administradores).
- **Banco**: Supabase. Leitura pública; gravação só pela Edge Function `config-api`.

## Desenvolvimento
```bash
npm install
cp .env.example .env   # chaves públicas do Supabase
npm run dev
npm run build
```

## Supabase
- Migrações em `supabase/migrations/`.
- Função em `supabase/functions/config-api/` (deploy: `supabase functions deploy config-api --no-verify-jwt`).

## Deploy
Vercel, build `npm run build`, saída `dist`. Variáveis: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Publicação
Produção na Vercel, conectada a este repositório (branch main).
