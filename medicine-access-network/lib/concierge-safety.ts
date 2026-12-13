import { createHmac, randomBytes } from 'node:crypto'
import { isIP } from 'node:net'
import { z } from 'zod'
import { readSmallJson } from './request-body'

export const CONCIERGE_MAX_MESSAGES = 8
export const CONCIERGE_MAX_MESSAGE_CHARACTERS = 1000
export const CONCIERGE_MAX_TOTAL_CHARACTERS = 5000
export const CONCIERGE_RATE_WINDOW_SECONDS = 3600
export const CONCIERGE_RATE_MAX_ATTEMPTS = 5

export const CONCIERGE_RESPONSE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Pragma': 'no-cache',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
} as const

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(CONCIERGE_MAX_MESSAGE_CHARACTERS)
    .refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)),
}).strict()

const requestSchema = z.object({
  mode: z.enum(['discover', 'concierge']).default('concierge'),
  messages: z.array(messageSchema).min(1).max(CONCIERGE_MAX_MESSAGES),
  consent: z.literal(true),
}).strict().refine(value => value.messages.at(-1)?.role === 'user')
  .refine(value => value.messages.reduce((total, message) => total + message.content.length, 0) <= CONCIERGE_MAX_TOTAL_CHARACTERS)

export type ConciergeRequest = z.infer<typeof requestSchema>
export type ConciergeSafetyFailure = {
  ok: false
  status: 400 | 403 | 405 | 413 | 415 | 429 | 503
  error: string
  retryAfter?: number
}

/** Only plain text user/assistant turns are accepted. System messages, tools,
 * attachments, provider configuration, and arbitrary client fields never enter
 * the model request. Errors intentionally contain no submitted values. */
export async function readConciergeRequest(request: Request): Promise<
  { ok: true; data: ConciergeRequest } | ConciergeSafetyFailure
> {
  if (request.method !== 'POST') return { ok: false, status: 405, error: 'Use POST for this request.' }
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  if (origin !== new URL(request.url).origin || (fetchSite && fetchSite !== 'same-origin')) {
    return { ok: false, status: 403, error: 'Open the AI guide from this website.' }
  }
  const body = await readSmallJson(request)
  if (!body.ok) return body
  const parsed = requestSchema.safeParse(body.data)
  if (!parsed.success) {
    return { ok: false, status: 400, error: 'Keep messages under 1,000 characters, use a short conversation, and accept the AI privacy notice.' }
  }
  return { ok: true, data: parsed.data }
}

type RateEnvironment = {
  VERCEL?: string
  VERCEL_ENV?: string
  NODE_ENV?: string
  CONTACT_RATE_LIMIT_SECRET?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
}

type RateClient = {
  rpc: (
    name: 'check_and_record_contact_rate_limit',
    args: { p_ip_address: string; p_window_seconds: number; p_max_attempts: number },
  ) => PromiseLike<{ data: unknown; error: unknown }>
}

/** Vercel overwrites x-forwarded-for. Other production hosts must configure a
 * trusted edge before enabling this API; never trust caller-supplied headers.
 * The namespace keeps AI usage separate from facilitator contact quotas.
 * Neither IP addresses nor conversation text are persisted by this helper. */
function trustedClientIp(request: Request, environment: RateEnvironment): string | null {
  const ip = environment.VERCEL === '1'
    ? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    : environment.NODE_ENV !== 'production' ? '127.0.0.1' : null
  return ip && isIP(ip) ? ip : null
}

function rateKey(request: Request, environment: RateEnvironment): string | null {
  const ip = trustedClientIp(request, environment)
  const secret = environment.CONTACT_RATE_LIMIT_SECRET || environment.SUPABASE_SERVICE_ROLE_KEY
  if (!ip || !secret) return null
  return createHmac('sha256', secret).update(`concierge:v1:${ip}`).digest('hex')
}

type RateResult = { ok: true } | ConciergeSafetyFailure

/** Preview has no production service-role credentials. This deliberately
 * limited, process-local fallback is only used for VERCEL_ENV=preview. It is
 * not a distributed quota: cold starts reset it, so production never uses it.
 * At most 50 accepted calls/hour/process and five/hour/IP. Map keys are
 * ephemeral HMACs; neither raw IPs nor conversation text enter memory maps. */
export function createPreviewConciergeRateLimiter(now: () => number = Date.now) {
  const ephemeralSecret = randomBytes(32)
  const requestsByKey = new Map<string, number[]>()
  let accepted: number[] = []
  return (request: Request, environment: RateEnvironment): RateResult => {
    const ip = trustedClientIp(request, environment)
    if (environment.VERCEL_ENV !== 'preview' || !ip) {
      return { ok: false, status: 503, error: 'The AI guide is temporarily unavailable. You can still browse the directory.' }
    }
    const time = now()
    const threshold = time - CONCIERGE_RATE_WINDOW_SECONDS * 1000
    accepted = accepted.filter(timestamp => timestamp > threshold)
    for (const [key, times] of requestsByKey) {
      const recent = times.filter(timestamp => timestamp > threshold)
      if (recent.length) requestsByKey.set(key, recent)
      else requestsByKey.delete(key)
    }
    const key = createHmac('sha256', ephemeralSecret).update(`concierge-preview:v1:${ip}`).digest('hex')
    const recent = requestsByKey.get(key) ?? []
    if (accepted.length >= 50 || recent.length >= CONCIERGE_RATE_MAX_ATTEMPTS) {
      return { ok: false, status: 429, retryAfter: CONCIERGE_RATE_WINDOW_SECONDS, error: 'The AI preview has reached its hourly limit. Try again in an hour, or browse the directory.' }
    }
    accepted.push(time)
    requestsByKey.set(key, [...recent, time])
    return { ok: true }
  }
}

const previewLimiter = createPreviewConciergeRateLimiter()

/** Uses the existing atomic service-role-only RPC: five attempts per rolling
 * hour, shared across server instances. Fail closed if the rate service is
 * unavailable. Call before any model request, without logging thrown errors. */
export async function enforceConciergeRateLimit(
  request: Request,
  client?: RateClient,
  environment: RateEnvironment = process.env,
): Promise<RateResult> {
  if (environment.VERCEL_ENV === 'preview') return previewLimiter(request, environment)
  const key = rateKey(request, environment)
  if (!key || !client) return { ok: false, status: 503, error: 'The AI guide is temporarily unavailable. You can still browse the directory.' }
  try {
    const { data, error } = await client.rpc('check_and_record_contact_rate_limit', {
      p_ip_address: key,
      p_window_seconds: CONCIERGE_RATE_WINDOW_SECONDS,
      p_max_attempts: CONCIERGE_RATE_MAX_ATTEMPTS,
    })
    if (error || typeof data !== 'boolean') {
      return { ok: false, status: 503, error: 'The AI guide is temporarily unavailable. You can still browse the directory.' }
    }
    if (!data) {
      return { ok: false, status: 429, retryAfter: CONCIERGE_RATE_WINDOW_SECONDS, error: 'You’ve reached the AI guide’s hourly limit for this connection. Try again in an hour, or browse the directory.' }
    }
    return { ok: true }
  } catch {
    return { ok: false, status: 503, error: 'The AI guide is temporarily unavailable. You can still browse the directory.' }
  }
}
