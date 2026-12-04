"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArbiterInboxList } from "@/components/arbiter/ArbiterInboxList";
import { ArbiterRequestDetail } from "@/components/arbiter/ArbiterRequestDetail";
import {
  emptyResolveDraft,
  type ResolveDraft,
} from "@/components/arbiter/ArbiterResolvePanel";
import { Icon } from "@/components/arbiter/arbiter-inbox-ui";
import type { CompetitionKindCode } from "@/lib/auth/competition-scope";
import type {
  ArbiterInboxData,
  ArbiterInboxRequest,
} from "@/lib/competition/arbiter-inbox-types";
import { useTranslateApiError } from "@/lib/i18n/translate-api-error";

export type InboxStatusFilter = "open" | "resolved" | "cancelled" | "all";

export type InboxNotice = { tone: "success" | "error"; text: string };

const SELECTED_PARAM = "r";

function matchesSearch(request: ArbiterInboxRequest, query: string): boolean {
  if (!query) return true;
  const m = request.match;
  const haystack = [
    m?.home_team?.name,
    m?.away_team?.name,
    m ? `r${m.round}` : null,
    m ? String(m.round) : null,
    request.requester?.name,
    request.requester?.email,
    request.assigned_arbiter_email,
    request.description,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((part) => haystack.includes(part));
}

export function ArbiterInbox({
  kind,
  initialData,
  currentUserId,
  canCancelRequests = false,
}: {
  kind: CompetitionKindCode;
  initialData: ArbiterInboxData;
  currentUserId: string;
  canCancelRequests?: boolean;
}) {
  const t = useTranslations("arbiter");
  const translateApiError = useTranslateApiError();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get(SELECTED_PARAM);

  const [data, setData] = useState(initialData);
  const [statusFilter, setStatusFilter] = useState<InboxStatusFilter>("open");
  const [search, setSearch] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<InboxNotice | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ResolveDraft>>({});
  const pushedSelection = useRef(false);

  useEffect(() => {
    if (notice?.tone !== "success") return;
    const id = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const refresh = useCallback(async (): Promise<boolean> => {
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/arbiter/requests?kind=${encodeURIComponent(kind)}`,
        { cache: "no-store" },
      );
      const body = await res.json();
      if (!res.ok) {
        setNotice({
          tone: "error",
          text: (body.error ? translateApiError(body.error) : t("loadFailed")),
        });
        return false;
      }
      setData(body as ArbiterInboxData);
      return true;
    } catch {
      setNotice({ tone: "error", text: t("loadFailed") });
      return false;
    } finally {
      setRefreshing(false);
    }
  }, [kind, t, translateApiError]);

  const select = useCallback(
    (requestId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (requestId) params.set(SELECTED_PARAM, requestId);
      else params.delete(SELECTED_PARAM);
      const qs = params.toString();
      const url = qs ? `?${qs}` : window.location.pathname;
      if (requestId && !selectedId) {
        pushedSelection.current = true;
        window.history.pushState(null, "", url);
      } else if (!requestId && pushedSelection.current) {
        pushedSelection.current = false;
        window.history.back();
      } else {
        window.history.replaceState(null, "", url);
      }
    },
    [searchParams, selectedId],
  );

  const hasMine = useMemo(
    () => data.requests.some((r) => r.assigned_arbiter_id === currentUserId),
    [data.requests, currentUserId],
  );

  const visible = useMemo(
    () =>
      data.requests.filter(
        (r) =>
          (statusFilter === "all" || r.status === statusFilter) &&
          (!onlyMine || r.assigned_arbiter_id === currentUserId) &&
          matchesSearch(r, search.trim()),
      ),
    [data.requests, statusFilter, onlyMine, currentUserId, search],
  );

  const selected = selectedId
    ? (data.requests.find((r) => r.id === selectedId) ?? null)
    : null;

  const draftFor = (request: ArbiterInboxRequest) =>
    drafts[request.id] ?? emptyResolveDraft(request.match);

  const updateDraft = (
    request: ArbiterInboxRequest,
    patch: Partial<ResolveDraft>,
  ) =>
    setDrafts((prev) => ({
      ...prev,
      [request.id]: { ...(prev[request.id] ?? emptyResolveDraft(request.match)), ...patch },
    }));

  const clearDraft = (requestId: string) =>
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[requestId];
      return next;
    });

  async function handleMutated(
    request: ArbiterInboxRequest,
    message: string,
    optimistic?: Partial<ArbiterInboxRequest>,
  ) {
    if (optimistic) {
      setData((prev) => ({
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === request.id ? { ...r, ...optimistic } : r,
        ),
      }));
    }
    setNotice({ tone: "success", text: message });
    await refresh();
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(22rem,26rem)_1fr] lg:items-start lg:gap-5">
      <div className={selected ? "hidden lg:block" : "block"}>
        <ArbiterInboxList
          requests={visible}
          counts={data.counts}
          historyTruncated={data.historyTruncated}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          search={search}
          onSearchChange={setSearch}
          onlyMine={onlyMine}
          onOnlyMineChange={hasMine ? setOnlyMine : undefined}
          selectedId={selected?.id ?? null}
          onSelect={select}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
        />
      </div>

      <div className={selected ? "block" : "hidden lg:block"}>
        {selected ? (
          <ArbiterRequestDetail
            key={selected.id}
            request={selected}
            canAssign={data.canAssign}
            canCancel={canCancelRequests}
            assignableArbiters={data.assignableArbiters}
            draft={draftFor(selected)}
            onDraftChange={(patch) => updateDraft(selected, patch)}
            onDraftClear={() => clearDraft(selected.id)}
            onBack={() => select(null)}
            onMutated={(message, optimistic) =>
              handleMutated(selected, message, optimistic)
            }
            onError={(text) => setNotice({ tone: "error", text })}
          />
        ) : (
          <div className="flex min-h-[24rem] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 p-8 text-center lg:sticky lg:top-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
              <Icon name="inbox" className="h-6 w-6" />
            </span>
            <p className="mt-4 text-sm font-medium text-zinc-900">
              {t("selectRequestTitle")}
            </p>
            <p className="mt-1 max-w-xs text-sm text-zinc-500">
              {t("selectRequestHint")}
            </p>
          </div>
        )}
      </div>

      {notice ? (
        <div
          className="fixed inset-x-4 bottom-4 z-40 flex justify-center sm:inset-x-auto sm:right-6 sm:bottom-6"
          role={notice.tone === "error" ? "alert" : "status"}
        >
          <div
            className={`flex max-w-md items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ring-1 ${
              notice.tone === "error"
                ? "bg-white text-amber-900 ring-amber-200"
                : "bg-zinc-900 text-white ring-zinc-900"
            }`}
          >
            <Icon
              name={notice.tone === "error" ? "close" : "check"}
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                notice.tone === "error" ? "text-amber-600" : "text-emerald-400"
              }`}
            />
            <span className="flex-1">{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="-mr-1 rounded p-0.5 opacity-70 hover:opacity-100"
              aria-label={t("dismiss")}
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
