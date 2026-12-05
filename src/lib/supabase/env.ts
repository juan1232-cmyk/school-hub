// Public Supabase settings. NEXT_PUBLIC_* values are inlined at build time, so
// they must be read with the literal property names below.

export function getSupabaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!value) throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL (ver .env.example)")
  return value
}

export function getSupabaseAnonKey(): string {
  const value = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!value) throw new Error("Falta NEXT_PUBLIC_SUPABASE_ANON_KEY (ver .env.example)")
  return value
}
