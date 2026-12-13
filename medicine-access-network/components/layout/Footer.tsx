import { getTranslation } from "@/lib/i18n/server";
import Link from "next/link";
import { Logomark } from "@/components/icons/logomark";
import styles from "./layout.module.css";
import { APP_NAME, SAFETY_DISCLAIMER } from "@/lib/constants";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";

const footerLinks = {
  "Explore the network": [
    { href: "/facilitators", label: "Explore support" },
    { href: "/integration-support", label: "Find integration support" },
    { href: "/saved", label: "Saved guides" },
    { href: "/#how-it-works", label: "How it works" },
    { href: "/signup", label: "List your practice" },
  ],
  "Safety library": [
    { href: "/resources", label: "Browse resources" },
    { href: "/resources/preparation-basics", label: "Preparation" },
    { href: "/resources/integration-basics", label: "Integration" },
    { href: "/psychedelic-facilitator", label: "What is a psychedelic facilitator?" },
    { href: "/resources/red-flags", label: "Red flags" },
    { href: "/resources/emergency", label: "Urgent support" },
  ],
  "About & help": [
    { href: "/about", label: "About & profile review" },
    { href: "/contact", label: "Contact & report a concern" },
    { href: "/privacy", label: "Privacy Policy" },
    { href: "/consumer-health-privacy", label: "Consumer Health Data Privacy" },
    { href: "/terms", label: "Terms of Use" },
    { href: "/provider-agreement", label: "Provider Agreement" },
    { href: "/review-standards", label: "Review standards" },
    { href: "/resources/questions-to-ask", label: "Choosing a guide" },
  ],
};

export async function Footer() {
  const { t } = await getTranslation();
  return (
    <footer className={styles.footer}>
      <div className="network-shell">
        <div className={styles.footerInvitation}>
          <h2>{t("A little more connection.")}<br /><span>{t("A world of possibility.")}</span></h2>
          <Link href="/facilitators" className={styles.footerExplore}>{t("Explore support")}</Link>
        </div>
        <div className={styles.footerGrid}>
          <div className={styles.footerBrand}>
            <Link href="/" aria-label={t("{appName} home", { appName: APP_NAME })} className={styles.brand}>
              <Logomark className="size-11" />
              <span aria-hidden="true" className={styles.brandName}>
                the facilitator<br /><strong className="font-semibold">network</strong><span className={styles.lime}>.</span>
              </span>
            </Link>
            <p>{t("Find support for preparation, integration, and the path in between.")}</p>
          </div>
          {Object.entries(footerLinks).map(([heading, links]) => (
            <div key={heading}>
              <h3 className={styles.footerHeading}>{t(heading)}</h3>
              <ul className={styles.footerLinks}>
                {links.map(({ href, label }) => (
                  <li key={href}><Link href={href}>{t(label)}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className={styles.footerMeta}>
          <LanguageSelector />
          <Link href="/about#site-analytics">{t("Site analytics")}</Link>
          <p>{t("© {year} {appName}. All rights reserved.", { year: new Date().getFullYear(), appName: APP_NAME })}</p>
          <Link href="/contact">{t("Questions? Get in touch")}</Link>
        </div>
        <p className={styles.disclaimer}>{t(SAFETY_DISCLAIMER)}</p>
      </div>
    </footer>
  );
}
