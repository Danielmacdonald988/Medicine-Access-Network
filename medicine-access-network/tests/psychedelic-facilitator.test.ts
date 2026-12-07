import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
test('facilitator terminology page is discoverable, canonical and accurately scoped', () => {
  const page = source('app/psychedelic-facilitator/page.tsx')
  assert.match(page, /canonical: '\/psychedelic-facilitator'/)
  assert.match(page, /What is a psychedelic facilitator\?/)
  assert.match(page, /does not sell, source, administer or arrange access/)
  assert.match(page, /not a booking or referral service for substance administration/)
  assert.match(page, /not independent verification of qualifications/)
  assert.match(page, /not a universal credential/)
  for (const href of ['/integration-support', '/resources/questions-to-ask', '/resources/scope-of-practice']) assert.ok(page.includes(`href="${href}"`))
  assert.ok(source('app/sitemap.ts').includes('${SITE_URL}/psychedelic-facilitator'))
  for (const path of ['app/resources/page.tsx', 'app/facilitators/page.tsx', 'components/layout/Footer.tsx']) assert.ok(source(path).includes('/psychedelic-facilitator'))
})

test('FAQ markup mirrors the visible FAQ and stays within scope', async () => {
  const { psychedelicFacilitatorStructuredData, PSYCHEDELIC_FACILITATOR_FAQ, PSYCHEDELIC_FACILITATOR_CONTENT_DATE } = await import('../lib/psychedelic-facilitator')
  const page = source('app/psychedelic-facilitator/page.tsx')
  assert.match(page, /PSYCHEDELIC_FACILITATOR_FAQ\.map/)
  assert.match(page, /serializeStructuredData\(psychedelicFacilitatorStructuredData\(\)\)/)
  const graph = psychedelicFacilitatorStructuredData()['@graph'] as unknown as { '@type': string; mainEntity?: { name: string; acceptedAnswer: { text: string } }[]; dateModified?: string }[]
  const faq = graph.find(node => node['@type'] === 'FAQPage')
  assert.deepEqual(faq?.mainEntity?.map(q => [q.name, q.acceptedAnswer.text]), PSYCHEDELIC_FACILITATOR_FAQ.map(item => [item.q, item.a]))
  assert.equal(graph.find(node => node['@type'] === 'Article')?.dateModified, PSYCHEDELIC_FACILITATOR_CONTENT_DATE)
  assert.ok(source('app/sitemap.ts').includes(`lastModified: '${PSYCHEDELIC_FACILITATOR_CONTENT_DATE}'`))
  const text = JSON.stringify(PSYCHEDELIC_FACILITATOR_FAQ)
  assert.doesNotMatch(text, /\b(cures?|heals?|guarantee[sd]?|safe to take|doses?|dosage|buy|order)\b/i)
  assert.match(text, /not legal advice/)
  assert.doesNotMatch(JSON.stringify(graph), /Medical|aggregateRating|Person/)
})

test('page warns about red flags and links live guides without ranking them', () => {
  const page = source('app/psychedelic-facilitator/page.tsx')
  assert.ok(page.includes('href="/resources/red-flags"'))
  assert.match(page, /Offers to supply or source a substance/)
  assert.match(page, /placement is not a recommendation or quality rating/)
})
