import { discoveryFeedMessages } from '../lib/i18n/messages/discovery-feed'
import { aiJourneyMessages } from '../lib/i18n/messages/ai-journey'
import { conciergePageMessages } from '../lib/i18n/messages/concierge-page'
import { conciergeUiStartMessages } from '../lib/i18n/messages/concierge-ui-start'
import { conciergeUiRestMessages } from '../lib/i18n/messages/concierge-ui-rest'
import { homeExperienceMessages } from '../lib/i18n/messages/home-experience'
import { homeEditorialMessages } from '../lib/i18n/messages/home-editorial'
import { supportFinderMessages } from '../lib/i18n/messages/support-finder'
import assert from 'node:assert/strict'
import test from 'node:test'
import { commonMessages } from '../lib/i18n/messages/common'
import { discoveryMessages } from '../lib/i18n/messages/discovery'
import { directoryMessages } from '../lib/i18n/messages/directory'
import { accountsMessages } from '../lib/i18n/messages/accounts'
import { dashboardMessages } from '../lib/i18n/messages/dashboards'
import { resourceMessages } from '../lib/i18n/messages/resources'
import { platformMessages } from '../lib/i18n/messages/platform'
import { MODALITIES, MODALITY_CATEGORIES } from '../lib/constants'
import { textSearchExpression, parseFacilitatorFilters, filterSearchParams } from '../lib/facilitator-search'
import { createTranslator, dictionaryFor, LOCALES, type MessageCatalog } from '../lib/i18n/config'

const catalogs: MessageCatalog[] = [commonMessages, resourceMessages, platformMessages, discoveryMessages, directoryMessages, accountsMessages, dashboardMessages, homeExperienceMessages, homeEditorialMessages, supportFinderMessages, aiJourneyMessages, conciergePageMessages, conciergeUiStartMessages, conciergeUiRestMessages, discoveryFeedMessages]
const placeholders = (text: string) => [...new Set(text.match(/\{[A-Za-z][A-Za-z0-9_]*\}/g) ?? [])].sort()

test('every supported translation preserves required dynamic values', () => {
  for (const catalog of catalogs) for (const [key, translations] of Object.entries(catalog)) {
    assert.equal(translations.length, LOCALES.length - 1, key)
    for (const [index, translation] of translations.entries()) {
      assert.ok(translation.trim(), `${LOCALES[index + 1]}: ${key}`)
      assert.deepEqual(placeholders(translation), placeholders(key), `${LOCALES[index + 1]}: ${key}`)
    }
  }
})

test('every localized modality and category finds its canonical database records', () => {
  for (const locale of LOCALES.slice(1)) {
    const dictionary = dictionaryFor(locale, catalogs)
    const t = createTranslator(dictionary)
    for (const modality of MODALITIES) {
      const translated = t(modality.name)
      assert.ok(Object.hasOwn(dictionary, modality.name), `${locale}: ${modality.name}`)
      assert.ok(textSearchExpression(translated).includes(modality.name), `${locale}: ${translated}`)
    }
    for (const [category, label] of Object.entries(MODALITY_CATEGORIES)) {
      const expression = textSearchExpression(t(label))
      for (const modality of MODALITIES.filter((item) => item.category === category)) {
        assert.ok(expression.includes(modality.name), `${locale}: ${label} -> ${modality.name}`)
      }
    }
  }
})

test('translated free text expands supported practices without replacing entered words or canonical filters', () => {
  const query = 'INTEGRACIÓN'
  const filters = parseFacilitatorFilters(new URLSearchParams({ q: query, modality: 'Breathwork', location: 'México', remote: 'true' }))
  const expression = textSearchExpression(filters.q)
  assert.ok(expression.includes('Integration Coaching'))
  assert.ok(expression.includes('display_name.imatch."INTEGRACIÓN"'))
  // Bios are public listing text (withheld bios are NULL in the public view), so a literal bio match is expected.
  assert.ok(expression.includes('bio.imatch."INTEGRACIÓN"'))
  assert.deepEqual([...filterSearchParams(filters)], [['q', query], ['location', 'México'], ['modality', 'Breathwork'], ['remote', 'true']])
  assert.equal(textSearchExpression('Example Name 123').includes('modalities.ov.'), false)
  assert.equal(textSearchExpression('private.person@example.com').includes('modalities.ov.'), false)
})

test('Irish searches work with fada accents, without accents, and in uppercase', () => {
  const t = createTranslator(dictionaryFor('ga', catalogs))
  assert.equal(t('Language'), 'Teanga')
  assert.equal(t('Contact {name}', { name: 'Aoife' }), 'Déan teagmháil le Aoife')
  assert.equal(t('${amount} USD per session', { amount: 80 }), '$80 USD in aghaidh an tseisiúin')
  for (const query of ['Cóitseáil comhtháthaithe', 'Coitseail comhthathaithe', 'CÓITSEÁIL COMHTHÁTHAITHE']) {
    assert.ok(textSearchExpression(query).includes('Integration Coaching'), query)
  }
})


test('AI discovery consent and user controls have translations in every supported language', () => {
  const messages = [
    'AI concierge',
    'I agree to send my message and recent conversation to Vercel AI Gateway and OpenAI for AI discovery support.',
    'Clearing this page does not delete data already processed by the AI service.',
    'No account needed. No messages sent to guides.',
    'Clear conversation',
    'Copy draft',
    'Skip to AI guide',
    'Choose up to four.',
  ]
  for (const locale of LOCALES.slice(1)) {
    const dictionary = dictionaryFor(locale, catalogs)
    for (const message of messages) {
      assert.ok(Object.hasOwn(dictionary, message), `${locale}: ${message}`)
      assert.ok(dictionary[message].trim(), `${locale}: ${message}`)
    }
  }
})
