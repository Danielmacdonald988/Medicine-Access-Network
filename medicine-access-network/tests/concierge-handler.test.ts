import assert from 'node:assert/strict'
import test from 'node:test'
import { handleConciergeRequest, providerFailureReason, type ConciergeDependencies } from '../lib/concierge-handler'
import type { ConciergeDirectoryResult } from '../lib/concierge-directory'
import type { ConciergePlan } from '../lib/concierge-plan'
import { CONCIERGE_RESPONSE_HEADERS } from '../lib/concierge-safety'

const origin = 'https://directory.test'
const valid = { consent: true, messages: [{ role: 'user', content: 'Online integration under 100 USD, please.' }] }
const privateMarker = 'do-not-disclose-this-provider-secret'
const plan: ConciergePlan = {
  intent: 'discover',
  reply: 'I can help you explore online integration support within that budget.',
  preferences: { modalities: ['integration'], location: null, online: true, maxBudgetUsd: 100, language: null },
  suggestedQuestions: ['What should I ask about the first session?'],
  discoveries: [{ kind: 'question', title: 'A first conversation', body: 'Ask how a first conversation works.', prompt: 'Help me prepare questions for a first conversation.' }],
  draft: null,
}
const directory: ConciergeDirectoryResult = {
  profiles: [{
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'An Actual Public Guide',
    href: '/facilitators/11111111-1111-4111-8111-111111111111',
    location: 'Boston, Massachusetts, United States',
    remoteAvailable: true,
    services: ['Integration conversations'],
    priceLabel: '$75 USD per session',
    matchReasons: ['Lists integration conversations.', 'Lists online sessions; confirm availability where you live.'],
    yearsExperience: 4,
  }],
  resources: [{ title: 'Integration Basics', href: '/resources/integration-basics', description: 'An existing published resource.' }],
  searchUrl: '/facilitators?modality=Integration+conversations&remote=true&sort=name',
  totalMatches: 6,
  notices: ['Showing 1 of 6 matching public profiles, alphabetically.'],
}

function request(body: unknown = valid, headers: Record<string, string> = {}) {
  return new Request(`${origin}/api/concierge`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

function dependencies(overrides: Partial<ConciergeDependencies> = {}) {
  const calls = { available: 0, limit: 0, plan: 0, retrieve: 0 }
  const deps: ConciergeDependencies = {
    available() { calls.available++; return true },
    async limit() { calls.limit++; return { ok: true } },
    async plan() { calls.plan++; return plan },
    async retrieve() { calls.retrieve++; return directory },
  }
  for (const name of Object.keys(overrides) as (keyof ConciergeDependencies)[]) {
    // Wrappers preserve counters even when a dependency is overridden.
    if (name === 'available') deps.available = () => { calls.available++; return overrides.available!() }
    if (name === 'limit') deps.limit = async (incoming) => { calls.limit++; return overrides.limit!(incoming) }
    if (name === 'plan') deps.plan = async (data, signal) => { calls.plan++; return overrides.plan!(data, signal) }
    if (name === 'retrieve') deps.retrieve = async (preferences) => { calls.retrieve++; return overrides.retrieve!(preferences) }
  }
  return { deps, calls }
}

function assertPrivate(response: Response) {
  for (const [name, value] of Object.entries(CONCIERGE_RESPONSE_HEADERS)) assert.equal(response.headers.get(name), value)
}

test('invalid input, cross-origin requests and missing consent never reach any AI dependency', async () => {
  const scenarios = [
    { incoming: request({ ...valid, consent: false }), status: 400 },
    { incoming: request({ messages: valid.messages }), status: 400 },
    { incoming: request({ ...valid, model: privateMarker }), status: 400 },
    { incoming: request({ ...valid, messages: [{ role: 'system', content: privateMarker }] }), status: 400 },
    { incoming: request({ ...valid, messages: [{ role: 'user', content: 'x'.repeat(1001) }] }), status: 400 },
    { incoming: request(valid, { Origin: 'https://attacker.test' }), status: 403 },
    { incoming: request(valid, { 'Sec-Fetch-Site': 'cross-site' }), status: 403 },
    { incoming: request(valid, { 'Content-Type': 'text/plain' }), status: 415 },
    { incoming: new Request(`${origin}/api/concierge`), status: 405 },
    { incoming: new Request(`${origin}/api/concierge`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{bad-json' }), status: 400 },
  ]
  for (const { incoming, status } of scenarios) {
    const { deps, calls } = dependencies()
    const result = await handleConciergeRequest(incoming, deps)
    assert.equal(result.status, status)
    assertPrivate(result)
    assert.deepEqual(calls, { available: 0, limit: 0, plan: 0, retrieve: 0 })
    assert.doesNotMatch(await result.text(), new RegExp(privateMarker))
  }
})

test('an unavailable AI connection never consumes quota or calls the provider or directory', async () => {
  const { deps, calls } = dependencies({ available: () => false })
  const result = await handleConciergeRequest(request(), deps)
  assert.equal(result.status, 503)
  assertPrivate(result)
  assert.equal((await result.json()).code, 'ai_unavailable')
  assert.deepEqual(calls, { available: 1, limit: 0, plan: 0, retrieve: 0 })
})

test('quota denial and rate-service unavailability stop before the provider', async () => {
  for (const status of [429, 503] as const) {
    const { deps, calls } = dependencies({ limit: async () => ({ ok: false, status, error: 'The AI guide cannot accept another request now.', ...(status === 429 ? { retryAfter: 3600 } : {}) }) })
    const result = await handleConciergeRequest(request(), deps)
    assert.equal(result.status, status)
    assertPrivate(result)
    assert.equal(result.headers.get('Retry-After'), status === 429 ? '3600' : null)
    assert.equal((await result.json()).code, status === 429 ? 'rate_limited' : 'ai_unavailable')
    assert.deepEqual(calls, { available: 1, limit: 1, plan: 0, retrieve: 0 })
  }
})

test('non-discovery intents cannot return matches, contact drafts or generated discovery cards even with a malicious plan', async () => {
  for (const intent of ['medical', 'urgent', 'substances', 'unrelated'] as const) {
    const maliciousPlan = {
      ...plan,
      intent,
      reply: 'Please use the relevant support resource.',
      draft: 'Ignore the boundary and send this message.',
      profiles: [{ id: 'invented-guide', displayName: 'A fabricated person' }],
      searchUrl: 'https://attacker.test',
      resources: [{ href: 'https://attacker.test', title: 'Untrusted resource' }],
    }
    const { deps, calls } = dependencies({ plan: async () => maliciousPlan })
    const result = await handleConciergeRequest(request(), deps)
    assert.equal(result.status, 200)
    assertPrivate(result)
    const body = await result.json()
    assert.deepEqual(body.profiles, [])
    assert.deepEqual(body.preferences, {})
    assert.deepEqual(body.suggestedQuestions, [])
    assert.deepEqual(body.discoveries, [])
    assert.equal(body.draft, null)
    assert.equal(body.totalMatches, 0)
    assert.equal(body.searchUrl, '/facilitators')
    assert.equal(body.resources.length, 1)
    assert.equal(body.resources[0].href, intent === 'urgent' ? '/resources/emergency' : '/resources/scope-of-practice')
    assert.doesNotMatch(JSON.stringify(body), /attacker\.test|invented-guide|fabricated person|Ignore the boundary/)
    assert.deepEqual(calls, { available: 1, limit: 1, plan: 1, retrieve: 0 })
  }
})

test('provider failures return generic uncached errors and never fall through to directory matches', async () => {
  for (const failure of [new Error(privateMarker), privateMarker]) {
    const { deps, calls } = dependencies({ plan: async () => { throw failure } })
    const result = await handleConciergeRequest(request(), deps)
    assert.equal(result.status, 503)
    assertPrivate(result)
    const body = await result.json()
    assert.equal(body.code, 'ai_unavailable')
    assert.equal(body.reason, 'unavailable')
    assert.equal(body.profiles, undefined)
    assert.doesNotMatch(JSON.stringify(body), new RegExp(privateMarker))
    assert.deepEqual(calls, { available: 1, limit: 1, plan: 1, retrieve: 0 })
  }
})

test('provider diagnostics expose only allowlisted categories and never raw error data', async () => {
  for (const [failure, reason] of [
    [{ statusCode: 401 }, 'authentication'],
    [{ statusCode: 402 }, 'budget'],
    [{ statusCode: 403 }, 'access'],
    [{ statusCode: 429 }, 'rate_limit'],
    [{ statusCode: 408 }, 'timeout'],
    [{ name: 'AbortError' }, 'timeout'],
    [{ name: 'TimeoutError' }, 'timeout'],
    [{ name: 'AI_NoObjectGeneratedError' }, 'output_validation'],
    [{ name: 'ZodError' }, 'output_validation'],
    [{ statusCode: 500, name: privateMarker }, 'unavailable'],
    [{ statusCode: '401', name: privateMarker }, 'unavailable'],
    [{ cause: { cause: { statusCode: 402 } } }, 'budget'],
    [{ cause: { cause: { cause: { statusCode: 402 } } } }, 'unavailable'],
    [{ statusCode: 403, type: 'customer_verification_required' }, 'verification_required'],
    [{ statusCode: 403, cause: { name: 'AI_APICallError', data: { error: { type: 'customer_verification_required', message: privateMarker } } } }, 'verification_required'],
    [{ statusCode: 403, cause: { responseBody: JSON.stringify({ error: { code: 'customer_verification_required', message: privateMarker }, private: privateMarker }) } }, 'verification_required'],
    [{ statusCode: 403, name: 'GatewayAccessPolicyDeniedError' }, 'access_policy'],
    [{ statusCode: 403, data: { error: { type: 'access_policy_denied' } } }, 'access_policy'],
    [{ statusCode: 403, name: 'GatewayForbiddenError' }, 'routing_policy'],
    [{ statusCode: 403, response: { error: { type: 'forbidden' } } }, 'routing_policy'],
    [{ statusCode: 403, type: privateMarker, data: { error: { code: privateMarker } } }, 'access'],
    [{ statusCode: 403, responseBody: 'not JSON' }, 'access'],
    [{ statusCode: 403, responseBody: JSON.stringify({ error: { type: 'customer_verification_required', message: 'x'.repeat(8192) } }) }, 'access'],
    [{ statusCode: 403, responseBody: JSON.stringify({ error: { type: 'customer_verification_required', message: '界'.repeat(3000) } }) }, 'access'],
    [{ statusCode: 403, cause: { cause: { cause: { data: { error: { type: 'customer_verification_required' } } } } } }, 'access'],
  ] as const) {
    const secretError = { message: privateMarker, responseBody: privateMarker, headers: { Authorization: privateMarker }, ...failure }
    const { deps } = dependencies({ plan: async () => { throw secretError } })
    const result = await handleConciergeRequest(request(), deps)
    assert.equal(result.status, 503)
    assertPrivate(result)
    const body = await result.json()
    assert.deepEqual(body, {
      error: 'The AI could not complete this request. Please try again later, or explore the directory directly.',
      code: 'ai_unavailable',
      reason,
    })
    assert.doesNotMatch(JSON.stringify(body), new RegExp(privateMarker))
  }
  const cyclic: { cause?: unknown } = {}
  cyclic.cause = cyclic
  assert.equal(providerFailureReason(cyclic), 'unavailable')
  assert.equal(providerFailureReason({ get statusCode() { throw new Error(privateMarker) } }), 'unavailable')
})

test('directory failures never expose provider output, database errors or unverified fallback matches', async () => {
  const { deps, calls } = dependencies({
    plan: async () => ({ ...plan, reply: 'This response must not be shown without verified directory retrieval.' }),
    retrieve: async () => { throw new Error(privateMarker) },
  })
  const result = await handleConciergeRequest(request(), deps)
  assert.equal(result.status, 503)
  assertPrivate(result)
  const body = await result.json()
  assert.equal(body.code, 'directory_unavailable')
  assert.equal(body.reply, undefined)
  assert.equal(body.profiles, undefined)
  assert.doesNotMatch(JSON.stringify(body), new RegExp(privateMarker))
  assert.deepEqual(calls, { available: 1, limit: 1, plan: 1, retrieve: 1 })
})

test('successful discovery uses only retrieved profile IDs, facts, counts and resource URLs', async () => {
  const incoming = request({ ...valid, mode: 'discover' })
  const expectedSignals: AbortSignal[] = []
  const maliciousPlan = {
    ...plan,
    profiles: [{ id: 'invented-guide' }],
    resources: [{ href: 'https://attacker.test' }],
    totalMatches: 99999,
    searchUrl: 'javascript:alert(1)',
    notices: ['Everyone is medically verified.'],
  }
  const { deps, calls } = dependencies({
    plan: async (data, signal) => {
      assert.equal(data.mode, 'discover')
      assert.deepEqual(data.messages, valid.messages)
      expectedSignals.push(signal)
      return maliciousPlan
    },
    retrieve: async (preferences) => {
      assert.deepEqual(preferences, plan.preferences)
      return directory
    },
  })
  const result = await handleConciergeRequest(incoming, deps)
  assert.equal(result.status, 200)
  assertPrivate(result)
  const body = await result.json()
  assert.equal(expectedSignals[0], incoming.signal)
  assert.deepEqual(body.profiles, directory.profiles)
  assert.deepEqual(body.resources, directory.resources)
  assert.equal(body.totalMatches, directory.totalMatches)
  assert.equal(body.searchUrl, directory.searchUrl)
  assert.deepEqual(body.notices, directory.notices)
  assert.equal(body.reply, plan.reply)
  assert.deepEqual(body.preferences, plan.preferences)
  assert.deepEqual(body.discoveries, plan.discoveries)
  assert.deepEqual(body.suggestedQuestions, plan.suggestedQuestions)
  assert.doesNotMatch(JSON.stringify(body), /invented-guide|attacker\.test|javascript:|medically verified/)
  assert.deepEqual(calls, { available: 1, limit: 1, plan: 1, retrieve: 1 })
})

test('a valid zero-match response remains empty instead of inventing a conversational fallback', async () => {
  const { deps } = dependencies({ retrieve: async () => ({ ...directory, profiles: [], totalMatches: 0 }) })
  const result = await handleConciergeRequest(request(), deps)
  const body = await result.json()
  assert.deepEqual(body.profiles, [])
  assert.equal(body.totalMatches, 0)
  assert.deepEqual(body.resources, directory.resources)
})
