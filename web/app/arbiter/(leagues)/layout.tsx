import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArbiterNav } from "@/components/arbiter/ArbiterNav";
import { getLeagueInboxAccess } from "./inbox-access";

/**
 * Shared shell for the league inboxes. Lives above [kind], so switching
 * between competition tabs keeps the header and only reloads the inbox.
 * Header mirrors the Eredivisie page (page-container) so it never shifts.
 */
export default async function LeagueInboxLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { access } = await getLeagueInboxAccess();
  if (access.nav.kinds.length === 0) {
    if (access.nav.href) redirect(access.nav.href);
    redirect("/?error=forbidden");
  }

  const t = await getTranslations("arbiter");

  return (
    <main className="flex w-full flex-1 flex-col pb-8">
      <div className="page-container flex-none pb-0">
        <ArbiterNav kinds={access.nav.kinds} showHonor={access.nav.showHonor} />
        <h1 className="mt-4 text-2xl font-semibold text-zinc-900">
          {t("pageTitle")}
        </h1>
        <p className="mt-2 text-sm text-zinc-600">{t("pageDescription")}</p>
      </div>
      <div className="mx-auto mt-6 w-full max-w-6xl px-3 sm:px-4">
        {children}
      </div>
    </main>
  );
}
