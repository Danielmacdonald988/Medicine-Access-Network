import { APP_NAME, SITE_URL } from './constants'

// Search-facing title and JSON-LD for a public guide profile.
//
// A bare display name gives search engines nothing to match against the way
// people actually search ("integration coach in Boston"). The title adds the
// guide's listed services and primary location, kept short enough that the
// layout's " — The Facilitator Network" suffix still fits in a result.
//
// Structured data stays factual: only what the guide has published on the
// page itself. No ratings (self-hosted reviews are not eligible for review
// snippets and would overstate verification), no credentials, no medical types.

const MAX_TITLE_LENGTH = 70

// "Integration conversations" is the most common service and too long to sit
// beside a city; searchers type "integration support".
const SHORT_SERVICE_NAMES: Record<string, string> = {
  'Integration conversations': 'Integration support',
}

function shortService(service: string): string {
  return SHORT_SERVICE_NAMES[service] ?? service
}

export function primaryLocation(location: string | null | undefined): string {
  if (!location) return ''
  return location.split(/[;|\n]/)[0].replace(/\s+/g, ' ').trim()
}

export function profileTitle(
  displayName: string,
  services: readonly string[],
  location: string | null | undefined,
  remoteAvailable: boolean | null | undefined,
): string {
  const name = displayName.replace(/\s+/g, ' ').trim()
  const place = primaryLocation(location) || (remoteAvailable ? 'online' : '')
  const phrase = (value: string) => (value ? (value === 'online' ? ' online' : ` in ${value}`) : '')
  const where = phrase(place)
  // Locations are stored as "City, Region, Country". When space is short the
  // country goes first: the city and region are what searchers type.
  const parts = place.split(',').map(part => part.trim()).filter(Boolean)
  const shortWhere = parts.length >= 3 ? phrase(parts.slice(0, -1).join(', ')) : where
  const [first, second] = services

  // Place matters more to searchers than a second service, so each fallback
  // keeps the location for as long as possible before dropping it.
  const candidates = [
    second ? `${name} — ${first} & ${second}${where}` : null,
    first ? `${name} — ${first}${where}` : null,
    first && where ? `${name} — ${shortService(first)}${where}` : null,
    first && shortWhere !== where ? `${name} — ${first}${shortWhere}` : null,
    first && shortWhere ? `${name} — ${shortService(first)}${shortWhere}` : null,
    where ? `${name}${where}` : null,
    shortWhere ? `${name}${shortWhere}` : null,
    first ? `${name} — ${first}` : null,
  ].filter((value): value is string => Boolean(value))

  return candidates.find(title => title.length <= MAX_TITLE_LENGTH) ?? name
}

interface ProfileSeoInput {
  id: string
  display_name: string
  bio?: string | null
  location?: string | null
  services: readonly string[]
  imageUrl?: string | null
  publicLinks?: readonly (string | null | undefined)[]
}

function isPublicHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function profileStructuredData(profile: ProfileSeoInput) {
  const url = `${SITE_URL}/facilitators/${profile.id}`
  const bio = typeof profile.bio === 'string' ? profile.bio.replace(/\s+/g, ' ').trim() : ''
  const place = primaryLocation(profile.location)
  const sameAs = [...new Set((profile.publicLinks ?? []).filter(isPublicHttpUrl))]

  const person: Record<string, unknown> = {
    '@type': 'Person',
    '@id': `${url}#person`,
    name: profile.display_name,
    url,
  }
  if (bio) person.description = bio.slice(0, 300)
  if (profile.imageUrl) person.image = profile.imageUrl
  if (place) person.homeLocation = { '@type': 'Place', name: place }
  if (profile.services.length) person.knowsAbout = [...profile.services]
  if (sameAs.length) person.sameAs = sameAs

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfilePage',
        '@id': url,
        url,
        name: profile.display_name,
        mainEntity: { '@id': `${url}#person` },
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
      person,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: APP_NAME, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Guides', item: `${SITE_URL}/facilitators` },
          { '@type': 'ListItem', position: 3, name: profile.display_name, item: url },
        ],
      },
    ],
  }
}
