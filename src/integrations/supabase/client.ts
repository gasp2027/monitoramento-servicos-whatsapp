import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!url || !key) {
  throw new Error("Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY (veja .env.example).");
}

/** Cliente somente-leitura: o acesso público só consegue SELECT (RLS). Gravações passam pela função config-api. */
export const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
export const FUNCAO_URL = `${url}/functions/v1/config-api`;
