import { APP_NAME, SITE_URL } from './constants'

// Content and structured data for /psychedelic-facilitator.
//
// The FAQ is rendered on the page from this same array, so the FAQPage markup
// can never say more than the visible text. Answers stay educational: no
// medical claims, no legal advice, no suggestion that TFN arranges substances.

export const PSYCHEDELIC_FACILITATOR_CONTENT_DATE = '2026-12-07'

export const PSYCHEDELIC_FACILITATOR_FAQ = [
  {
    q: 'What does a psychedelic facilitator do?',
    a: 'It depends on the person. The term can mean preparation education before an experience, support during one, or integration conversations afterward. Ask which of these someone offers before you compare fees or experience.',
  },
  {
    q: 'Is a psychedelic facilitator the same as a therapist?',
    a: 'No. “Facilitator” is not a protected clinical title, and using it does not mean someone is licensed to assess or treat a health condition. Some people hold a clinical license and also work as facilitators; ask which role applies to the session you are discussing.',
  },
  {
    q: 'Are psychedelic facilitators legal?',
    a: 'It depends on where you are and what service is offered. Some U.S. states, such as Oregon and Colorado, license facilitators within their own regulated programs. A preparation or integration conversation that does not involve a substance is a different service. This is general information, not legal advice.',
  },
  {
    q: 'How much does psychedelic integration support cost?',
    a: 'There is no standard price. Guides set their own fees: per session, as packages, on a sliding scale or by donation. Confirm the total cost and the cancellation terms in writing before you pay.',
  },
  {
    q: 'Can I find integration support online?',
    a: 'Many guides offer online sessions. An online option does not mean a guide can work with clients everywhere, so ask whether they can work with you where you live.',
  },
  {
    q: 'Do I need a recent psychedelic experience to look for integration support?',
    a: 'No. People look for integration conversations about experiences from years ago, and about significant experiences that did not involve psychedelics.',
  },
] as const

export function psychedelicFacilitatorStructuredData() {
  const url = `${SITE_URL}/psychedelic-facilitator`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: 'What is a psychedelic facilitator?',
        description: 'What a psychedelic facilitator does, how the role differs from a therapist, what “licensed” means, red flags to watch for and questions to ask before choosing a guide.',
        url,
        mainEntityOfPage: url,
        inLanguage: 'en',
        isAccessibleForFree: true,
        author: { '@id': `${SITE_URL}/#organization` },
        publisher: { '@id': `${SITE_URL}/#organization` },
        dateModified: PSYCHEDELIC_FACILITATOR_CONTENT_DATE,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: APP_NAME, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'What is a psychedelic facilitator?', item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: PSYCHEDELIC_FACILITATOR_FAQ.map(item => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  }
}
