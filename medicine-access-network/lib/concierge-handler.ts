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
  } catch {
    return json({ error: 'The AI could not complete this request. Please try again later, or explore the directory directly.', code: 'ai_unavailable' }, 503)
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
