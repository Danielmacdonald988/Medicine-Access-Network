import { createClient } from '@supabase/supabase-js'
import { handleConciergeRequest } from '@/lib/concierge-handler'
import { generateConciergePlan } from '@/lib/concierge-plan'
import { retrieveConciergeDirectory } from '@/lib/concierge-directory'
import { enforceConciergeRateLimit } from '@/lib/concierge-safety'
import { createAdminSupabaseClient } from '@/lib/supabaseAdmin'
import { getTranslation } from '@/lib/i18n/server'

export const runtime = 'nodejs'
export const maxDuration = 40

export async function POST(request: Request) {
  return handleConciergeRequest(request, {
    // On deployed Vercel Functions the SDK reads the per-request OIDC token
    // from platform request context, not necessarily an environment variable.
    available: () => process.env.TFN_AI_ENABLED !== 'false' && Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL === '1'),
    limit: async (req) => {
      try {
        return await enforceConciergeRateLimit(req, process.env.VERCEL_ENV === 'preview' ? undefined : createAdminSupabaseClient())
      } catch {
        return { ok: false, status: 503, error: 'The AI guide is temporarily unavailable. You can still browse the directory.' }
      }
    },
    plan: async (data, signal) => {
      const { locale } = await getTranslation()
      return generateConciergePlan(data.messages, data.mode, locale, signal)
    },
    retrieve: async (preferences) => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      if (!url || !key) throw new Error('Directory unavailable')
      // Anonymous access to the public projection, regardless of sign-in state.
      const publicDirectory = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
      return retrieveConciergeDirectory(publicDirectory, preferences)
    },
  })
}
