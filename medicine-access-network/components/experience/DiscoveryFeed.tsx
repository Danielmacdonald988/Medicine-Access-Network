'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUpRight, BookOpen, Check, Compass, LoaderCircle, MapPin, MessageCircle, Plus, RotateCcw, Sparkles, Video } from 'lucide-react'
import { useTranslation } from '@/components/i18n/TranslationProvider'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { SaveGuideButton } from '@/components/saved/SaveGuideButton'
import type { ConciergeMessage, ConciergeResponse, DiscoveryCard } from '@/lib/concierge-contract'
import styles from './discovery-feed.module.css'

type Profile = ConciergeResponse['profiles'][number]
type Resource = ConciergeResponse['resources'][number]
type FeedItem =
  | { type: 'profile'; key: string; profile: Profile }
  | { type: 'resource'; key: string; resource: Resource }
  | { type: 'idea'; key: string; idea: DiscoveryCard }

const starterResources: Resource[] = [
  { title: 'The questions worth asking.', href: '/resources/questions-to-ask', description: 'Training, boundaries, screening, and what support actually looks like.' },
  { title: 'Make space for integration.', href: '/resources/integration-basics', description: 'Explore reflection, everyday practices, and different forms of support.' },
  { title: 'Know the red flags.', href: '/resources/red-flags', description: 'Recognize pressure, unrealistic promises, and unclear boundaries.' },
]

const topics = [
  { label: 'Integration', prompt: 'I want to explore integration support and thoughtful questions to ask a guide.' },
  { label: 'Preparation', prompt: 'I want to prepare for a first conversation with a guide. Help me explore support options.' },
  { label: 'Somatic practices', prompt: 'I am curious about body awareness and somatic practices. Help me explore guides and questions.' },
  { label: 'Meditation', prompt: 'I want to explore meditation and mindfulness guides and ideas for choosing support.' },
  { label: 'Just exploring', prompt: 'I am new here and still exploring. Show me different kinds of support and questions to consider.' },
] as const

const MAX_ITEMS = 100
const initialItems = (): FeedItem[] => starterResources.map(resource => ({ type: 'resource', key: `resource:${resource.href}`, resource }))

function boundedMessages(messages: ConciergeMessage[]): ConciergeMessage[] {
  const recent = messages.slice(-8).map(message => ({ ...message, content: message.content.slice(0, 1000) }))
  while (recent.length > 1 && recent.reduce((length, message) => length + message.content.length, 0) > 5000) recent.shift()
  while (recent.length > 1 && recent[0].role === 'assistant') recent.shift()
  return recent
}

function internalHref(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return fallback
  return value
}

function isScopeResponse(result: ConciergeResponse): boolean {
  return result.profiles.length === 0 && result.discoveries.length === 0 && result.suggestedQuestions.length === 0
}

function responseItems(result: ConciergeResponse): FeedItem[] {
  const profiles: FeedItem[] = result.profiles.map(profile => ({ type: 'profile', key: `profile:${profile.id}`, profile }))
  const ideas: FeedItem[] = (result.discoveries ?? []).map(idea => ({ type: 'idea', key: `idea:${idea.title.toLocaleLowerCase().trim()}`, idea }))
  const resources: FeedItem[] = result.resources.map(resource => ({ type: 'resource', key: `resource:${resource.href}`, resource }))
  // Interleave sources without presenting generated cards as people or articles.
  const combined: FeedItem[] = []
  for (let i = 0; i < Math.max(profiles.length, ideas.length, resources.length); i++) {
    if (ideas[i]) combined.push(ideas[i])
    if (profiles[i]) combined.push(profiles[i])
    if (resources[i]) combined.push(resources[i])
  }
  return combined
}

/** Generated ideas remain distinct from the directory and the published library.
 * Nothing is requested until the visitor explicitly consents and submits. */
export function DiscoveryFeed() {
  const { t } = useTranslation()
  const id = useId()
  const [interest, setInterest] = useState('')
  const [consent, setConsent] = useState(false)
  const [autoContinue, setAutoContinue] = useState(false)
  const [items, setItems] = useState<FeedItem[]>(initialItems)
  const [messages, setMessages] = useState<ConciergeMessage[]>([])
  const [result, setResult] = useState<ConciergeResponse | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [paused, setPaused] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const sentinel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const activeRequest = useRef<AbortController | null>(null)
  const busy = useRef(false)
  const scopedInformation = result ? isScopeResponse(result) : false

  useEffect(() => () => activeRequest.current?.abort(), [])

  const discover = useCallback(async (continuation = false) => {
    if (busy.current || !consent || (continuation && (paused || items.length >= MAX_ITEMS))) return
    const recentTitles = items.filter(item => item.type === 'idea').slice(-6).map(item => item.idea.title).join('; ').slice(0, 350)
    const content = continuation
      ? `Continue my discovery feed with new, distinct questions and ideas for the interests already discussed. Avoid repeating these titles: ${recentTitles}`
      : interest.trim()
    if (!content) { input.current?.focus(); return }
    const nextMessages = boundedMessages([...messages, { role: 'user', content }])
    const controller = new AbortController()
    activeRequest.current?.abort()
    activeRequest.current = controller
    let timedOut = false
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort() }, 45000)
    busy.current = true
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages, consent: true, mode: 'discover' }),
        signal: controller.signal,
        cache: 'no-store',
      })
      const data = await response.json() as ConciergeResponse & { error?: string }
      if (controller.signal.aborted) return
      if (!response.ok) {
        setPaused(true)
        setAutoContinue(false)
        setError(data.error || t('The AI feed is unavailable right now. You can still explore the directory and library.'))
        return
      }
      const incoming = responseItems(data)
      // A scope or urgent-support response replaces the exploration feed. Keep
      // earlier matches out of view rather than implying they address this need.
      const scoped = isScopeResponse(data)
      const existing = new Set(scoped ? [] : items.map(item => item.key))
      const unique = incoming.filter(item => {
        if (existing.has(item.key)) return false
        existing.add(item.key)
        return true
      }).slice(0, MAX_ITEMS - (scoped ? 0 : items.length))
      setItems(current => scoped ? unique.filter(item => item.type === 'resource') : [...current, ...unique])
      setMessages(boundedMessages([...nextMessages, { role: 'assistant', content: data.reply }]))
      setResult(data)
      setPaused(scoped || unique.length === 0)
      if (scoped || !unique.length) setAutoContinue(false)
      setAnnouncement(scoped ? t('Discovery is paused. Please review the support information below.') : unique.length ? t('{count} new discoveries added.', { count: unique.length }) : t('You are up to date. Try a different interest to explore another direction.'))
    } catch (cause) {
      if (activeRequest.current !== controller || (cause instanceof Error && cause.name === 'AbortError' && !timedOut)) return
      setError(t(timedOut ? 'That took longer than expected. Your message is still here; try again or browse the directory.' : 'The AI feed is unavailable right now. You can still explore the directory and library.'))
      setPaused(true)
      setAutoContinue(false)
    } finally {
      window.clearTimeout(timeout)
      if (activeRequest.current === controller) {
        busy.current = false
        setPending(false)
        activeRequest.current = null
      }
    }
  }, [consent, interest, items, messages, paused, t])

  useEffect(() => {
    const target = sentinel.current
    if (!target || !autoContinue || !result || pending || paused || items.length >= MAX_ITEMS) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void discover(true)
    }, { rootMargin: '160px' })
    observer.observe(target)
    return () => observer.disconnect()
  }, [autoContinue, result, pending, paused, items.length, discover])

  function reset() {
    activeRequest.current?.abort()
    activeRequest.current = null
    busy.current = false
    setPending(false)
    setItems(initialItems())
    setMessages([])
    setResult(null)
    setInterest('')
    setConsent(false)
    setAutoContinue(false)
    setPaused(false)
    setError('')
    setAnnouncement(t('Your discovery session has been cleared.'))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPaused(false)
    void discover()
  }

  function choosePrompt(prompt: string) {
    setInterest(t(prompt))
    setAutoContinue(false)
    input.current?.focus()
  }

  return (
    <section id="ai-discovery" className={styles.feedSection} aria-labelledby={`${id}-title`}>
      <div className={`network-shell ${styles.inner}`}>
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}><Sparkles size={16} aria-hidden="true" />{t('A living discovery feed')}</p>
            <h2 id={`${id}-title`}>{t('Follow your curiosity.')}<br /><em>{t('See where it leads.')}</em></h2>
          </div>
          <p className={styles.intro}>{t('Tell us what draws you here. AI opens new directions, alongside real people and resources you can explore at your own pace.')}</p>
        </div>

        <div className={styles.controls}>
          <form onSubmit={submit} className={styles.composer}>
            <label htmlFor={`${id}-interest`} className={styles.inputLabel}>{t('What would you like to explore?')}</label>
            <div className={styles.inputRow}>
              <textarea ref={input} id={`${id}-interest`} value={interest} onChange={event => setInterest(event.target.value)} maxLength={1000} rows={2} placeholder={t('For example: online integration support, and questions to help me choose a guide…')} aria-describedby={`${id}-privacy`} />
              <button className={styles.submit} type="submit" disabled={!consent || !interest.trim() || pending}>
                {pending ? <LoaderCircle size={20} className={styles.spinner} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}
                <span>{t(pending ? 'Opening new directions…' : 'Shape my feed')}</span>
              </button>
            </div>
            <div className={styles.topics} aria-label={t('Starting points')}>
              {topics.map(topic => <button type="button" key={topic.label} onClick={() => choosePrompt(topic.prompt)}><Plus size={13} aria-hidden="true" />{t(topic.label)}</button>)}
            </div>
            <label className={styles.consent}>
              <input type="checkbox" checked={consent} disabled={pending} onChange={event => { setConsent(event.target.checked); if (!event.target.checked) setAutoContinue(false) }} />
              <span>{t('I agree to send these messages to Vercel AI Gateway and OpenAI to personalize this feed.')}</span>
            </label>
            <p id={`${id}-privacy`} className={styles.privacy}>{t('Leave out medical history, names, and contact details. This conversation stays in this tab; AI providers may retain records under their policies.')} <Link href="/privacy">{t('How AI uses your information')}</Link></p>
            <p className={styles.privacy}>{t('Up to 5 AI requests per hour, shared between this feed and the concierge. Automatic scrolling uses this allowance.')}</p>
          </form>
          <aside className={styles.sideNote}>
            <Compass size={30} strokeWidth={1.3} aria-hidden="true" />
            <h3>{t('A direction, not a verdict.')}</h3>
            <p>{t('AI helps you explore. Profile details are self-reported, and a match is not an endorsement or a safety assessment.')}</p>
            <Link href="/concierge">{t('Talk it through with AI')}<ArrowUpRight size={16} aria-hidden="true" /></Link>
          </aside>
        </div>

        <div className={styles.feedBar}>
          <span><span className={styles.statusDot} />{t(scopedInformation ? 'Support information' : result ? 'Shaped by your interests' : 'A few places to begin')}</span>
          <div>
            {result && !scopedInformation && <label className={styles.auto}><input type="checkbox" checked={autoContinue} onChange={event => setAutoContinue(event.target.checked)} disabled={paused || items.length >= MAX_ITEMS || !consent} />{t('Continue as I scroll')}</label>}
            {result && <button className={styles.reset} type="button" onClick={reset}><RotateCcw size={14} aria-hidden="true" />{t('Start fresh')}</button>}
          </div>
        </div>

        {result && <div className={styles.summary}><Sparkles size={19} aria-hidden="true" /><p>{result.reply}</p></div>}
        {result?.notices?.length ? <details className={styles.notices}><summary>{t('What these results can and cannot tell you')}</summary><ul>{result.notices.map(notice => <li key={notice}>{t(notice)}</li>)}</ul></details> : null}

        <div className={styles.grid} aria-busy={pending}>
          {items.map((item, index) => {
            if (item.type === 'profile') return <DiscoveryProfile key={item.key} profile={item.profile} />
            if (item.type === 'resource') return (
              <article key={item.key} className={`${styles.card} ${styles.resourceCard} ${index % 3 === 1 ? styles.sageCard : ''}`}>
                <span className={styles.cardKind}><BookOpen size={15} aria-hidden="true" />{t('From the library')}</span>
                <div className={styles.resourceArt} aria-hidden="true"><span /><span /><span /></div>
                <h3><Link href={internalHref(item.resource.href, '/resources')}>{t(item.resource.title)}</Link></h3>
                <p>{t(item.resource.description)}</p>
                <Link href={internalHref(item.resource.href, '/resources')} className={styles.cardAction}>{t('Read the guide')}<ArrowUpRight size={18} aria-hidden="true" /></Link>
              </article>
            )
            return (
              <article key={item.key} className={`${styles.card} ${styles.ideaCard} ${index % 2 ? styles.darkIdea : styles.limeIdea}`}>
                <span className={styles.cardKind}><Sparkles size={15} aria-hidden="true" />{t('AI thought-starter')}</span>
                <span className={styles.ideaNumber} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <h3>{item.idea.title}</h3>
                <p>{item.idea.body}</p>
                <button type="button" className={styles.cardAction} onClick={() => choosePrompt(item.idea.prompt)}>{t('Explore this direction')}<ArrowUpRight size={18} aria-hidden="true" /></button>
              </article>
            )
          })}
          {pending && <div className={`${styles.card} ${styles.loadingCard}`} role="status"><span className={styles.loadingOrbit} aria-hidden="true" /><p>{t('Finding the next thread…')}</p><span>{t('Looking for relevant people, resources, and new questions.')}</span></div>}
        </div>

        <div className={styles.continuation} ref={sentinel}>
          <p className={styles.screenReader} aria-live="polite" role="status">{announcement}</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {items.length >= MAX_ITEMS && <p>{t('You have reached the end of this session. Start fresh to explore a different direction.')}</p>}
          {result && !scopedInformation && !pending && items.length < MAX_ITEMS && <button type="button" onClick={() => void discover(true)} className={styles.more} disabled={!consent || paused}><ArrowDown size={17} aria-hidden="true" />{t(paused ? 'Discovery paused' : 'Keep exploring')}</button>}
          {!scopedInformation && <div className={styles.escapeLinks}><Link href={internalHref(result?.searchUrl, '/facilitators')}>{t('Browse the directory')}<ArrowUpRight size={15} aria-hidden="true" /></Link><Link href="/resources">{t('Explore all resources')}<ArrowUpRight size={15} aria-hidden="true" /></Link></div>}
          <p className={styles.feedNote}>{t('AI-generated ideas are for exploration, not medical advice. Automatic discovery is optional and subject to usage limits.')}</p>
        </div>
      </div>
    </section>
  )
}

function DiscoveryProfile({ profile }: { profile: Profile }) {
  const { t } = useTranslation()
  const initials = profile.displayName.trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
  const href = internalHref(profile.href, `/facilitators/${encodeURIComponent(profile.id)}`)
  const photo = internalHref(profile.photoUrl, '')
  return (
    <article className={`${styles.card} ${styles.profileCard}`}>
      <span className={styles.cardKind}><MessageCircle size={15} aria-hidden="true" />{t('A person to discover')}</span>
      <div className={styles.personHeader}>
        <Avatar className={styles.avatar}>{photo && <AvatarImage src={photo} alt="" loading="lazy" />}<AvatarFallback>{initials}</AvatarFallback></Avatar>
        {profile.remoteAvailable && <span className={styles.online}><Video size={13} aria-hidden="true" />{t('Online sessions')}</span>}
      </div>
      <h3><Link href={href}>{profile.displayName}</Link></h3>
      {profile.location && <p className={styles.location}><MapPin size={14} aria-hidden="true" />{profile.location}</p>}
      <div className={styles.services}>{profile.services.slice(0, 3).map(service => <span key={service}>{t(service)}</span>)}</div>
      {profile.bioExcerpt && <p className={styles.bio}>{profile.bioExcerpt}</p>}
      {profile.matchReasons.length > 0 && <ul className={styles.matchReasons}>{profile.matchReasons.slice(0, 2).map(reason => <li key={reason}><Check size={14} aria-hidden="true" />{t(reason)}</li>)}</ul>}
      <p className={styles.price}>{t(profile.priceLabel)}</p>
      <div className={styles.profileActions}><Link href={href} className={styles.cardAction}>{t('Get to know them')}<ArrowUpRight size={18} aria-hidden="true" /></Link><SaveGuideButton profileId={profile.id} displayName={profile.displayName} /></div>
    </article>
  )
}
