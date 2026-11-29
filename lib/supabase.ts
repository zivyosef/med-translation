// חיבור יחיד ל-Supabase. רק המפתח הציבורי (anon). ההרשאות נאכפות בשרת דרך RLS.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!isConfigured) return null;
  if (!client) client = createClient(url as string, anonKey as string);
  return client;
}
