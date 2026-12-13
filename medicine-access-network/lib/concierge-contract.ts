/** Public, serializable data exchanged with the AI discovery interfaces. */
export type ConciergeMessage = { role: 'user' | 'assistant'; content: string }
export type ConciergePreferences = {
  modalities?: string[]
  location?: string | null
  online?: boolean | null
  maxBudgetUsd?: number | null
  language?: string | null
}
export type ConciergeProfile = {
  id: string
  displayName: string
  href: string
  location: string | null
  remoteAvailable: boolean
  services: string[]
  priceLabel: string
  matchReasons: string[]
  yearsExperience?: number | null
  bioExcerpt?: string
  photoUrl?: string | null
}
export type DiscoveryCard = {
  kind: 'question' | 'reflection' | 'conversation'
  title: string
  body: string
  prompt: string
}
export type ConciergeResponse = {
  reply: string
  preferences: ConciergePreferences
  profiles: ConciergeProfile[]
  resources: { title: string; href: string; description: string }[]
  searchUrl: string
  notices: string[]
  totalMatches: number | null
  suggestedQuestions: string[]
  discoveries: DiscoveryCard[]
  draft: string | null
}
