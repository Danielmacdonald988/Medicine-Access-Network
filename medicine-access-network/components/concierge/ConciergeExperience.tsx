'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { BookOpen, Check, ChevronDown, Compass, Copy, ExternalLink, LoaderCircle, MessageCircle, Scale, Send, SlidersHorizontal, Sparkles, Sprout, Video, X } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useTranslation } from '@/components/i18n/TranslationProvider'
import { MODALITIES } from '@/lib/constants'
import type { ConciergeMessage as Message, ConciergePreferences as Preferences, ConciergeProfile as Profile, ConciergeResponse } from '@/lib/concierge-contract'
import styles from './concierge-experience.module.css'

const starters = [
  { icon: Sprout, title: 'Find my starting point', prompt: 'I’m new to this. Help me understand the types of support and what to ask a guide.' },
  { icon: Video, title: 'Find online support', prompt: 'I’m looking for online integration support. Help me compare approaches and fees.' },
  { icon: MessageCircle, title: 'Prepare for a conversation', prompt: 'I’d like preparation support. Help me find guides and draft a thoughtful first message.' },
] as const

/** Keep requests bounded without storing the conversation outside React memory. */
function requestMessages(messages: Message[]): Message[] {
  const recent = messages.slice(-8).map(message => ({ ...message, content: message.content.slice(0, 1000) }))
  while (recent.length > 1 && recent.reduce((total, message) => total + message.content.length, 0) > 5000) recent.shift()
  while (recent.length > 1 && recent[0].role === 'assistant') recent.shift()
  return recent
}

function serviceLabel(value: string): string {
  return MODALITIES.find(option => option.category === value || option.id === value || option.name === value)?.name ?? value
}

function internalHref(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return fallback
  return value
}

export function ConciergeExperience({ id = 'ai-concierge' }: { id?: string }) {
  const { t } = useTranslation()
  const uid = useId()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [result, setResult] = useState<ConciergeResponse | null>(null)
  const [consent, setConsent] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [preferences, setPreferences] = useState<Preferences>({})
  const [editingPreferences, setEditingPreferences] = useState(false)
  const [comparison, setComparison] = useState<Profile[]>([])
  const [showComparison, setShowComparison] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftKind, setDraftKind] = useState<'ai' | 'template'>('ai')
  const [draftGuide, setDraftGuide] = useState<Profile | null>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const [selectionStatus, setSelectionStatus] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const conversationRef = useRef<HTMLDivElement>(null)
  const draftRef = useRef<HTMLTextAreaElement>(null)
  const comparisonRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const activeRequest = useRef(0)
  const busyRef = useRef(false)

  useEffect(() => () => controllerRef.current?.abort(), [])
  useEffect(() => {
    const container = conversationRef.current
    if (container) container.scrollTop = container.scrollHeight
  }, [messages, pending])

  function choosePrompt(prompt: string) {
    setInput(t(prompt))
    setError('')
    inputRef.current?.focus()
  }

  async function ask(content: string) {
    const text = content.trim().slice(0, 1000)
    if (!text || busyRef.current) return
    if (!consent) {
      setError(t('Please review and select the AI consent checkbox before sending.'))
      document.getElementById(`${uid}-consent`)?.focus()
      return
    }
    busyRef.current = true
    const request = ++activeRequest.current
    const before = messages
    const next: Message[] = [...before, { role: 'user', content: text }]
    const controller = new AbortController()
    controllerRef.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 45000)
    setMessages(next)
    setInput('')
    setPending(true)
    setError('')
    setCopyStatus('')
    try {
      const response = await fetch('/api/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: requestMessages(next), consent: true }),
        signal: controller.signal,
        cache: 'no-store',
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : t('The AI guide is unavailable right now. Please try again or use the directory.'))
      if (!data || typeof data.reply !== 'string' || !Array.isArray(data.profiles) || !Array.isArray(data.resources)) {
        throw new Error(t('We couldn’t read the AI response. Please try again.'))
      }
      if (request !== activeRequest.current) return
      const answer = data as ConciergeResponse
      setMessages([...next, { role: 'assistant', content: answer.reply }])
      setResult(answer)
      setPreferences({ ...answer.preferences, modalities: (answer.preferences?.modalities ?? []).map(serviceLabel) })
      setEditingPreferences(false)
      if (typeof answer.draft === 'string' && answer.draft.trim()) {
        setDraft(answer.draft)
        setDraftKind('ai')
        setDraftGuide(null)
      }
    } catch (failure) {
      if (request !== activeRequest.current) return
      setMessages(before)
      setInput(text)
      setError(controller.signal.aborted
        ? t('That took longer than expected. Your message is still here; try again or browse the directory.')
        : failure instanceof Error ? failure.message : t('We couldn’t connect. Check your connection and try again.'))
    } finally {
      window.clearTimeout(timeout)
      if (request === activeRequest.current) {
        setPending(false)
        busyRef.current = false
        controllerRef.current = null
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void ask(input)
  }

  function clearSession() {
    activeRequest.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    busyRef.current = false
    setMessages([])
    setResult(null)
    setInput('')
    setError('')
    setPending(false)
    setPreferences({})
    setComparison([])
    setShowComparison(false)
    setDraft('')
    setDraftGuide(null)
    setCopyStatus('')
    setSelectionStatus(t('This page’s conversation and selections have been cleared.'))
    inputRef.current?.focus()
  }

  function refine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parts = [
      preferences.modalities?.length ? t('Support: {support}.', { support: preferences.modalities.map(value => t(value)).join(', ') }) : t('Support: open to different approaches.'),
      preferences.online === true ? t('Format: online sessions.') : preferences.online === false ? t('Format: in-person support; confirm it is offered.') : t('Format: either online or in person.'),
      preferences.location?.trim() ? t('Location: {location}.', { location: preferences.location.trim() }) : t('Location: no preference.'),
      typeof preferences.maxBudgetUsd === 'number' ? t('Maximum budget: {amount} USD per session.', { amount: preferences.maxBudgetUsd }) : t('Budget: no maximum specified.'),
      preferences.language?.trim() ? t('Preferred language: {language}.', { language: preferences.language.trim() }) : '',
    ]
    void ask(`${t('Please update my search preferences and find current profiles to explore.')} ${parts.join(' ')}`)
  }

  function toggleCompare(profile: Profile) {
    const selected = comparison.some(item => item.id === profile.id)
    if (selected) {
      setComparison(comparison.filter(item => item.id !== profile.id))
      setSelectionStatus(t('{name} removed from comparison.', { name: profile.displayName }))
    } else if (comparison.length < 3) {
      setComparison([...comparison, profile])
      setSelectionStatus(t('{name} added to comparison.', { name: profile.displayName }))
    }
  }

  function openComparison() {
    setShowComparison(true)
    window.requestAnimationFrame(() => comparisonRef.current?.focus())
  }

  function makeDraft(profile: Profile) {
    const support = preferences.modalities?.length ? preferences.modalities.map(value => t(value)).join(', ') : t('the support you describe in your profile')
    const format = preferences.online === true ? t('I’m interested in online sessions.') : preferences.online === false ? t('I’m interested in meeting in person, if you offer that format.') : ''
    const location = preferences.location?.trim() ? t('I’m based in {location}. Can you work with someone where I live?', { location: preferences.location.trim() }) : ''
    const text = [
      t('Hi {name},', { name: profile.displayName }),
      t('I found your profile through The Facilitator Network and would like to learn more about {support}.', { support }),
      [format, location].filter(Boolean).join(' '),
      t('Could you tell me about your approach, relevant training, current fees, and what a first conversation would involve? I’d also like to understand your boundaries and how we would decide whether working together is a good fit.'),
      t('Thank you.'),
    ].filter(Boolean).join('\n\n')
    setDraft(text)
    setDraftGuide(profile)
    setDraftKind('template')
    setCopyStatus('')
    window.requestAnimationFrame(() => draftRef.current?.focus())
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft)
      setCopyStatus(t('Draft copied. Review it before sharing.'))
    } catch {
      draftRef.current?.focus()
      draftRef.current?.select()
      setCopyStatus(t('Copy is unavailable. Your draft is selected so you can copy it manually.'))
    }
  }

  const profiles = result?.profiles ?? []
  const resources = result?.resources ?? []
  const profileHref = (profile: Profile) => internalHref(profile.href, `/facilitators/${encodeURIComponent(profile.id)}`)
  const count = typeof result?.totalMatches === 'number' ? result.totalMatches : profiles.length
  const discoveryResponse = Boolean(result && (profiles.length || result.suggestedQuestions?.length || Object.values(result.preferences ?? {}).some(value => Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== '')))

  return (
    <section id={id} className={styles.experience} aria-labelledby={`${uid}-heading`}>
      <div className={styles.workspaceHeader}>
        <div className={styles.identity}><span className={styles.mark} aria-hidden="true"><Sparkles size={22} strokeWidth={1.5} /></span><div><p className={styles.eyebrow}>{t('The TFN discovery companion')}</p><h2 id={`${uid}-heading`}>{t('Start with a conversation.')}</h2></div></div>
        <div className={styles.sessionActions}>
          {comparison.length > 0 && <button type="button" className={styles.compareTrigger} onClick={openComparison}><Scale size={16} aria-hidden="true" />{t('Compare ({count}/3)', { count: comparison.length })}</button>}
          {(messages.length > 0 || pending) && <button type="button" onClick={clearSession} className={styles.reset}>{t('Clear conversation')}</button>}
        </div>
      </div>

      <div className={styles.workspace}>
        <div className={styles.conversationPanel}>
          <div className={styles.conversationIntro}>
            <span className={styles.kicker}>{t('Your words. A clearer starting point.')}</span>
            <h3>{t('What brings you here?')}</h3>
            <p>{t('Describe the support you’re looking for. Ask questions, explore real profiles, and work out what you’d like to say next.')}</p>
          </div>

          {messages.length === 0 && !pending && <div className={styles.starters} aria-label={t('Try a starting question')}>
            {starters.map(({ icon: Icon, title, prompt }) => <button type="button" key={title} onClick={() => choosePrompt(prompt)}><Icon size={19} strokeWidth={1.5} aria-hidden="true" /><span>{t(title)}</span><span className={styles.starterAdd} aria-hidden="true">+</span></button>)}
          </div>}

          <div ref={conversationRef} className={styles.conversation} role="log" aria-label={t('Your conversation with the AI guide')} aria-live="polite" aria-relevant="additions" tabIndex={messages.length ? 0 : -1}>
            {messages.map((message, index) => <div key={`${index}-${message.role}`} className={message.role === 'user' ? styles.userMessage : styles.assistantMessage}>
              <span className={styles.speaker}>{message.role === 'user' ? t('You') : <><Sparkles size={14} aria-hidden="true" />{t('TFN AI')}</>}</span>
              <p>{message.content}</p>
            </div>)}
            {pending && <div className={styles.thinking} role="status"><LoaderCircle size={18} aria-hidden="true" /><span>{t('Reading your request and checking the directory…')}</span></div>}
          </div>

          <form onSubmit={submit} className={styles.composer}>
            <label htmlFor={`${uid}-input`} className={styles.composerLabel}>{t(messages.length ? 'Continue the conversation' : 'Tell us what you’re looking for')}</label>
            <div className={styles.inputWrap}>
              <textarea id={`${uid}-input`} ref={inputRef} value={input} onChange={event => setInput(event.target.value)} maxLength={1000} rows={4} placeholder={t('For example: I’m looking for someone to talk with after a meaningful experience. I’d prefer online sessions…')} aria-describedby={`${uid}-privacy-note`} disabled={pending} />
              <div className={styles.composerFooter}><span>{input.length}/1000</span><button type="submit" disabled={pending || !input.trim()}><span>{t(pending ? 'Thinking…' : 'Explore with AI')}</span>{pending ? <LoaderCircle size={17} aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}</button></div>
            </div>
            <p id={`${uid}-privacy-note`} className={styles.privacyNote}>{t('Keep it general. Don’t include names, contact details, diagnoses, medications, or other sensitive personal information.')}</p>
            <label className={styles.consent} htmlFor={`${uid}-consent`}><input id={`${uid}-consent`} type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} disabled={pending} /><span>{t('I agree to send my message and recent conversation to Vercel AI Gateway and OpenAI for AI discovery support.')} <Link href="/privacy" target="_blank" rel="noopener noreferrer">{t('Privacy details')}</Link></span></label>
            {error && <div role="alert" className={styles.error}><p>{error}</p><Link href="/facilitators">{t('Browse guides directly')}</Link></div>}
          </form>
          <p className={styles.aiNote}>{t('AI can make mistakes. This is discovery support, not medical advice or credential verification. You choose who to contact.')}</p>
        </div>

        <div className={styles.discoveryPanel} aria-busy={pending}>
          <div className={styles.discoveryHeader}><div><p className={styles.eyebrow}>{t('Your discovery workspace')}</p><h3>{t(result ? 'Possibilities to explore.' : 'Clarity takes shape here.')}</h3></div><Compass size={24} strokeWidth={1.3} aria-hidden="true" /></div>

          {!result && <div className={styles.emptyWorkspace}>
            <div className={styles.orbit} aria-hidden="true"><div /><div /><span><Sprout size={39} strokeWidth={1.15} /></span><i /><i /><i /></div>
            <h4>{t('A little context. A more useful conversation.')}</h4>
            <p>{t('Your preferences, relevant profiles, and useful reading will appear here as you explore.')}</p>
            <div className={styles.workspaceFeatures}>
              <span><SlidersHorizontal size={19} aria-hidden="true" />{t('Refine what matters to you')}</span>
              <span><Scale size={19} aria-hidden="true" />{t('Compare up to three real profiles')}</span>
              <span><MessageCircle size={19} aria-hidden="true" />{t('Prepare a message, on your terms')}</span>
            </div>
            <Link href="/facilitators" className={styles.directBrowse}>{t('Prefer to explore on your own? Browse the directory')}</Link>
          </div>}

          {result && <>
            {discoveryResponse && <div className={styles.preferences}>
              <button type="button" className={styles.preferencesToggle} aria-expanded={editingPreferences} aria-controls={`${uid}-preferences`} onClick={() => setEditingPreferences(!editingPreferences)}><span><SlidersHorizontal size={17} aria-hidden="true" />{t('Your preferences')}</span><span>{t(editingPreferences ? 'Close' : 'Edit')}<ChevronDown size={15} aria-hidden="true" /></span></button>
              <div className={styles.preferenceSummary}>
                {(result.preferences?.modalities ?? []).map(value => <span key={value}>{t(serviceLabel(value))}</span>)}
                {result.preferences?.online === true && <span>{t('Online sessions')}</span>}
                {result.preferences?.online === false && <span>{t('In person requested')}</span>}
                {result.preferences?.location && <span>{result.preferences.location}</span>}
                {typeof result.preferences?.maxBudgetUsd === 'number' && <span>{t('Up to ${amount} USD', { amount: result.preferences.maxBudgetUsd })}</span>}
                {!result.preferences?.modalities?.length && !result.preferences?.location && result.preferences?.online == null && result.preferences?.maxBudgetUsd == null && <p>{t('Open to exploring. Add a preference whenever you’re ready.')}</p>}
              </div>
              {editingPreferences && <form id={`${uid}-preferences`} onSubmit={refine} className={styles.preferenceForm}>
                <fieldset><legend>{t('Type of support')} <span className={styles.preferenceLimit}>{t('Choose up to four.')}</span></legend><div className={styles.supportOptions}>{MODALITIES.map(option => <label key={option.id}><input type="checkbox" checked={preferences.modalities?.includes(option.name) ?? false} disabled={!preferences.modalities?.includes(option.name) && (preferences.modalities?.length ?? 0) >= 4} onChange={event => setPreferences({ ...preferences, modalities: event.target.checked ? [...preferences.modalities ?? [], option.name] : preferences.modalities?.filter(value => value !== option.name) })} /><span>{t(option.name)}</span></label>)}</div></fieldset>
                <div className={styles.preferenceFields}>
                  <label>{t('Session format')}<select value={preferences.online === true ? 'online' : preferences.online === false ? 'in_person' : 'either'} onChange={event => setPreferences({ ...preferences, online: event.target.value === 'online' ? true : event.target.value === 'in_person' ? false : null })}><option value="either">{t('Either format')}</option><option value="online">{t('Online')}</option><option value="in_person">{t('In person')}</option></select></label>
                  <label>{t('City or region')}<input maxLength={100} value={preferences.location ?? ''} placeholder={t('Optional')} onChange={event => setPreferences({ ...preferences, location: event.target.value })} /></label>
                  <label>{t('Maximum per session (USD)')}<input type="number" min={0} max={10000} step="1" value={preferences.maxBudgetUsd ?? ''} placeholder={t('No maximum')} onChange={event => setPreferences({ ...preferences, maxBudgetUsd: event.target.value === '' ? null : Number(event.target.value) })} /></label>
                  <label>{t('Preferred language')}<input maxLength={60} value={preferences.language ?? ''} placeholder={t('Optional')} onChange={event => setPreferences({ ...preferences, language: event.target.value })} /></label>
                </div>
                <button className={styles.smallPrimary} type="submit" disabled={pending}>{t('Update my search')}</button>
              </form>}
            </div>}

            {result.notices?.length > 0 && <div className={styles.notices}>{result.notices.map((notice, index) => <p key={index}>{notice}</p>)}</div>}

            {profiles.length > 0 && <div className={styles.matches}>
              <div className={styles.matchHeading}><h4>{t('Profiles to explore')}</h4><span>{t('{count} found', { count })}</span></div>
              <p className={styles.matchNote}>{t('Matches reflect listed services and preferences, not a quality rating or recommendation.')}</p>
              {profiles.map(profile => {
                const selected = comparison.some(item => item.id === profile.id)
                const photo = internalHref(profile.photoUrl, '')
                return <article key={profile.id} className={styles.matchCard}>
                  <div className={styles.matchIdentity}><Avatar className={styles.avatar}>{photo && <AvatarImage src={photo} alt="" className={styles.avatarImage} loading="lazy" />}<AvatarFallback className={styles.avatarFallback}>{profile.displayName.split(/\s+/).map(part => part[0]).join('').slice(0, 2)}</AvatarFallback></Avatar><div><h5><Link href={profileHref(profile)} target="_blank" rel="noopener noreferrer">{profile.displayName}</Link></h5><p>{profile.location || t('Ask about location')}{profile.remoteAvailable && <><span aria-hidden="true"> · </span>{t('Online sessions')}</>}</p><strong>{profile.priceLabel}</strong></div></div>
                  <div className={styles.matchServices}>{profile.services.map(service => <span key={service}>{t(service)}</span>)}</div>
                  {profile.matchReasons.length > 0 && <div className={styles.reasons}><p>{t('Why this profile appears')}</p><ul>{profile.matchReasons.map(reason => <li key={reason}><Check size={13} aria-hidden="true" /><span>{reason}</span></li>)}</ul></div>}
                  <div className={styles.matchActions}><Link href={profileHref(profile)} target="_blank" rel="noopener noreferrer">{t('View profile')}<ExternalLink size={13} aria-hidden="true" /><span className="sr-only">{t('(opens in a new tab)')}</span></Link><button type="button" onClick={() => toggleCompare(profile)} aria-pressed={selected} disabled={!selected && comparison.length >= 3}>{selected ? <Check size={14} aria-hidden="true" /> : <Scale size={14} aria-hidden="true" />}{t(selected ? 'Added' : 'Compare')}</button><button type="button" onClick={() => makeDraft(profile)}>{t('Draft a message')}</button></div>
                </article>
              })}
              <Link href={internalHref(result.searchUrl, '/facilitators')} className={styles.fullDirectory}>{t('Explore these preferences in the directory')}</Link>
            </div>}

            {discoveryResponse && profiles.length === 0 && <div className={styles.noMatches}><Compass size={26} strokeWidth={1.25} aria-hidden="true" /><h4>{t('Keep exploring your starting point.')}</h4><p>{t('No profile suggestions for this response. Ask a follow-up, adjust your preferences, or explore the full directory.')}</p><Link href="/facilitators">{t('Browse all guides')}</Link></div>}

            {resources.length > 0 && <div className={styles.resources}><h4><BookOpen size={18} aria-hidden="true" />{t('Worth a closer look')}</h4>{resources.map(resource => <Link key={resource.href} href={internalHref(resource.href, '/resources')} target="_blank" rel="noopener noreferrer"><span>{resource.title}</span><p>{resource.description}</p><span className="sr-only">{t('(opens in a new tab)')}</span></Link>)}</div>}
            {result.suggestedQuestions?.length > 0 && <div className={styles.followups}><p>{t('Take the conversation further')}</p>{result.suggestedQuestions.slice(0, 3).map(question => <button key={question} type="button" onClick={() => choosePrompt(question)} disabled={pending}>{question}</button>)}</div>}
          </>}
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">{selectionStatus}</p>

      {showComparison && comparison.length > 0 && <div ref={comparisonRef} tabIndex={-1} className={styles.comparison}>
        <div className={styles.panelHeading}><div><p className={styles.eyebrow}>{t('Make room for a closer look')}</p><h3>{t('Your side-by-side view.')}</h3></div><button type="button" onClick={() => setShowComparison(false)} aria-label={t('Close comparison')}><X size={20} aria-hidden="true" /></button></div>
        <p className={styles.comparisonNote}>{t('Listed information only. Confirm training, fees, session length, and availability directly. Your selection stays on this page while it is open.')}</p>
        <div className={styles.comparisonScroll} tabIndex={0} role="region" aria-label={t('Guide comparison; scroll horizontally on smaller screens')}><table style={{ minWidth: 160 + comparison.length * 220 }}><caption className="sr-only">{t('Compare selected guide profiles')}</caption><thead><tr><th scope="col">{t('Compare')}</th>{comparison.map(profile => <th key={profile.id} scope="col"><Link href={profileHref(profile)} target="_blank" rel="noopener noreferrer">{profile.displayName}</Link><button type="button" onClick={() => toggleCompare(profile)} aria-label={t('Remove {name} from comparison', { name: profile.displayName })}>{t('Remove')}</button></th>)}</tr></thead><tbody>
          {[
            { label: t('Support offered'), value: (profile: Profile) => profile.services.map(service => t(service)).join(', ') || t('Ask the guide') },
            { label: t('Location'), value: (profile: Profile) => profile.location || t('Ask the guide') },
            { label: t('Online sessions'), value: (profile: Profile) => t(profile.remoteAvailable ? 'Listed; confirm where they can work with you' : 'Not listed; ask the guide') },
            { label: t('Listed fees'), value: (profile: Profile) => profile.priceLabel },
            { label: t('Practice experience'), value: (profile: Profile) => typeof profile.yearsExperience === 'number' ? t('{years} years, self-reported', { years: profile.yearsExperience }) : t('Not specified') },
          ].map(row => <tr key={row.label}><th scope="row">{row.label}</th>{comparison.map(profile => <td key={profile.id}>{row.value(profile)}</td>)}</tr>)}
        </tbody></table></div>
      </div>}

      {draft && <div className={styles.draftPanel}>
        <div className={styles.draftIntro}><span className={styles.draftIcon}><MessageCircle size={26} strokeWidth={1.4} aria-hidden="true" /></span><p className={styles.eyebrow}>{t(draftKind === 'ai' ? 'AI-assisted first message' : 'Your editable message template')}</p><h3>{t('Your words, before you reach out.')}</h3><p>{t('Edit this starting point until it sounds like you. Nothing is sent to a guide from this workspace.')}</p>{draftGuide && <Link href={profileHref(draftGuide)} target="_blank" rel="noopener noreferrer">{t('Open {name}’s profile', { name: draftGuide.displayName })}<ExternalLink size={14} aria-hidden="true" /></Link>}</div>
        <div className={styles.draftEditor}><label htmlFor={`${uid}-draft`}>{t('Message draft')}</label><textarea id={`${uid}-draft`} ref={draftRef} value={draft} onChange={event => { setDraft(event.target.value); setCopyStatus('') }} rows={10} maxLength={5000} /><div className={styles.draftActions}><button type="button" className={styles.smallPrimary} onClick={copyDraft} disabled={!draft.trim()}><Copy size={16} aria-hidden="true" />{t('Copy draft')}</button><button type="button" className={styles.textButton} onClick={() => { setDraft(''); setCopyStatus('') }}>{t('Discard draft')}</button></div><p role="status" className={styles.copyStatus}>{copyStatus}</p></div>
      </div>}

      <div className={styles.workspaceFootnote}><span>{t('No account needed. No messages sent to guides.')}</span><span>{t('Clearing this page does not delete data already processed by the AI service.')}</span></div>
    </section>
  )
}
