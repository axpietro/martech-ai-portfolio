import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

// A service role fica só no servidor; o navegador nunca fala direto com o banco.
export const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

export async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}

export async function secret(key: string): Promise<string | null> {
  const row = await must(db.from('app_secrets').select('value').eq('key', key).maybeSingle());
  return (row as { value: string } | null)?.value ?? null;
}
