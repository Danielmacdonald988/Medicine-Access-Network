import { EducationalAttribution } from '@/components/educational-attribution'
import { FacilitatorCard } from '@/components/cards/FacilitatorCard'
import { INTEGRATION_DIRECTORY_HREF, loadIntegrationGuides } from '@/lib/integration-support'
import { serializeStructuredData } from '@/lib/organization-identity'
import { psychedelicFacilitatorStructuredData, PSYCHEDELIC_FACILITATOR_FAQ } from '@/lib/psychedelic-facilitator'
import { INTEGRATION_SERVICE } from '@/lib/seeker-navigation'
import { createServerSupabaseClient } from '@/lib/supabaseServer'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'

export const metadata: Metadata = {
  title: 'What Is a Psychedelic Facilitator? Roles, Credentials & Red Flags',
  description: 'What a psychedelic facilitator does, how the role differs from a therapist, what “licensed” means, red flags to watch for and questions to ask before choosing a guide.',
  alternates: { canonical: '/psychedelic-facilitator' },
}

const linkStyle = 'inline-flex min-h-11 items-center text-emerald-800 underline underline-offset-4'

const GUIDE_PREVIEW_LIMIT = 4

// A few live profiles turn a definition page into a starting point. Nothing
// renders if the query fails or there are no matching public profiles.
async function IntegrationGuidePreview() {
  let guides: Awaited<ReturnType<typeof loadIntegrationGuides>>['guides'] = []
  let total = 0
  try {
    const result = await loadIntegrationGuides(await createServerSupabaseClient())
    if (result.status === 'unavailable') return null
    guides = result.guides.slice(0, GUIDE_PREVIEW_LIMIT)
    total = result.total
  } catch {
    return null
  }
  if (!guides.length) return null
  return <section aria-labelledby="guides-heading">
    <h2 id="guides-heading" className="text-2xl font-medium text-stone-900">Guides who list integration conversations</h2>
    <p className="mt-2 mb-4 text-sm leading-relaxed text-stone-600">Showing {guides.length} of {total} profiles, alphabetically. Profiles are self-reported and placement is not a recommendation or quality rating. Use the questions above before you choose.</p>
    <div className="grid gap-3">{guides.map(guide => <FacilitatorCard key={guide.id} facilitator={guide} returnTo="/psychedelic-facilitator" service={INTEGRATION_SERVICE} />)}</div>
    <Link href={INTEGRATION_DIRECTORY_HREF} className={`${linkStyle} mt-3`}>See all integration profiles →</Link>
  </section>
}

export default async function PsychedelicFacilitatorPage() {
  return <article lang="en" className="network-shell max-w-4xl space-y-9 py-8 sm:py-12">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(psychedelicFacilitatorStructuredData()) }} />
    <header>
      <p className="text-xs font-semibold uppercase tracking-widest text-emerald-800">Understand your options</p>
      <h1 className="mt-3 text-3xl font-medium tracking-tight text-stone-900 sm:text-5xl">What is a psychedelic facilitator?</h1>
      <EducationalAttribution />
      <p className="mt-5 text-lg leading-relaxed text-stone-700">People use “psychedelic facilitator” to describe different roles: preparation education, support during an experience, or integration conversations afterward. The title alone does not tell you which service someone offers, whether they hold a professional license, or where they may work.</p>
      <p className="mt-4 leading-relaxed text-stone-600">The Facilitator Network helps adults explore preparation, integration and related nonadministration support. TFN does not sell, source, administer or arrange access to controlled substances. If you are looking for a reflective conversation rather than a substance session, you can compare profiles without an account.</p>
      <Link href="/integration-support" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-emerald-900 px-5 py-3 font-medium text-white hover:bg-emerald-800">Compare integration support</Link>
    </header>

    <section aria-labelledby="roles-heading">
      <h2 id="roles-heading" className="text-2xl font-medium text-stone-900">Start with the service, not the title</h2>
      <dl className="mt-5 space-y-5 leading-relaxed text-stone-600">
        <div><dt className="font-semibold text-stone-900">Preparation education</dt><dd className="mt-1">A conversation about intentions, questions, expectations and boundaries. Ask what the guide actually covers. Education is not a medical assessment, a recommendation to take a substance, or authorization to do so.</dd></div>
        <div><dt className="font-semibold text-stone-900">Integration conversations</dt><dd className="mt-1">Space to reflect on a psychedelic or other significant experience and consider what it means in everyday life. You do not need another psychedelic experience to seek this kind of support. Guides may use different approaches; ask how a session works.</dd></div>
        <div><dt className="font-semibold text-stone-900">Facilitation during an experience</dt><dd className="mt-1">This is a different service from a preparation or integration conversation. Requirements depend on the jurisdiction and activity. TFN is not a booking or referral service for substance administration, and a directory listing does not establish permission to provide it.</dd></div>
        <div><dt className="font-semibold text-stone-900">Clinical care</dt><dd className="mt-1">A facilitator or coach title is not evidence of a clinical license. If you need assessment or treatment, seek an appropriately licensed healthcare professional. Someone may hold more than one qualification; clarify which role they are acting in for the proposed session.</dd></div>
      </dl>
      <Link href="/resources/scope-of-practice" className={`${linkStyle} mt-3`}>Learn more about scope of practice</Link>
    </section>

    <section aria-labelledby="credentials-heading" className="rounded-2xl bg-stone-50 p-6 sm:p-8">
      <h2 id="credentials-heading" className="text-2xl font-medium text-stone-900">What does “licensed” or “certified” mean?</h2>
      <p className="mt-3 leading-relaxed text-stone-600">Ask who issued the credential, what it covers, whether it is current and how to check it independently. A training certificate, professional license and directory approval are different things. Do not assume that one substitutes for another.</p>
      <p className="mt-3 leading-relaxed text-stone-600">For example, Oregon has a specific psilocybin facilitator license described by the Oregon Health Authority. That is a jurisdiction-specific role, not a universal credential for everyone using the words “psychedelic facilitator.” This example is not a claim that TFN profiles hold that license.</p>
      <a href="https://www.oregon.gov/oha/ph/preventionwellness/pages/psilocybin-license-facilitator.aspx" className={`${linkStyle} mt-2`}>Read Oregon Health Authority’s facilitator-license explanation</a>
      <p className="mt-3 text-sm text-stone-600">TFN profile approval is administrative review, not independent verification of qualifications or a guarantee of safety or results.</p>
      <Link href="/about#profile-review" className={linkStyle}>What TFN profile review means</Link>
    </section>

    <section aria-labelledby="questions-heading">
      <h2 id="questions-heading" className="text-2xl font-medium text-stone-900">Questions to ask a prospective guide</h2>
      <ol className="mt-4 list-decimal space-y-3 pl-5 leading-relaxed text-stone-600">
        <li>What exact service would we agree to, and what is outside your role?</li>
        <li>What relevant training or license do you hold, and how can I check it?</li>
        <li>Can you provide this service where I live? A home city or online-session option does not establish client-location eligibility.</li>
        <li>What are the format, session length, total fee and cancellation terms?</li>
        <li>How do consent, confidentiality, declining an exercise and ending a session work?</li>
        <li>When would you refer someone to a different professional rather than continue?</li>
      </ol>
      <p className="mt-4 leading-relaxed text-stone-600">Keep diagnoses, medication lists, trauma details and substance-use history out of a first platform message. Ask how any necessary private intake is handled before sharing sensitive information. An inquiry does not book a session, charge you or guarantee a reply.</p>
      <Link href="/resources/questions-to-ask" className={`${linkStyle} mt-2`}>Use the full comparison checklist</Link>
    </section>

    <section aria-labelledby="red-flags-heading" className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6 sm:p-8">
      <h2 id="red-flags-heading" className="text-2xl font-medium text-stone-900">Red flags to watch for</h2>
      <p className="mt-3 leading-relaxed text-stone-600">No checklist can guarantee safety, but these are reasons to slow down or look elsewhere:</p>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-stone-600">
        <li>Promises of healing, cures or guaranteed results.</li>
        <li>Offers to supply or source a substance, or pressure to take one.</li>
        <li>Advice to stop or change prescribed medication, or to avoid your doctor.</li>
        <li>Pressure to pay, commit or share private details before you are ready.</li>
        <li>Vague answers about training, boundaries or what happens if something goes wrong.</li>
        <li>Requests for secrecy, or sexual or romantic contact.</li>
      </ul>
      <Link href="/resources/red-flags" className={`${linkStyle} mt-2`}>Read the full red-flags guide</Link>
    </section>

    <section aria-labelledby="faq-heading">
      <h2 id="faq-heading" className="text-2xl font-medium text-stone-900">Common questions</h2>
      <div className="mt-4 space-y-5">
        {PSYCHEDELIC_FACILITATOR_FAQ.map(item => <div key={item.q}>
          <h3 className="font-semibold text-stone-900">{item.q}</h3>
          <p className="mt-1 leading-relaxed text-stone-600">{item.a}</p>
        </div>)}
      </div>
      <div className="mt-3 flex flex-col items-start">
        <Link href="/resources/integration-support-cost" className={linkStyle}>How integration fees work</Link>
        <Link href="/resources/colorado-facilitator-license-check" className={linkStyle}>How to check a Colorado facilitator license</Link>
        <Link href="/resources/certificate-vs-license" className={linkStyle}>Certificate vs. license: what each one means</Link>
      </div>
    </section>

    <Suspense><IntegrationGuidePreview /></Suspense>

    <nav aria-label="Explore preparation and integration" className="flex flex-col items-start border-t border-stone-200 pt-5">
      <Link href="/integration-support" className={linkStyle}>Compare guides who list integration conversations</Link>
      <Link href="/resources/preparation-basics" className={linkStyle}>Prepare for a conversation with a guide</Link>
      <Link href="/facilitators" className={linkStyle}>Browse preparation, spiritual and somatic support profiles</Link>
    </nav>
    <p className="text-sm leading-relaxed text-stone-600">General educational information, not medical or legal advice. TFN is not an emergency service. For immediate danger, contact local emergency services rather than waiting for a directory reply.</p>
  </article>
}
