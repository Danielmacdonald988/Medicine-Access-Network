import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Compass, MessageCircle, Bookmark, BookOpen, Sprout, Globe2 } from "lucide-react";
import { organizationStructuredData, serializeStructuredData } from "@/lib/organization-identity";
import { getTranslation } from "@/lib/i18n/server";
import { APP_NAME, APP_TAGLINE, SITE_URL } from "@/lib/constants";
import { HomeSearch } from "@/components/search/HomeSearch";
import { SupportFinder } from "@/components/search/SupportFinder";
import { FacilitatorCard } from "@/components/cards/FacilitatorCard";
import { createServerSupabaseClient } from "@/lib/supabaseServer";
import { buildFacilitatorQuery, parseFacilitatorFilters, type DirectorySearchParams } from "@/lib/facilitator-search";
import type { FacilitatorSearchResult } from "@/lib/types";
import FacilitatorsPage from "./facilitators/page";
import styles from "./home.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  const title = t("Psychedelic Integration & Preparation Support — {appName}", { appName: APP_NAME });
  const description = t(APP_TAGLINE);
  return { title, description, alternates: { canonical: "/" }, verification: { google: "v9FuoQDypePAUZLaeVm9PGDbSc4yNFBitg9S_aIYM0I" }, openGraph: { title, description, url: SITE_URL } };
}

const steps = [
  { icon: Compass, title: "Find your starting point", body: "Explore preparation, integration, and related support. You don’t need to have it all figured out.", href: "/integration-support", action: "Explore integration support" },
  { icon: Bookmark, title: "Get to know the person", body: "Read their approach, compare services and fees, and save the guides you’d like to come back to.", href: "/resources/questions-to-ask", action: "Questions worth asking" },
  { icon: MessageCircle, title: "Start a conversation", body: "Reach out directly. Talk about fit, boundaries, and what you need before deciding on a next step.", href: "/facilitators", action: "Meet the guides" },
];
const resources = [
  { category: "A good first conversation", title: "The questions worth asking.", body: "Training, boundaries, screening, and what support actually looks like.", href: "/resources/questions-to-ask" },
  { category: "Make an informed choice", title: "Know the red flags.", body: "Recognize pressure, unrealistic promises, and unclear boundaries.", href: "/resources/red-flags" },
  { category: "After the experience", title: "Make space for integration.", body: "Explore reflection, everyday practices, and different forms of support.", href: "/resources/integration-basics" },
];
const faqs = [
  ["Do I need to know exactly what I’m looking for?", "No. Start with the safety library or browse profiles. Take time to learn about different practices before reaching out. You do not need an account to explore or contact a guide."],
  ["What does profile review mean?", "Profiles require admin approval before publication. This is an administrative review, not independent verification of qualifications or a guarantee of safety. Ask about relevant training and check any claimed license with its issuing body."],
  ["Does reaching out book or charge me?", "No. An inquiry starts a conversation about fit. It does not confirm a session, and there is no fee to send one. Agree on the service, cost, and cancellation terms directly with the facilitator."],
  ["What should I share in a first message?", "A brief introduction, the support you want, and your preferred format are enough. Leave out diagnoses, medications, trauma details, and other sensitive information. Discuss necessary screening directly with an appropriately qualified professional."],
  ["Can I find or buy substances here?", "No. This platform is for legal support services, including education, preparation, and integration. It does not sell, source, or coordinate access to controlled substances."],
];

async function LatestGuides() {
  const { t } = await getTranslation();
  let guides: FacilitatorSearchResult[] = [];
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await buildFacilitatorQuery(supabase, parseFacilitatorFilters(new URLSearchParams()), { limit: 3, offset: 0 });
    if (error) throw error;
    guides = (data ?? []) as unknown as FacilitatorSearchResult[];
  } catch {
    return <div className={styles.guideFallback}><p>{t("Guide profiles are temporarily unavailable.")}</p><Link href="/facilitators">{t("Try the directory")}</Link></div>;
  }
  if (!guides.length) return <div className={styles.guideFallback}>{t("New guides appear after their applications are reviewed.")}</div>;
  return <div className={styles.guideGrid}>{guides.map(facilitator => <FacilitatorCard key={facilitator.id} facilitator={facilitator} returnTo="/facilitators" />)}</div>;
}

export default async function Home({ searchParams }: { searchParams: Promise<DirectorySearchParams> }) {
  const { t } = await getTranslation();
  const params = await searchParams;
  // Preserve shared directory URLs from the previous homepage.
  const directoryKeys = ["q", "location", "modality", "remote", "donation", "min_exp", "sort", "page"];
  if (directoryKeys.some(key => params[key])) return <FacilitatorsPage searchParams={Promise.resolve(params)} />;
  return (
    <div className={styles.home}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(organizationStructuredData()) }} />
      <section className={styles.hero} aria-labelledby="home-heading">
        <div className={styles.heroLandscape} aria-hidden="true">
          <Image src="/forest-path-hero.webp" alt="" fill sizes="(max-width: 760px) 100vw, 70vw" preload className={styles.heroImage} />
        </div>
        <div className={styles.heroVeil} aria-hidden="true" />
        <div className={`network-shell ${styles.heroInner}`}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}><Sprout size={17} aria-hidden="true" />{t("Human connection. Your own path.")}</p>
            <h1 id="home-heading">{t("Find your people.")}<br /><em>{t("Find your way.")}</em></h1>
            <p className={styles.heroDescription}>{t("Meaningful experiences deserve thoughtful support. Discover people who can meet you where you are — in preparation, integration, and everyday life.")}</p>
            <div className={styles.heroActions}>
              <Link href="/facilitators" className={styles.primaryButton}>{t("Explore the guides")}</Link>
              <Link href="#find-your-start" className={styles.ghostButton}>{t("Help me get started")}</Link>
            </div>
            <p className={styles.heroNote}>{t("A directory for adults. Free to explore. No account needed.")}</p>
          </div>
          <div className={styles.imageCaption} aria-hidden="true"><span>{t("Space to explore.")}</span><span>{t("People to connect with.")}</span></div>
          <HomeSearch />
        </div>
      </section>

      <div className={styles.principles}>
        <div className="network-shell"><span><Compass size={18} aria-hidden="true" />{t("Explore at your own pace")}</span><span><MessageCircle size={18} aria-hidden="true" />{t("Connect directly with guides")}</span><span><Globe2 size={18} aria-hidden="true" />{t("Discover online & local support")}</span></div>
      </div>

      <section id="find-your-start" className={`network-shell ${styles.finderSection}`} aria-labelledby="finder-heading">
        <div className={styles.finderIntro}>
          <p className={styles.eyebrow}>{t("A little direction")}</p>
          <h2 id="finder-heading">{t("Where are you")}<br /><em>{t("right now?")}</em></h2>
          <p>{t("There’s more than one way forward. Start with what brings you here, and explore the people who offer that kind of support.")}</p>
          <Link href="/resources" className={styles.textLink}>{t("I’d like to learn first")}</Link>
        </div>
        <SupportFinder />
      </section>

      <section className={styles.guidesSection} aria-labelledby="guides-heading">
        <div className="network-shell">
          <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{t("The people behind the practice")}</p><h2 id="guides-heading">{t("A connection starts")}<br /><em>{t("with a person.")}</em></h2></div><div className={styles.headingAside}><p>{t("Different perspectives. Individual approaches. Get to know the people in the network.")}</p><Link href="/facilitators" className={styles.outlineButton}>{t("Explore all guides")}</Link></div></div>
          <Suspense fallback={<div className={styles.guideGrid} aria-label={t("Loading guides")} role="status">{[0,1,2].map(i => <div key={i} className={styles.guideSkeleton} />)}</div>}><LatestGuides /></Suspense>
          <p className={styles.directoryNote}>{t("Newest profiles shown first. Profiles are self-reported; publication review is not credential verification or a recommendation.")} <Link href="/about">{t("How profile review works")}</Link></p>
        </div>
      </section>

      <section id="how-it-works" className={`network-shell ${styles.howSection}`} aria-labelledby="process-heading">
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{t("On your terms")}</p><h2 id="process-heading">{t("Less searching.")}<br /><em>{t("More connecting.")}</em></h2></div><p className={styles.headingAside}>{t("No pressure to book. No single right path. Just a clearer way to take your next step.")}</p></div>
        <div className={styles.steps}>{steps.map(({icon: Icon, title, body, href, action}) => <article key={title}><Icon size={28} strokeWidth={1.4} aria-hidden="true" /><h3>{t(title)}</h3><p>{t(body)}</p><Link href={href} className={styles.textLink}>{t(action)}</Link></article>)}</div>
      </section>

      <section className={`network-shell ${styles.resourcesSection}`} aria-labelledby="resources-heading">
        <div className={styles.resourceFeature}><BookOpen size={30} strokeWidth={1.3} aria-hidden="true" /><p className={styles.eyebrow}>{t("The resource library")}</p><h2 id="resources-heading">{t("Curiosity, meet")}<br /><em>{t("clarity.")}</em></h2><p>{t("A little knowledge can change the questions you ask. Explore practical guides before you choose your support.")}</p><Link href="/resources" className={styles.primaryButton}>{t("Open the library")}</Link><div className={styles.resourceRings} aria-hidden="true" /></div>
        <div className={styles.resourceList}>{resources.map(resource => <Link href={resource.href} className={styles.resourceItem} key={resource.href}><span className={styles.eyebrow}>{t(resource.category)}</span><h3>{t(resource.title)}</h3><p>{t(resource.body)}</p><span className={styles.readLabel}>{t("Read the guide")}</span></Link>)}</div>
      </section>

      <section className={`network-shell ${styles.faq}`} aria-labelledby="questions-heading"><div><p className={styles.eyebrow}>{t("A little more clarity")}</p><h2 id="questions-heading">{t("Good questions.")}<br /><em>{t("Clear answers.")}</em></h2><Link href="/contact" className={styles.textLink}>{t("Contact us")}</Link></div><div>{faqs.map(([question,answer]) => <details key={question}><summary>{t(question)}</summary><p>{t(answer)}</p></details>)}</div></section>

      <section className={styles.closing} aria-labelledby="closing-heading"><div className="network-shell"><Sprout size={34} strokeWidth={1.3} aria-hidden="true" /><p className={styles.eyebrow}>{t("Whenever you’re ready")}</p><h2 id="closing-heading">{t("Your next chapter.")}<br /><em>{t("Your kind of support.")}</em></h2><Link href="/facilitators" className={styles.darkButton}>{t("Find your connection")}</Link><p>{t("Offering preparation or integration support?")} <Link href="/signup">{t("List your practice")}</Link></p></div></section>
    </div>
  );
}
