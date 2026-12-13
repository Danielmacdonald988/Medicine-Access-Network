import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { retrieveConciergeDirectory } from '../lib/concierge-directory'
import { getResource } from '../lib/resources'
import { locationSearchPattern } from '../lib/locations'

const profileId = '11111111-1111-4111-8111-111111111111'
const userId = '22222222-2222-4222-8222-222222222222'
const imageId = '33333333-3333-4333-8333-333333333333'
const fixture = {
  id: profileId,
  display_name: 'A Guide',
  location: 'Boston, Massachusetts, United States',
  remote_available: true,
  modalities: ['Integration conversations', 'Preparation education'],
  donation_based: false,
  minimum_donation: null,
  hourly_rate: 75,
  years_experience: 4,
  image_paths: [`${userId}/${imageId}.webp`],
  bio: 'I offer integration conversations and preparation education.',
}

function client(fetch: typeof globalThis.fetch) {
  return createClient('https://directory.test', 'test-key', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch } })
}

function response(rows: unknown[], count: number | null = rows.length) {
  return new Response(JSON.stringify(rows), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...(count === null ? {} : { 'Content-Range': `0-${Math.max(rows.length - 1, 0)}/${count}` }) },
  })
}

test('concierge queries only the approved public projection and explicit non-contact columns', async () => {
  const supabase = client(async (input, options) => {
    const url = new URL(String(input))
    assert.equal(url.pathname, '/rest/v1/facilitator_public_profiles')
    assert.equal(url.searchParams.get('order'), 'display_name.asc,id.asc')
    assert.equal(url.searchParams.get('limit'), '4')
    assert.equal(url.searchParams.get('offset'), '0')
    assert.doesNotMatch(url.searchParams.get('select') ?? '', /user_id|avatar_url|whatsapp|signal|telegram|instagram|facebook|linkedin|website|email|phone|certifications|lineage|safety|verification|visibility/)
    assert.ok(new Headers(options?.headers).get('Prefer')?.includes('count=exact'))
    return response([fixture], 12)
  })
  const result = await retrieveConciergeDirectory(supabase, {})
  assert.equal(result.totalMatches, 12)
  assert.match(result.notices.join(' '), /Showing 1 of 12/)
  assert.equal(result.profiles[0].displayName, 'A Guide')
  assert.match(result.profiles[0].matchReasons[0], /not a suitability recommendation/)
})

test('structured category keys, current IDs and legacy labels normalize to the existing catalog', async () => {
  const supabase = client(async (input) => {
    const params = new URL(String(input)).searchParams
    assert.equal(params.get('modalities'), 'ov.{Integration conversations,Preparation education,Somatic practices,Integration Coaching,Preparation Coaching,Somatic Coaching,Somatic Experiencing,Psychedelic Integration,Ceremony Preparation}')
    assert.equal(params.get('remote_available'), 'eq.true')
    assert.equal(params.get('location'), `imatch.${locationSearchPattern('Boston, USA')}`)
    return response([fixture])
  })
  const result = await retrieveConciergeDirectory(supabase, { modalities: ['integration', 'preparation-education', 'Somatic Coaching'], online: true, location: ' Boston, USA ' })
  const search = new URL(result.searchUrl, 'https://directory.test')
  assert.deepEqual(search.searchParams.getAll('modality'), ['Integration conversations', 'Preparation education', 'Somatic practices'])
  assert.equal(search.searchParams.get('remote'), 'true')
  assert.equal(search.searchParams.get('location'), 'Boston, USA')
  assert.deepEqual(result.profiles[0].matchReasons.slice(0, 2), ['Lists integration conversations.', 'Lists preparation education.'])
  assert.match(result.notices.join(' '), /at least one selected support type/)
})

test('budget filtering happens before the four-profile limit and exact total count', async () => {
  const allRows = Array.from({ length: 80 }, (_, index) => ({ ...fixture, id: `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`, display_name: `Guide ${String(index).padStart(2, '0')}`, hourly_rate: index < 70 ? 200 : 50 }))
  const supabase = client(async (input) => {
    const params = new URL(String(input)).searchParams
    assert.equal(params.get('or'), '(and(donation_based.eq.true,minimum_donation.gte.0,minimum_donation.lte.60),and(donation_based.eq.false,hourly_rate.gte.0,hourly_rate.lte.60))')
    const matching = allRows.filter((row) => row.hourly_rate <= 60)
    return response(matching.slice(0, Number(params.get('limit'))), matching.length)
  })
  const result = await retrieveConciergeDirectory(supabase, { modalities: ['integration'], maxBudgetUsd: 60 })
  assert.equal(result.profiles.length, 4)
  assert.equal(result.profiles[0].displayName, 'Guide 70')
  assert.equal(result.totalMatches, 10)
  assert.match(result.profiles[0].priceLabel, /^\$50 USD per session$/)
  assert.match(result.notices.join(' '), /does not apply a budget filter/)
})

test('donation matches identify starting amounts rather than promising a full session price', async () => {
  const supabase = client(async () => response([{ ...fixture, donation_based: true, minimum_donation: 40, hourly_rate: 250 }]))
  const result = await retrieveConciergeDirectory(supabase, { maxBudgetUsd: 50 })
  assert.equal(result.profiles[0].priceLabel, 'Suggested donation from $40 USD')
  assert.match(result.profiles[0].matchReasons[0], /starting donation.*confirm the final amount/)
})

test('language and in-person requests are disclosed as unverified instead of inferred from locations or bios', async () => {
  const supabase = client(async (input) => {
    const params = new URL(String(input)).searchParams
    assert.equal(params.has('remote_available'), false)
    assert.equal(params.has('language'), false)
    assert.equal(params.has('or'), false)
    return response([fixture])
  })
  const result = await retrieveConciergeDirectory(supabase, { online: false, language: 'Spanish' })
  assert.equal(result.profiles.length, 1)
  assert.match(result.notices.join(' '), /In-person availability is not a verified directory field/)
  assert.match(result.notices.join(' '), /no language filter was applied/)
})

test('cards contain only allowlisted facts, safe internal photo URLs and a redacted public biography', async () => {
  const supabase = client(async () => response([{ ...fixture, user_id: userId, email: 'secret@example.com', safety_practices: 'private narrative', bio: 'Contact writer@example.com or +1 (617) 555-1234. Read https://example.com/private. I offer reflection.' }]))
  const result = await retrieveConciergeDirectory(supabase, { modalities: ['integration'] })
  const card = result.profiles[0]
  assert.equal(card.yearsExperience, 4)
  assert.equal(card.photoUrl, `/api/profile-images/${userId}/${imageId}.webp?variant=thumbnail`)
  assert.doesNotMatch(JSON.stringify(card), /secret@example|writer@example|617|example\.com|private narrative|safety_practices|user_id/)
  assert.match(card.bioExcerpt ?? '', /I offer reflection/)
  assert.match(card.href, /service=Integration\+conversations/)
  const untrustedImage = await retrieveConciergeDirectory(client(async () => response([{ ...fixture, image_paths: ['https://tracker.test/avatar'], bio: null }])), {})
  assert.equal(untrustedImage.profiles[0].photoUrl, undefined)
  assert.equal(untrustedImage.profiles[0].bioExcerpt, undefined)
})

test('unknown support categories never widen into an unfiltered list or infer clinical matches', async () => {
  let called = false
  const result = await retrieveConciergeDirectory(client(async () => { called = true; return response([fixture]) }), { modalities: ['depression', 'constructor', '__proto__'] })
  assert.equal(called, false)
  assert.deepEqual(result.profiles, [])
  assert.equal(result.totalMatches, null)
  assert.match(result.notices.join(' '), /outside the directory’s service catalog/)
})

test('missing counts stay unknown and malformed response rows never create fabricated facts', async () => {
  const unknownCount = await retrieveConciergeDirectory(client(async () => response([fixture], null)), {})
  assert.equal(unknownCount.totalMatches, null)
  assert.match(unknownCount.notices.join(' '), /exact total is unavailable/)
  const badRows = await retrieveConciergeDirectory(client(async () => response([{ ...fixture, id: '../../admin' }, { ...fixture, hourly_rate: null }])), { maxBudgetUsd: 100 })
  assert.deepEqual(badRows.profiles, [])
  assert.equal(badRows.totalMatches, null)
})

test('invalid budgets are ignored explicitly and can never become raw query expressions', async () => {
  for (const budget of [-1, Infinity, NaN, '0),id.not.is.null' as unknown as number]) {
    const result = await retrieveConciergeDirectory(client(async (input) => {
      assert.equal(new URL(String(input)).searchParams.has('or'), false)
      return response([])
    }), { maxBudgetUsd: budget })
    assert.match(result.notices.join(' '), /no budget filter was applied/)
  }
})

test('resource cards are selected from current curated articles and empty results stay empty', async () => {
  const result = await retrieveConciergeDirectory(client(async () => response([])), { modalities: ['somatic'], maxBudgetUsd: 100 })
  assert.deepEqual(result.profiles, [])
  assert.equal(result.totalMatches, 0)
  assert.deepEqual(result.resources.map((resource) => resource.href), ['/resources/choosing-somatic-practitioner', '/resources/integration-support-cost', '/resources/questions-to-ask'])
  for (const resource of result.resources) {
    const original = getResource(resource.href.split('/').at(-1)!)
    assert.equal(resource.title, original?.title)
    assert.equal(resource.description, original?.description)
  }
})

test('database failures propagate a generic unavailable error without fabricated fallback profiles', async () => {
  const supabase = client(async () => new Response(JSON.stringify({ message: 'private database diagnostic', code: '42P01' }), { status: 400 }))
  await assert.rejects(retrieveConciergeDirectory(supabase, {}), { message: 'The public guide directory is temporarily unavailable.' })
})
