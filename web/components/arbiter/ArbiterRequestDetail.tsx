"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  ArbiterResolvePanel,
  type ResolveDraft,
} from "@/components/arbiter/ArbiterResolvePanel";
import {
  Icon,
  Initials,
  Section,
  StatusBadge,
} from "@/components/arbiter/arbiter-inbox-ui";
import type { Locale } from "@/i18n/config";
import { toIntlLocale } from "@/i18n/intl-locale";
import type {
  ArbiterInboxRequest,
  AssignableArbiter,
} from "@/lib/competition/arbiter-inbox-types";
import { useTranslateApiError } from "@/lib/i18n/translate-api-error";
import { formatBrussels } from "@/lib/time/brussels";

type AttachmentKind = "pdf" | "image" | "file";

function attachmentKind(storagePath: string): AttachmentKind {
  const ext = storagePath.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (["jpg", "jpeg", "png", "gif", "webp", "heic", "heif"].includes(ext)) {
    return "image";
  }
  return "file";
}

type Props = {
  request: ArbiterInboxRequest;
  canAssign: boolean;
  canCancel: boolean;
  assignableArbiters: AssignableArbiter[];
  draft: ResolveDraft;
  onDraftChange: (patch: Partial<ResolveDraft>) => void;
  onDraftClear: () => void;
  onBack: () => void;
  onMutated: (
    message: string,
    optimistic?: Partial<ArbiterInboxRequest>,
  ) => Promise<void>;
  onError: (message: string) => void;
};

export function ArbiterRequestDetail({
  request: r,
  canAssign,
  canCancel,
  assignableArbiters,
  draft,
  onDraftChange,
  onDraftClear,
  onBack,
  onMutated,
  onError,
}: Props) {
  const t = useTranslations("arbiter");
  const translateApiError = useTranslateApiError();
  const intlLocale = toIntlLocale(useLocale() as Locale);
  const [assignTo, setAssignTo] = useState(r.assigned_arbiter_id ?? "");
  const [assigning, setAssigning] = useState(false);

  const m = r.match;
  const isOpen = r.status === "open";
  const statusLabel =
    r.status === "resolved"
      ? t("statusResolved")
      : r.status === "cancelled"
        ? t("statusCancelled")
        : t("statusOpen");
  const attachments = r.attachments.filter((a) => a.signed_url);
  const phones = [
    r.requester?.phone
      ? { label: t("requesterPhone"), value: r.requester.phone }
      : null,
    r.requester?.mobile_phone
      ? { label: t("requesterMobilePhone"), value: r.requester.mobile_phone }
      : null,
  ].filter((p): p is { label: string; value: string } => p != null);

  async function assign() {
    if (!assignTo) return;
    setAssigning(true);
    try {
      const res = await fetch(`/api/arbiter/requests/${r.id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arbiter_user_id: assignTo }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(
          body.error ? translateApiError(body.error) : t("assignFailed"),
        );
      }
      await onMutated(t("assignedSuccess"), {
        assigned_arbiter_id: assignTo,
        assigned_arbiter_email:
          assignableArbiters.find((a) => a.userId === assignTo)?.email ?? null,
      });
    } catch (e) {
      onError(e instanceof Error ? e.message : t("assignFailed"));
    } finally {
      setAssigning(false);
    }
  }

  return (
    <article className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
      <header className="px-5 pt-4 pb-5 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 mb-3 inline-flex items-center gap-1 rounded px-1 py-0.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 lg:hidden"
        >
          <Icon name="back" className="h-4 w-4" />
          {t("backToInbox")}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={r.status} label={statusLabel} />
          {m ? (
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("round", { round: m.round })}
            </span>
          ) : null}
        </div>
        <h2 className="mt-2 text-xl font-semibold tracking-tight text-zinc-900">
          {m
            ? t("matchTeams", {
                homeTeam: m.home_team?.name ?? "?",
                awayTeam: m.away_team?.name ?? "?",
              })
            : t("matchFallback")}
        </h2>
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-zinc-500">
          {m?.datetime ? (
            <div>
              <dt className="sr-only">{t("matchDateLabel")}</dt>
              <dd>{t("matchDatetime", { datetime: formatBrussels(m.datetime, intlLocale) })}</dd>
            </div>
          ) : null}
          <div>
            <dt className="sr-only">{t("submittedLabel")}</dt>
            <dd>{t("submitted", { datetime: formatBrussels(r.created_at, intlLocale) })}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href={`/matches/${r.match_id}`}
            className="btn-secondary gap-1.5 px-3 py-1.5"
          >
            {t("openMatch")}
            <Icon name="external" className="h-3.5 w-3.5" />
          </Link>
          {r.ruling_signed_url ? (
            <a
              href={r.ruling_signed_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary gap-1.5 px-3 py-1.5"
            >
              <Icon name="file" className="h-3.5 w-3.5" />
              {t("viewPublishedRuling")}
            </a>
          ) : null}
        </div>
      </header>

      <Section title={t("sectionSubmitter")}>
        {r.requester ? (
          <div className="flex items-start gap-3">
            <Initials label={r.requester.name} size="md" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-zinc-900">{r.requester.name}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {r.requester.email ? (
                  <a
                    href={`mailto:${r.requester.email}`}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-zinc-200 px-3 py-1 text-sm text-zinc-700 hover:border-emerald-600 hover:text-emerald-900"
                    title={t("requesterEmail")}
                  >
                    <Icon name="mail" className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{r.requester.email}</span>
                  </a>
                ) : null}
                {phones.map((p) => (
                  <a
                    key={p.label}
                    href={`tel:${p.value}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-3 py-1 text-sm text-zinc-700 hover:border-emerald-600 hover:text-emerald-900"
                    title={p.label}
                  >
                    <Icon name="phone" className="h-3.5 w-3.5" />
                    {p.value}
                  </a>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-500">{t("submittedByUnknown")}</p>
        )}
      </Section>

      <Section title={t("descriptionLabel")}>
        {r.description?.trim() ? (
          <p className="whitespace-pre-wrap rounded-lg bg-zinc-50 px-4 py-3 text-sm leading-relaxed text-zinc-800">
            {r.description}
          </p>
        ) : (
          <p className="text-sm italic text-zinc-500">{t("noDescription")}</p>
        )}
      </Section>

      <Section
        title={
          attachments.length > 0
            ? t("attachmentCount", { count: attachments.length })
            : t("sectionAttachments")
        }
      >
        {attachments.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {attachments.map((att, index) => {
              const kind = attachmentKind(att.storage_path);
              const label = t("viewAttachmentN", { n: index + 1 });
              return (
                <li key={`${att.storage_path}-${att.sort_order}`}>
                  <a
                    href={att.signed_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 transition-all hover:border-emerald-600 hover:shadow-md"
                  >
                    {kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={att.signed_url!}
                        alt={label}
                        loading="lazy"
                        className="aspect-[4/3] w-full bg-white object-cover"
                      />
                    ) : (
                      <span className="flex aspect-[4/3] flex-col items-center justify-center gap-1 bg-white text-zinc-500">
                        <Icon name="file" className="h-8 w-8" />
                        <span className="text-xs font-semibold uppercase">
                          {kind === "pdf" ? t("attachmentPdf") : t("attachmentFile")}
                        </span>
                      </span>
                    )}
                    <span className="flex items-center justify-between gap-2 border-t border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 group-hover:text-emerald-900">
                      <span className="truncate">{label}</span>
                      <Icon name="external" className="h-3 w-3 shrink-0" />
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">{t("noAttachment")}</p>
        )}
      </Section>

      <Section title={t("sectionAssignment")}>
        {isOpen && canAssign ? (
          <div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="flex-1">
                <span className="sr-only">{t("assignSelect")}</span>
                <select
                  className="input h-10 py-2 text-sm"
                  value={assignTo}
                  onChange={(e) => setAssignTo(e.target.value)}
                  disabled={assigning}
                >
                  <option value="">{t("assignSelect")}</option>
                  {assignableArbiters.map((arb) => (
                    <option key={arb.userId} value={arb.userId}>
                      {arb.email ?? arb.userId}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn-primary h-10"
                disabled={
                  assigning || !assignTo || assignTo === r.assigned_arbiter_id
                }
                onClick={() => void assign()}
              >
                {assigning
                  ? t("assigning")
                  : r.assigned_arbiter_id
                    ? t("reassignButton")
                    : t("assignButton")}
              </button>
            </div>
            <p className="mt-2 text-xs text-zinc-500">{t("assignHint")}</p>
          </div>
        ) : r.assigned_arbiter_email ? (
          <div className="flex items-center gap-2 text-sm text-zinc-800">
            <Initials label={r.assigned_arbiter_email} />
            {r.assigned_arbiter_email}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">{t("unassigned")}</p>
        )}
      </Section>

      {isOpen ? (
        <Section title={t("resolveTitle")}>
          <ArbiterResolvePanel
            request={r}
            draft={draft}
            onDraftChange={onDraftChange}
            onDraftClear={onDraftClear}
            canCancel={canCancel}
            onMutated={onMutated}
            onError={onError}
          />
        </Section>
      ) : null}
    </article>
  );
}
