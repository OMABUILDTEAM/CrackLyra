function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export const env = {
  apiUrl: trimTrailingSlash(
    process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
  ),
  supabaseUrl: trimTrailingSlash(process.env.NEXT_PUBLIC_SUPABASE_URL || ""),
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  allowDevToken:
    process.env.NEXT_PUBLIC_ALLOW_DEV_TOKEN === "true" ||
    process.env.NODE_ENV === "development",
} as const;

export const isSupabaseConfigured = Boolean(
  env.supabaseUrl && env.supabaseAnonKey
);
