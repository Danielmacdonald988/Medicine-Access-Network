import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { primaryLocation, profileStructuredData, profileTitle } from '../lib/profile-seo'

test('profile titles add services and place so they match how people search', () => {
  assert.equal(profileTitle('Ana Ruiz', ['Integration conversations'], 'Boston, MA', false), 'Ana Ruiz — Integration conversations in Boston, MA')
  assert.equal(profileTitle('Ana Ruiz', ['Breathwork', 'Meditation'], null, true), 'Ana Ruiz — Breathwork & Meditation online')
  assert.equal(profileTitle('Ana Ruiz', [], 'Pisac, Peru', false), 'Ana Ruiz in Pisac, Peru')
  assert.equal(profileTitle('Ana Ruiz', [], null, false), 'Ana Ruiz')
})

test('long titles drop detail instead of overflowing the result line', () => {
  const title = profileTitle('Anastacia Elizabeth', ['Integration conversations', 'Somatic practices'], 'Campbell River, British Columbia', false)
  assert.ok(title.length <= 70, title)
  assert.match(title, /^Anastacia Elizabeth/)
})

test('only the first of several listed locations is used', () => {
  assert.equal(primaryLocation('Boston, MA; Playa del Carmen, Mexico'), 'Boston, MA')
  assert.equal(primaryLocation('  '), '')
})

test('profile JSON-LD stays factual: no ratings, credentials or medical types', () => {
  const data = profileStructuredData({
    id: 'abc',
    display_name: 'Ana Ruiz',
    bio: 'Integration   support.',
    location: 'Boston, MA; Online',
    services: ['Integration conversations'],
    imageUrl: 'https://example.com/a.jpg',
    publicLinks: ['https://ana.example', 'javascript:alert(1)', null, 'https://ana.example'],
  })
  const [page, person, breadcrumbs] = data['@graph'] as unknown as { "@type": string; "@id": string; mainEntity: unknown; description: string; homeLocation: unknown; sameAs: string[]; itemListElement: unknown[] }[]
  assert.equal(page['@type'], 'ProfilePage')
  assert.deepEqual(page.mainEntity, { '@id': person['@id'] })
  assert.equal(person['@type'], 'Person')
  assert.equal(person.description, 'Integration support.')
  assert.deepEqual(person.homeLocation, { '@type': 'Place', name: 'Boston, MA' })
  assert.deepEqual(person.sameAs, ['https://ana.example'])
  assert.equal(breadcrumbs.itemListElement.length, 3)
  assert.doesNotMatch(JSON.stringify(data), /aggregateRating|review|Medical|hasCredential|telephone/i)
})

test('profile page renders the JSON-LD and uses the search title', () => {
  const page = readFileSync(new URL('../app/facilitators/[id]/page.tsx', import.meta.url), 'utf8')
  assert.match(page, /serializeStructuredData\(structuredData\)/)
  assert.match(page, /profileTitle\(/)
})

test('location survives when the full service name would overflow', () => {
  assert.equal(profileTitle('Danae Jensen', ['Integration conversations', 'Breathwork'], 'Campbell River, BC', false), 'Danae Jensen — Integration conversations in Campbell River, BC')
  assert.equal(profileTitle('Madeline Pasqualini', ['Integration conversations'], 'Delray Beach, FL', false), 'Madeline Pasqualini — Integration conversations in Delray Beach, FL')
  assert.equal(profileTitle('Anastacia Elizabeth', ['Integration conversations'], 'Sacred Valley, Cusco Region, Peru', false), 'Anastacia Elizabeth in Sacred Valley, Cusco Region, Peru')
})

test('the country is dropped before the service when space is short', () => {
  assert.equal(profileTitle('Danae Jensen', ['Integration conversations'], 'Campbell River, British Columbia, Canada', false), 'Danae Jensen — Integration support in Campbell River, British Columbia')
  assert.equal(profileTitle('Ashley Elizabeth', ['Integration conversations'], 'Cary, North Carolina, United States', false), 'Ashley Elizabeth — Integration conversations in Cary, North Carolina')
  assert.equal(profileTitle('Dan', ['Integration conversations'], 'Pisac, Cusco, Peru', false), 'Dan — Integration conversations in Pisac, Cusco, Peru')
})
