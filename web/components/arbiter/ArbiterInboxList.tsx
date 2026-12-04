"use client";

import { useLocale, useTranslations } from "next-intl";
import type { InboxStatusFilter } from "@/components/arbiter/ArbiterInbox";
import {
  formatRelative,
  Icon,
  Initials,
  StatusDot,
} from "@/components/arbiter/arbiter-inbox-ui";
import type { Locale } from "@/i18n/config";
import { toIntlLocale } from "@/i18n/intl-locale";
import {
  ARBITER_INBOX_HISTORY_LIMIT,
  type ArbiterInboxRequest,
  type ArbiterInboxStatus,
} from "@/lib/competition/arbiter-inbox-types";

type Props = {
  requests: ArbiterInboxRequest[];
  counts: Record<ArbiterInboxStatus, number>;
  historyTruncated: boolean;
  statusFilter: InboxStatusFilter;
  onStatusFilterChange: (value: InboxStatusFilter) => void;
  search: string;
  onSearchChange: (value: string) => void;
  onlyMine: boolean;
  /** Omitted when no request is assigned to the caller. */
  onOnlyMineChange?: (value: boolean) => void;
  selectedId: string | null;
  onSelect: (requestId: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
};

export function ArbiterInboxList({
  requests,
  counts,
  historyTruncated,
  statusFilter,
  onStatusFilterChange,
  search,
  onSearchChange,
  onlyMine,
  onOnlyMineChange,
  selectedId,
  onSelect,
  refreshing,
  onRefresh,
}: Props) {
  const t = useTranslations("arbiter");
  const intlLocale = toIntlLocale(useLocale() as Locale);

  const tabs: { value: InboxStatusFilter; label: string; count?: number }[] = [
    { value: "open", label: t("filterOpen"), count: counts.open },
    { value: "resolved", label: t("filterResolved"), count: counts.resolved },
    { value: "cancelled", label: t("filterCancelled"), count: counts.cancelled },
    { value: "all", label: t("filterAll") },
  ];

  const emptyText = search.trim()
    ? t("noneForSearch")
    : statusFilter === "open"
      ? t("emptyOpen")
      : t("none");

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
      <div className="space-y-3 border-b border-zinc-100 bg-zinc-50/60 p-3">
        <div
          className="flex gap-1 overflow-x-auto rounded-lg bg-zinc-200/60 p-1 [scrollbar-width:none]"
          role="tablist"
          aria-label={t("filterLabel")}
        >
          {tabs.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusFilterChange(tab.value)}
                className={`flex flex-auto shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count != null && tab.count > 0 ? (
                  <span
                    className={`rounded-full px-1.5 text-[11px] leading-5 tabular-nums ${
                      active && tab.value === "open"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-zinc-200/80 text-zinc-700"
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex-1">
            <span className="sr-only">{t("searchPlaceholder")}</span>
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="input h-9 py-1.5 pl-9 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-600 shadow-sm hover:border-emerald-600 hover:text-emerald-800 disabled:opacity-60"
            aria-label={t("refresh")}
            title={t("refresh")}
          >
            <Icon
              name="refresh"
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
        </div>

        {onOnlyMineChange ? (
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => onOnlyMineChange(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 accent-emerald-700"
            />
            {t("assignedToMe")}
          </label>
        ) : null}
      </div>

      {requests.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <Icon name={search.trim() ? "search" : "check"} className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm text-zinc-600">{emptyText}</p>
        </div>
      ) : (
        <ul
          className="divide-y divide-zinc-100 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto"
          aria-label={t("requestsListLabel")}
        >
          {requests.map((r) => {
            const m = r.match;
            const active = r.id === selectedId;
            const assignee = r.assigned_arbiter_email;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => onSelect(r.id)}
                  aria-current={active ? "true" : undefined}
                  className={`relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                    active ? "bg-emerald-50" : "hover:bg-zinc-50"
                  }`}
                >
                  {active ? (
                    <span
                      className="absolute inset-y-0 left-0 w-1 bg-emerald-600"
                      aria-hidden
                    />
                  ) : null}
                  <span className="mt-1.5">
                    <StatusDot status={r.status} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      {m ? (
                        <span className="shrink-0 text-xs font-semibold text-zinc-500">
                          {t("roundShort", { round: m.round })}
                        </span>
                      ) : null}
                      <span className="truncate text-sm font-medium text-zinc-900">
                        {m
                          ? t("matchTeams", {
                              homeTeam: m.home_team?.name ?? "?",
                              awayTeam: m.away_team?.name ?? "?",
                            })
                          : t("matchFallback")}
                      </span>
                    </span>
                    <span className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                      <span className="truncate">
                        {r.requester?.name ?? t("submittedByUnknown")}
                      </span>
                      {r.attachments.length > 0 ? (
                        <span
                          className="inline-flex shrink-0 items-center gap-0.5"
                          title={t("attachmentCount", {
                            count: r.attachments.length,
                          })}
                        >
                          <Icon name="paperclip" className="h-3 w-3" />
                          {r.attachments.length}
                        </span>
                      ) : null}
                      {r.status === "open" && !assignee ? (
                        <span className="shrink-0 rounded bg-amber-50 px-1.5 py-px text-[11px] font-medium text-amber-800">
                          {t("statusUnassigned")}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    <time
                      dateTime={r.created_at}
                      className="text-xs text-zinc-500"
                      suppressHydrationWarning
                    >
                      {formatRelative(r.created_at, intlLocale)}
                    </time>
                    {assignee ? (
                      <span title={t("assignedTo", { email: assignee })}>
                        <Initials label={assignee} />
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {historyTruncated && statusFilter !== "open" ? (
        <p className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-500">
          {t("historyTruncated", { limit: ARBITER_INBOX_HISTORY_LIMIT })}
        </p>
      ) : null}
    </div>
  );
}
