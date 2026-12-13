'use client'

import { useEffect, useId, useRef, type CSSProperties } from 'react'
import Link from 'next/link'
import { Compass, Mouse, Sparkles } from 'lucide-react'
import { useTranslation } from '@/components/i18n/TranslationProvider'
import styles from './infinite-journey.module.css'

interface InfiniteJourneyProps {
  /** A real destination on the page; the same route also works without JS. */
  discoveryHref?: string
  title?: string
  description?: string
  className?: string
  headingAs?: 'h1' | 'h2'
}

const LAYERS = [0, 1, 2, 3] as const
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))

/** A bounded visual journey, driven by native page scrolling. The four portals
 * are recycled visually; no feeds, requests, scroll locks, or accumulating DOM. */
export function InfiniteJourney({
  discoveryHref = '#find-your-start',
  title = 'A new way to find your way.',
  description = 'Find support for preparation, integration, and the path in between.',
  className = '',
  headingAs: Heading = 'h1',
}: InfiniteJourneyProps) {
  const { t } = useTranslation()
  const id = useId()
  const section = useRef<HTMLElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const portals = useRef<(HTMLDivElement | null)[]>([])
  const progress = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = section.current
    if (!root) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let inView = true
    let start = 0
    let distance = 1

    function measure() {
      if (!root) return
      const bounds = root.getBoundingClientRect()
      const sticky = viewport.current
      const top = sticky ? Number.parseFloat(window.getComputedStyle(sticky).top) || 0 : 0
      start = window.scrollY + bounds.top - top
      distance = Math.max(1, bounds.height - (sticky?.offsetHeight ?? window.innerHeight))
      schedule()
    }

    function paint() {
      frame = 0
      if (!root || reducedMotion.matches || !inView) return
      const position = clamp((window.scrollY - start) / distance)
      scene.current?.style.setProperty('--journey-progress', position.toFixed(4))
      progress.current?.style.setProperty('transform', `scaleX(${position})`)
      for (const [index, portal] of portals.current.entries()) {
        if (!portal) continue
        const phase = (position * 1.8 + index / LAYERS.length) % 1
        const scale = .14 * Math.pow(30, phase)
        const fadeIn = clamp(phase / .12)
        const fadeOut = clamp((1 - phase) / .18)
        const angle = (index % 2 ? -1 : 1) * (4 - phase * 7)
        portal.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)}) rotate(${angle.toFixed(2)}deg)`
        portal.style.opacity = String(Math.min(fadeIn, fadeOut) * .82)
        portal.style.zIndex = String(Math.round(phase * 100))
      }
    }

    function schedule() {
      if (!frame && !reducedMotion.matches && inView) frame = window.requestAnimationFrame(paint)
    }

    function motionChanged() {
      if (!root) return
      root.dataset.motion = reducedMotion.matches ? 'reduced' : 'enabled'
      if (reducedMotion.matches) {
        window.cancelAnimationFrame(frame)
        frame = 0
        scene.current?.style.removeProperty('--journey-progress')
        progress.current?.style.removeProperty('transform')
        portals.current.forEach(portal => portal?.removeAttribute('style'))
      } else {
        measure()
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      if (root) root.dataset.inView = String(inView)
      if (inView) measure()
      else {
        window.cancelAnimationFrame(frame)
        frame = 0
      }
    }, { rootMargin: '100px 0px' })
    const resizeObserver = new ResizeObserver(measure)
    observer.observe(root)
    resizeObserver.observe(root)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', measure, { passive: true })
    reducedMotion.addEventListener('change', motionChanged)
    motionChanged()
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      resizeObserver.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', measure)
      reducedMotion.removeEventListener('change', motionChanged)
    }
  }, [])

  return (
    <section ref={section} className={`${styles.journey} ${className}`} aria-labelledby={`${id}-title`}>
      <noscript><style>{`.${styles.journey}{height:auto;min-height:0}.${styles.viewport}{position:relative;top:0;height:auto;min-height:36rem}.${styles.scrollCue},.${styles.progressTrack}{display:none}`}</style></noscript>
      <div ref={viewport} className={styles.viewport}>
        <div ref={scene} className={styles.scene} aria-hidden="true">
          <div className={styles.landscape} />
          <div className={styles.sunlight} />
          <div className={styles.portalField}>
            {LAYERS.map(index => <div
              key={index}
              ref={element => { portals.current[index] = element }}
              className={styles.portal}
              style={{ '--layer': index } as CSSProperties}
            ><div className={styles.portalImage} /><div className={styles.portalEdge} /></div>)}
          </div>
          <div className={styles.grain} />
          <div className={styles.vignette} />
        </div>

        <div className={styles.topline}>
          <span className={styles.kicker}><Compass size={17} strokeWidth={1.5} aria-hidden="true" />{t('A little curiosity. A new perspective.')}</span>
          <Link href={discoveryHref} className={styles.skip}>{t('Skip to support finder')}</Link>
        </div>

        <div className={styles.copy}>
          <span className={styles.caption}>{t('The Facilitator Network')}</span>
          <Heading id={`${id}-title`}>{t(title)}</Heading>
          <p>{t(description)}</p>
          <div className={styles.actions}>
            <Link href={discoveryHref} className={styles.start}><Sparkles size={17} strokeWidth={1.5} aria-hidden="true" />{t('Find your starting point')}</Link>
            <Link href="/facilitators" className={styles.directory}>{t('Browse the directory')}</Link>
          </div>
        </div>

        <div className={styles.bottomline}>
          <p className={styles.scrollCue}><Mouse size={20} strokeWidth={1.25} aria-hidden="true" /><span>{t('Scroll to explore')}</span></p>
          <p className={styles.boundary}>{t('Your pace. Your path.')}</p>
        </div>
        <div className={styles.progressTrack} aria-hidden="true"><div ref={progress} className={styles.progress} /></div>
      </div>
    </section>
  )
}
