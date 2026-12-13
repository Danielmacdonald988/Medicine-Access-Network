'use client'

import { useId, useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Compass, Leaf, MessageCircle, Orbit, Sprout, Sun, Video } from 'lucide-react'
import { useTranslation } from '@/components/i18n/TranslationProvider'
import { directoryHref, filterSearchParams, parseFacilitatorFilters } from '@/lib/facilitator-search'
import styles from './support-finder.module.css'

const startingPoints = [
  {
    value: 'Integration conversations',
    label: 'Make sense of an experience',
    category: 'Integration',
    title: 'Give your experience room to unfold.',
    description: 'Explore conversations that help you reflect on an experience and consider what you want to carry into everyday life.',
    icon: MessageCircle,
  },
  {
    value: 'Preparation education',
    label: 'Prepare thoughtfully',
    category: 'Preparation',
    title: 'Start with questions. Make space for clarity.',
    description: 'Find education and conversations about intentions, boundaries, and the questions to ask before a significant experience.',
    icon: Sprout,
  },
  {
    value: 'Somatic practices',
    label: 'Explore body awareness',
    category: 'Somatic practices',
    title: 'Begin with the way you experience your body.',
    description: 'Meet guides who offer body-awareness and movement-based practices. Compare their approaches, training, and boundaries.',
    icon: Leaf,
  },
  {
    value: 'Meditation & mindfulness',
    label: 'Build a mindful practice',
    category: 'Meditation',
    title: 'Make a little more room for presence.',
    description: 'Explore guides who offer meditation and mindfulness practices, with space to ask what a session would involve.',
    icon: Sun,
  },
  {
    value: 'Spiritual support',
    label: 'Explore meaning and connection',
    category: 'Spiritual support',
    title: 'Bring your questions. Keep your own perspective.',
    description: 'Find people to talk with about meaning, personal practices, and spiritual exploration. Your beliefs and boundaries stay yours.',
    icon: Orbit,
  },
  {
    value: '',
    label: 'I’m still exploring',
    category: 'All support',
    title: 'You don’t need to have it all figured out.',
    description: 'Meet the people in the network, explore different approaches, and take your time finding a conversation that feels right for you.',
    icon: Compass,
  },
] as const

/** A native GET form remains useful before hydration; enhanced navigation uses
 * the same canonical filter parser as the directory. No answers are stored. */
export function SupportFinder() {
  const { t } = useTranslation()
  const router = useRouter()
  const id = useId()
  const [selected, setSelected] = useState('')
  const [pending, startTransition] = useTransition()
  const current = startingPoints.find((point) => point.value === selected) ?? startingPoints[5]
  const CurrentIcon = current.icon

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const params = new URLSearchParams()
    for (const key of ['modality', 'remote']) {
      const value = data.get(key)
      if (typeof value === 'string' && value) params.set(key, value)
    }
    const href = directoryHref(filterSearchParams(parseFacilitatorFilters(params)))
    startTransition(() => router.push(href))
  }

  return (
    <form action="/facilitators" method="get" onSubmit={submit} className={styles.finder}>
      <fieldset className={styles.choices}>
        <legend>{t('What would you like to explore?')}</legend>
        <div className={styles.choiceGrid}>
          {startingPoints.map(({ value, label, category, icon: Icon }) => (
            <label key={category} className={styles.choice}>
              <input
                type="radio"
                name="modality"
                value={value}
                checked={selected === value}
                onChange={() => setSelected(value)}
              />
              <span className={styles.choiceContent}>
                <Icon size={21} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <span className={styles.choiceLabel}>{t(label)}</span>
                  <span className={styles.category}>{t(category)}</span>
                </span>
                <span className={styles.radioMark} aria-hidden="true" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.result}>
        <div className={styles.resultCopy} role="status" aria-live="polite" aria-atomic="true">
          <CurrentIcon size={31} strokeWidth={1.25} aria-hidden="true" className={styles.resultIcon} />
          <h3>{t(current.title)}</h3>
          <p>{t(current.description)}</p>
        </div>
        <div className={styles.actions}>
          <label className={styles.onlineChoice} htmlFor={`${id}-online`}>
            <input id={`${id}-online`} type="checkbox" name="remote" value="true" aria-describedby={`${id}-online-note`} />
            <Video size={18} strokeWidth={1.5} aria-hidden="true" />
            <span>{t('Show guides with online sessions')}</span>
          </label>
          <p id={`${id}-online-note`} className={styles.note}>{t('Confirm a guide can work with you where you live.')}</p>
          <button type="submit" className={styles.submit} disabled={pending}>
            {t(pending ? 'Opening the directory…' : 'Explore guides')}
          </button>
          <p className={styles.reassurance}>{t('Free to explore. No account needed.')}</p>
        </div>
      </div>
    </form>
  )
}
