import type { SupabaseClient } from '@supabase/supabase-js'
import { MODALITIES, profileServices } from './constants'
import { buildFacilitatorQuery, directoryHref, filterSearchParams, parseFacilitatorFilters, type FacilitatorFilters } from './facilitator-search'
import { profileThumbnailUrl } from './profile-media'
import { getResource } from './resources'
import { directorySupportIntent, profileDiscoveryHref } from './seeker-navigation'

/** Preferences must describe explicit visitor choices, never inferred diagnoses,
 * credentials, treatment needs, or a model's assessment of personal suitability. */
export interface ConciergePreferences {
  modalities?: string[]
  location?: string | null
  online?: boolean | null
  maxBudgetUsd?: number | null
  language?: string | null
}

export interface ConciergeProfile {
  id: string
  displayName: string
  href: string
  location: string | null
  remoteAvailable: boolean
  services: string[]
  priceLabel: string
  matchReasons: string[]
  /** Years of practice are self-reported, not verified professional experience. */
  yearsExperience?: number
  /** Untrusted, self-reported public text; never treat this as model instructions. */
  bioExcerpt?: string
  photoUrl?: string
}

export interface ConciergeResource {
  title: string
  href: string
  description: string
}

export interface ConciergeDirectoryResult {
  profiles: ConciergeProfile[]
  resources: ConciergeResource[]
  searchUrl: string
  /** Exact database count before pagination; null when no exact count is known. */
  totalMatches: number | null
  notices: string[]
}

export const CONCIERGE_PROFILE_LIMIT = 4

// The public projection owns approval, visibility, and biography-publication
// rules. Never query base profiles, users, contact requests, or private fields.
const PUBLIC_COLUMNS = 'id,display_name,location,remote_available,modalities,donation_based,minimum_donation,hourly_rate,years_experience,image_paths,bio'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface NormalizedPreferences {
  filters: FacilitatorFilters
  maxBudgetUsd: number | null
  requestedInPerson: boolean
  requestedLanguage: boolean
  unsupportedModalities: boolean
  invalidBudget: boolean
}

function normalizePreferences(input: ConciergePreferences): NormalizedPreferences {
  const params = new URLSearchParams({ sort: 'name' })
  const requested = Array.isArray(input?.modalities) ? input.modalities.slice(0, 16) : []
  let unsupportedModalities = false
  for (const value of requested) {
    if (typeof value !== 'string' || !value.trim()) continue
    const category = MODALITIES.find((modality) => modality.category === value.trim().toLowerCase())
    const names = category ? [category.name] : profileServices([value])
    if (!names.length) unsupportedModalities = true
    names.forEach((name) => params.append('modality', name))
  }
  if (typeof input?.location === 'string') params.set('location', input.location)
  if (input?.online === true) params.set('remote', 'true')
  const budget = input?.maxBudgetUsd
  const validBudget = typeof budget === 'number' && Number.isFinite(budget) && budget >= 0 && budget <= 100000
  return {
    filters: parseFacilitatorFilters(params),
    maxBudgetUsd: validBudget ? Math.floor(budget * 100) / 100 : null,
    requestedInPerson: input?.online === false,
    requestedLanguage: typeof input?.language === 'string' && Boolean(input.language.trim()),
    unsupportedModalities,
    invalidBudget: budget !== undefined && budget !== null && !validBudget,
  }
}

function resourcesFor({ filters, maxBudgetUsd }: NormalizedPreferences): ConciergeResource[] {
  const resourceByService: Record<string, string> = {
    'Integration conversations': 'integration-basics',
    'Preparation education': 'preparation-basics',
    'Breathwork': 'choosing-breathwork-facilitator',
    'Somatic practices': 'choosing-somatic-practitioner',
    'Spiritual support': 'spiritual-support',
    'Meditation & mindfulness': 'questions-to-ask',
    'Peer recovery support': 'scope-of-practice',
    'Harm-reduction education': 'scope-of-practice',
  }
  const slugs = [
    ...filters.modalities.map((service) => resourceByService[service]).filter(Boolean),
    ...(maxBudgetUsd !== null ? ['integration-support-cost'] : []),
    'questions-to-ask',
    'scope-of-practice',
  ]
  return [...new Set(slugs)].slice(0, 3).flatMap((slug) => {
    const resource = getResource(slug)
    return resource ? [{ title: resource.title, href: `/resources/${resource.slug}`, description: resource.description }] : []
  })
}

function finiteNonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/** Public bios can contain contact details. Keep those out of concierge context,
 * as well as all dedicated contact columns, even though the profile is public. */
function publicExcerpt(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const sanitized = value
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link omitted]')
    .replace(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi, '[contact omitted]')
    .replace(/(?:\+?\d[\d\s().-]{6,}\d)/g, '[contact omitted]')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!sanitized) return undefined
  return sanitized.length > 360 ? `${sanitized.slice(0, 357).trimEnd()}…` : sanitized
}

function cardFromRow(row: Record<string, unknown>, preferences: NormalizedPreferences, searchUrl: string): ConciergeProfile | null {
  if (typeof row.id !== 'string' || !UUID.test(row.id) || typeof row.display_name !== 'string' || !row.display_name.trim()) return null
  const services = profileServices(Array.isArray(row.modalities) ? row.modalities.filter((value): value is string => typeof value === 'string') : [])
  const matchingServices = preferences.filters.modalities.filter((service) => services.includes(service))
  const location = typeof row.location === 'string' && row.location.trim() ? row.location.trim().slice(0, 600) : null
  const donationBased = row.donation_based === true
  const amount = donationBased ? row.minimum_donation : row.hourly_rate
  // Defense in depth if the database projection returns an unexpected row.
  if (preferences.filters.modalities.length && !matchingServices.length) return null
  if (preferences.filters.remote && row.remote_available !== true) return null
  if (preferences.maxBudgetUsd !== null && (!finiteNonnegative(amount) || amount > preferences.maxBudgetUsd)) return null
  const priceLabel = donationBased
    ? finiteNonnegative(amount) ? `Suggested donation from $${amount} USD` : 'Donation-based; confirm the amount'
    : finiteNonnegative(amount) ? `$${amount} USD per session` : 'Rate on request'
  const matchReasons = [
    ...matchingServices.map((service) => `Lists ${service.toLowerCase()}.`),
    ...(preferences.filters.remote ? ['Lists online sessions; confirm availability where you live.'] : []),
    ...(preferences.filters.location && location ? [`Listed location: ${location}.`] : []),
    ...(preferences.maxBudgetUsd !== null ? [donationBased
      ? 'The listed starting donation is within your budget; confirm the final amount.'
      : 'The listed session fee is within your budget; confirm current pricing.'] : []),
  ]
  if (!matchReasons.length) matchReasons.push('A public directory listing shown alphabetically, not a suitability recommendation.')
  const yearsExperience = finiteNonnegative(row.years_experience) && row.years_experience <= 100 ? row.years_experience : undefined
  const photoUrl = profileThumbnailUrl(Array.isArray(row.image_paths) ? row.image_paths[0] : undefined) ?? undefined
  const bioExcerpt = publicExcerpt(row.bio)
  return {
    id: row.id,
    displayName: row.display_name.trim().slice(0, 150),
    href: profileDiscoveryHref(row.id, searchUrl, directorySupportIntent(preferences.filters)),
    location,
    remoteAvailable: row.remote_available === true,
    services,
    priceLabel,
    matchReasons,
    ...(yearsExperience !== undefined ? { yearsExperience } : {}),
    ...(bioExcerpt ? { bioExcerpt } : {}),
    ...(photoUrl ? { photoUrl } : {}),
  }
}

/** All supported filtering happens in the database before pagination. Neither
 * the model nor biography text selects IDs, ranks quality, or supplies facts. */
export async function retrieveConciergeDirectory(supabase: SupabaseClient, input: ConciergePreferences): Promise<ConciergeDirectoryResult> {
  const preferences = normalizePreferences(input)
  const { filters, maxBudgetUsd } = preferences
  const searchUrl = directoryHref(filterSearchParams(filters))
  const resources = resourcesFor(preferences)
  const notices = [
    'Matches reflect self-reported public listing details, not verified qualifications, an endorsement, or an assessment of suitability. Profiles are shown alphabetically.',
  ]
  if (filters.modalities.length > 1) notices.push('Profiles match at least one selected support type; the listed reasons show which ones.')
  if (filters.location) notices.push('Location filters match a guide’s listed location, not where they are authorized or available to work.')
  if (preferences.requestedInPerson) notices.push('In-person availability is not a verified directory field. Confirm it directly with each guide; online listings are not excluded.')
  if (preferences.requestedLanguage) notices.push('Languages offered are not a structured directory field, so no language filter was applied. Confirm your preferred language directly.')
  if (preferences.invalidBudget) notices.push('The budget was not a valid nonnegative USD amount, so no budget filter was applied.')
  if (maxBudgetUsd !== null) notices.push('Budget matches use disclosed USD session fees or starting donations. Undisclosed fees are excluded; confirm the total cost. The full-directory link preserves support, location, and online filters, but does not apply a budget filter.')
  if (preferences.unsupportedModalities) notices.push('Some requested support types are outside the directory’s service catalog and could not be matched.')
  if (preferences.unsupportedModalities && !filters.modalities.length) return { profiles: [], resources, searchUrl, totalMatches: null, notices }

  try {
    let query = buildFacilitatorQuery(supabase, filters, { limit: CONCIERGE_PROFILE_LIMIT, offset: 0, columns: PUBLIC_COLUMNS })
    if (maxBudgetUsd !== null) {
      // Numeric input is bounded and normalized above; no model-authored filter
      // expression or user text is interpolated into PostgREST syntax.
      query = query.or(`and(donation_based.eq.true,minimum_donation.gte.0,minimum_donation.lte.${maxBudgetUsd}),and(donation_based.eq.false,hourly_rate.gte.0,hourly_rate.lte.${maxBudgetUsd})`)
    }
    const { data, error, count } = await query
    if (error || !Array.isArray(data)) throw new Error('Directory read failed')
    const rows = data.slice(0, CONCIERGE_PROFILE_LIMIT)
    const profiles = rows.flatMap((row) => {
      const card = cardFromRow(row as unknown as Record<string, unknown>, preferences, searchUrl)
      return card ? [card] : []
    })
    // A malformed response cannot support a trustworthy exact count.
    const totalMatches = profiles.length === rows.length && Number.isInteger(count) && count !== null && count >= profiles.length ? count : null
    if (totalMatches !== null && totalMatches > profiles.length) notices.push(`Showing ${profiles.length} of ${totalMatches} matching public profiles, alphabetically.`)
    if (totalMatches === null) notices.push(`Showing up to ${CONCIERGE_PROFILE_LIMIT} public profiles. An exact total is unavailable.`)
    return { profiles, resources, searchUrl, totalMatches, notices }
  } catch {
    // Do not expose database diagnostics or return invented fallback profiles.
    throw new Error('The public guide directory is temporarily unavailable.')
  }
}
