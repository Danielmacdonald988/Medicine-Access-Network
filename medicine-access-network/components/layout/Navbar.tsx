"use client";

import { useTranslation } from "@/components/i18n/TranslationProvider";

import Link from "next/link";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/constants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Logomark } from "@/components/icons/logomark";
import { Menu, X } from "lucide-react";
import styles from "./layout.module.css";
import { useRef, useState } from "react";
import { SavedGuidesLink } from "@/components/saved/SavedGuidesLink";

const navLinks = [
  { href: "/concierge", label: "AI concierge" },
  { href: "/facilitators", label: "Explore support" },
  { href: "/resources", label: "Safety library" },
  { href: "/about", label: "Our approach" },
];

const supplementalNavLinks = [{ href: "/integration-support", label: "Integration" }];

interface NavbarProps {
  user?: { full_name: string; email: string; role: string } | null;
}

export function Navbar({ user }: NavbarProps) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  const initials = user?.full_name
    ? user.full_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "??";

  return (
    <>
      <header
        className={styles.header}
        onKeyDown={(event) => {
          if (event.key === "Escape" && mobileOpen) {
            event.preventDefault();
            setMobileOpen(false);
            menuButton.current?.focus();
          }
        }}
      >
        <div className={`network-shell ${styles.headerInner}`}>
          {/* Logo */}
          <Link
            href="/"
            aria-label={t("{appName} home", { appName: APP_NAME })}
            className={styles.brand}
          >
            <Logomark className={styles.brandMark} />
            <span
              aria-hidden="true"
              className={styles.brandName}
            >
              the facilitator
              <br />
              <strong className="font-semibold">network</strong>
              <span className="text-[#829656]">.</span>
            </span>
          </Link>

          {/* Desktop nav */}
          <nav
            aria-label={t("Main navigation")}
            className="hidden items-center gap-4 xl:flex"
          >
            {navLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname.startsWith(href) ? "page" : undefined}
                className={`text-sm transition-colors hover:text-primary ${
                  pathname.startsWith(href)
                    ? "font-semibold text-primary"
                    : "text-foreground"
                }`}
              >
                {t(label)}
              </Link>
            ))}
            <SavedGuidesLink className="text-sm text-foreground hover:text-primary" />
          </nav>

          {/* Auth actions */}
          <div className="hidden items-center gap-2 xl:flex">
            <LanguageSelector />
            {user?.role === "facilitator" && (
              <Button variant="outline" className="h-11 bg-transparent" asChild>
                <Link href="/facilitator/edit">{t("Edit my profile")}</Link>
              </Button>
            )}
            {user ? (
              <DropdownMenu>
                {/* Base UI Trigger — renders a <button> directly, no asChild needed */}
                <DropdownMenuTrigger
                  aria-label={t("Account menu")}
                  className="relative flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-emerald-100 text-emerald-800 text-xs">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <div className="px-2 py-1.5">
                    <p className="text-sm font-medium">{user.full_name}</p>
                    <p className="text-xs text-stone-500">{user.email}</p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link href="/dashboard" />}>
                    {" "}
                    {t("Dashboard")}{" "}
                  </DropdownMenuItem>
                  {user.role === "admin" && (
                    <DropdownMenuItem render={<Link href="/admin" />}>
                      {" "}
                      {t("Admin")}{" "}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <form action="/api/auth/signout" method="post">
                    <DropdownMenuItem
                      nativeButton
                      render={<button type="submit" className="w-full" />}
                    >
                      {" "}
                      {t("Sign out")}{" "}
                    </DropdownMenuItem>
                  </form>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-foreground"
                  asChild
                >
                  <Link href="/login">{t("Sign in")}</Link>
                </Button>
                <Button
                  variant="outline"
                  className="h-11 rounded-full border-[#163d30] bg-[#163d30] px-5 text-white hover:bg-[#254f3e] hover:text-white"
                  asChild
                >
                  <Link href="/signup">
                    {t("List your practice")}{" "}
                  </Link>
                </Button>
              </>
            )}
          </div>

          <div className={styles.mobileActions}>
            {!user && (
              <Link href="/concierge" className={styles.mobileExplore}>
                {t("AI concierge")}
              </Link>
            )}
          {/* Mobile menu toggle */}
          <button
            ref={menuButton}
            type="button"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring xl:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={t(mobileOpen ? "Close menu" : "Open menu")}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
          </div>
        </div>

        {/* Mobile nav */}
        {mobileOpen && (
          <div
            id="mobile-navigation"
            className="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-border bg-background py-4 xl:hidden"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a"))
                setMobileOpen(false);
            }}
          >
            <div className="network-shell">
              <nav
                aria-label={t("Mobile navigation")}
                className="flex flex-col gap-1"
              >
                <div className="pb-3">
                  <LanguageSelector />
                </div>
                {[...navLinks, ...supplementalNavLinks].map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={
                      pathname.startsWith(href) ? "page" : undefined
                    }
                    className="flex min-h-11 items-center text-sm font-medium text-foreground"
                    onClick={() => setMobileOpen(false)}
                  >
                    {t(label)}
                  </Link>
                ))}
                <SavedGuidesLink className="flex min-h-11 items-center text-sm font-medium text-foreground" />
                {user ? (
                  <>
                    <Link
                      href="/dashboard"
                      className="flex min-h-11 items-center text-sm font-medium text-stone-700"
                    >
                      {" "}
                      {t("Dashboard")}{" "}
                    </Link>
                    {user.role === "facilitator" && (
                      <Link
                        href="/facilitator/edit"
                        className="flex min-h-11 items-center text-sm font-semibold text-emerald-800"
                      >
                        {" "}
                        {t("Edit my profile")}{" "}
                      </Link>
                    )}
                    {user.role === "admin" && (
                      <Link
                        href="/admin"
                        className="flex min-h-11 items-center text-sm font-medium text-foreground"
                      >
                        {" "}
                        {t("Admin")}{" "}
                      </Link>
                    )}
                    <form action="/api/auth/signout" method="post">
                      <button
                        type="submit"
                        className="flex min-h-11 items-center text-sm font-medium text-stone-600"
                      >
                        {" "}
                        {t("Sign out")}{" "}
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="flex flex-col gap-2 pt-2">
                    <Button
                      variant="outline"
                      className="h-11 bg-transparent"
                      asChild
                    >
                      <Link href="/login">{t("Facilitator sign in")}</Link>
                    </Button>
                    <Button className="h-11" asChild>
                      <Link href="/signup">
                        {t("List your practice")}
                      </Link>
                    </Button>
                  </div>
                )}
              </nav>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
