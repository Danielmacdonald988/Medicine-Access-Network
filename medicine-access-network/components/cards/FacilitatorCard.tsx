'use client'

import Link from 'next/link'
import { useState } from 'react'
import { MapPin, Video } from 'lucide-react'
import { profileDiscoveryHref } from '@/lib/seeker-navigation'
import { useTranslation } from '@/components/i18n/TranslationProvider'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { SaveGuideButton } from '@/components/saved/SaveGuideButton'
import type { FacilitatorSearchResult } from '@/lib/types'
import { profileServices } from '@/lib/constants'
import { profileImageUrl } from '@/lib/profile-media'
import styles from './provider-row.module.css'

export function FacilitatorCard({ facilitator: f, returnTo, service }: { facilitator: FacilitatorSearchResult; returnTo?: string; service?: string }) {
  const { t } = useTranslation()
  const photo = profileImageUrl(f.image_paths?.[0])
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null)
  const hasPhoto = Boolean(photo && photo !== failedPhoto)
  const href = profileDiscoveryHref(f.id, returnTo, service)
  const initials = f.display_name.trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
  const services = profileServices(f.modalities)
  const rate = f.donation_based
    ? typeof f.minimum_donation === 'number'
      ? t('Suggested donation from ${amount} USD', { amount: f.minimum_donation })
      : t('Donation-based')
    : typeof f.hourly_rate === 'number'
      ? t('${amount} USD per session', { amount: f.hourly_rate })
      : t('Rate on request')

  return (
    <article className={styles.card}>
      <div className={`${styles.portrait} ${!hasPhoto ? styles.monogramPortrait : ""}`}>
        <Link href={href} tabIndex={-1} aria-hidden="true" className={styles.photo}>
          <Avatar className={styles.avatar}>
            {photo && <AvatarImage src={photo} alt="" loading="lazy" decoding="async" onLoadingStatusChange={(status) => { if (status === "error") setFailedPhoto(photo) }} className={styles.image} />}
            <AvatarFallback className={styles.fallback}>{initials}</AvatarFallback>
          </Avatar>
        </Link>
        {f.remote_available && (
          <span className={styles.format}>
            <Video size={16} aria-hidden="true" />
            {t('Online sessions')}
          </span>
        )}
      </div>

      <div className={styles.content}>
        <div className={styles.identity}>
          <h3><Link href={href}>{f.display_name}</Link></h3>
          {f.location && <p className={styles.location}><MapPin size={16} aria-hidden="true" /><span>{f.location}</span></p>}
        </div>

        {services.length > 0 && <div className={styles.services}>
          {services.map(name => (
            <Link key={name} href={href} aria-label={`${t(name)} — ${t('View {name}’s profile', { name: f.display_name })}`}>
              {t(name)}
            </Link>
          ))}
        </div>}

        {f.bio && <p className={styles.excerpt} translate="no">{f.bio}</p>}

        <div className={styles.details}>
          {typeof f.years_experience === 'number' && <p className={styles.experience}>
            {t('{years} years of practice (self-reported)', { years: f.years_experience })}
          </p>}
          <p className={styles.rate}>{rate}</p>
        </div>

        <div className={styles.actions}>
          <Link href={href} className={styles.view} aria-label={t('View {name}’s profile', { name: f.display_name })}>
            {t('View profile')}
          </Link>
          <SaveGuideButton profileId={f.id} displayName={f.display_name} />
        </div>
      </div>
    </article>
  )
}
