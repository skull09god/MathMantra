import { z } from 'zod'
const envSchema = z.object({ VITE_SUPABASE_URL: z.string().url().optional().or(z.literal('')), VITE_SUPABASE_ANON_KEY: z.string().optional() })
export const env = envSchema.parse({ VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY })
export const hasSupabaseConfig = Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY)