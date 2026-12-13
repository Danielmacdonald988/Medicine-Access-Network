import { CONCIERGE_RESPONSE_HEADERS, readConciergeRequest, type ConciergeSafetyFailure } from './concierge-safety'
import type { ConciergeResponse } from './concierge-contract'
import type { ConciergeDirectoryResult, ConciergePreferences } from './concierge-directory'
import type { ConciergePlan } from './concierge-plan'
import type { ConciergeRequest } from './concierge-safety'

export interface ConciergeDependencies {
  available: () => boolean
  limit: (request: Request) => Promise<{ ok: true } | ConciergeSafetyFailure>
  plan: (data: ConciergeRequest, signal: AbortSignal) => Promise<ConciergePlan>
  retrieve: (preferences: ConciergePreferences) => Promise<ConciergeDirectoryResult>
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...CONCIERGE_RESPONSE_HEADERS, ...headers } })
}

/** Return only a fixed diagnostic category. Never serialize provider messages,
 * response bodies, request headers, generated text, or arbitrary error names. */
export function providerFailureReason(error: unknown): 'authentication' | 'budget' | 'access' | 'verification_required' | 'access_policy' | 'routing_policy' | 'rate_limit' | 'output_validation' | 'timeout' | 'unavailable' {
  let current = error
  let fallback: ReturnType<typeof providerFailureReason> = 'unavailable'
  for (let depth = 0; depth < 3; depth++) {
    if (typeof current !== 'object' || current === null) break
    try {
      const failure = current as { statusCode?: unknown; name?: unknown; type?: unknown; code?: unknown; cause?: unknown; data?: unknown; response?: unknown; responseBody?: unknown }
      const exactReason = (value: unknown): 'verification_required' | 'access_policy' | 'routing_policy' | undefined => {
        switch (value) {
          case 'customer_verification_required': return 'verification_required'
          case 'access_policy_denied': return 'access_policy'
          case 'forbidden': return 'routing_policy'
        }
      }
      if (failure.name === 'GatewayAccessPolicyDeniedError') return 'access_policy'
      if (failure.name === 'GatewayForbiddenError') return 'routing_policy'
      const directReason = exactReason(failure.type) ?? exactReason(failure.code)
      if (directReason) return directReason

      // Gateway preserves unrecognized upstream error types in its APICallError
      // cause. Read only fixed type/code fields; discard all other content.
      const payloads = [failure.data, failure.response]
      if (typeof failure.responseBody === 'string' && failure.responseBody.length <= 8192 && Buffer.byteLength(failure.responseBody, 'utf8') <= 8192) {
        try { payloads.push(JSON.parse(failure.responseBody)) } catch { /* Not JSON; no diagnostic detail. */ }
      }
      for (const payload of payloads) {
        if (typeof payload !== 'object' || payload === null) continue
        const detail = (payload as { error?: unknown }).error
        if (typeof detail !== 'object' || detail === null) continue
        const fields = detail as { type?: unknown; code?: unknown }
        const reason = exactReason(fields.type) ?? exactReason(fields.code)
        if (reason) return reason
      }

      switch (failure.statusCode) {
        case 401: if (fallback === 'unavailable') fallback = 'authentication'; break
        case 402: if (fallback === 'unavailable') fallback = 'budget'; break
        case 403: if (fallback === 'unavailable') fallback = 'access'; break
        case 429: if (fallback === 'unavailable') fallback = 'rate_limit'; break
        case 408: if (fallback === 'unavailable') fallback = 'timeout'; break
      }
      switch (failure.name) {
        case 'AI_NoObjectGeneratedError':
        case 'ZodError': if (fallback === 'unavailable') fallback = 'output_validation'; break
        case 'AbortError':
        case 'TimeoutError': if (fallback === 'unavailable') fallback = 'timeout'; break
      }
      current = failure.cause
    } catch {
      // Even a hostile getter cannot make diagnostics expose an error value.
      return fallback
    }
  }
  return fallback
}

/** Fixed destinations and server-owned profile records are never model URLs.
 * Non-discovery intents cannot generate profile matches or outreach drafts. */
export async function handleConciergeRequest(request: Request, deps: ConciergeDependencies) {
  const parsed = await readConciergeRequest(request)
  if (!parsed.ok) return json({ error: parsed.error }, parsed.status)
  if (!deps.available()) return json({ error: 'The AI connection is not available yet. You can still explore the directory and published resources.', code: 'ai_unavailable' }, 503)
  let limit: { ok: true } | ConciergeSafetyFailure
  try {
    limit = await deps.limit(request)
  } catch {
    return json({ error: 'The AI guide is temporarily unavailable. You can still browse the directory.', code: 'ai_unavailable' }, 503)
  }
  if (!limit.ok) return json({ error: limit.error, code: limit.status === 429 ? 'rate_limited' : 'ai_unavailable' }, limit.status, limit.retryAfter ? { 'Retry-After': String(limit.retryAfter) } : {})
  let plan: ConciergePlan
  try {
    plan = await deps.plan(parsed.data, request.signal)
  } catch (failure) {
    return json({ error: 'The AI could not complete this request. Please try again later, or explore the directory directly.', code: 'ai_unavailable', reason: providerFailureReason(failure) }, 503)
  }
  if (plan.intent !== 'discover') {
    const urgent = plan.intent === 'urgent'
    return json({
      reply: plan.reply,
      preferences: {}, profiles: [], totalMatches: 0, searchUrl: '/facilitators',
      suggestedQuestions: [], discoveries: [], draft: null,
      notices: ['The AI concierge helps with directory discovery. It cannot assess clinical suitability or provide treatment.'],
      resources: [{
        title: urgent ? 'Urgent support' : 'Scope of practice',
        href: urgent ? '/resources/emergency' : '/resources/scope-of-practice',
        description: urgent ? 'Find information about seeking immediate help.' : 'Understand the difference between nonclinical support and licensed care.',
      }],
    } satisfies ConciergeResponse)
  }
  try {
    const directory = await deps.retrieve(plan.preferences)
    return json({
      ...directory,
      reply: plan.reply,
      preferences: plan.preferences,
      suggestedQuestions: plan.suggestedQuestions,
      discoveries: plan.discoveries,
      draft: plan.draft,
    } satisfies ConciergeResponse)
  } catch {
    return json({ error: 'The directory is temporarily unavailable, so we could not verify matching profiles. Please try the directory again shortly.', code: 'directory_unavailable' }, 503)
  }
}
