import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { ConciergeExperience } from "@/components/concierge/ConciergeExperience";
import { getTranslation } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return {
    title: t("AI concierge — Explore your support options"),
    description: t("Explore public facilitator profiles and TFN resources with an AI assistant. Compare support options, prepare questions, and draft an introduction you control."),
    alternates: { canonical: "/concierge" },
  };
}

export default async function ConciergePage() {
  const { t } = await getTranslation();
  return (
    <div className="bg-[#f4f7f0] pb-16">
      <section className="border-b border-[#163d301a] bg-[#163d30] py-12 text-white sm:py-16" aria-labelledby="concierge-page-heading">
        <div className="network-shell">
          <p className="mb-5 flex items-center gap-2 text-sm font-medium uppercase tracking-[.14em] text-[#d9f6a4]"><Sparkles size={18} aria-hidden="true" />{t("AI concierge")}</p>
          <h1 id="concierge-page-heading" className="max-w-3xl text-4xl font-medium leading-[1.08] tracking-[-.05em] sm:text-6xl">{t("A clearer way to find your people.")}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#d4e1d7]">{t("Explore support in your own words. Compare public profiles, ask better questions, and prepare a first message — with you in control of the next step.")}</p>
          <Link href="/facilitators" className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-[#d9f6a4] underline underline-offset-4">{t("Prefer to browse? Explore all guides")}</Link>
        </div>
      </section>
      <section className="network-shell pt-8 sm:pt-12" aria-label={t("AI support discovery")}>
        <ConciergeExperience />
        <div className="mt-8 grid gap-6 border-t border-[#163d3026] pt-6 text-sm leading-6 text-[#4b6256] md:grid-cols-2">
          <p>{t("AI can make mistakes. It helps you explore self-reported profiles and educational resources; it does not verify credentials, assess medical suitability, or provide medical advice.")}</p>
          <div>
            <p>{t("Drafts stay drafts. The concierge does not send messages to guides or book sessions. Review any suggested introduction before choosing to contact someone yourself.")}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              <Link href="/privacy" className="underline underline-offset-4">{t("Privacy Policy")}</Link>
              <Link href="/consumer-health-privacy" className="underline underline-offset-4">{t("Consumer Health Data Privacy")}</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
