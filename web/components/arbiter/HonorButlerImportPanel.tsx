"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { FilePickerField } from "@/components/files/FilePickerField";
import { BridgemateSettingsButton } from "@/components/arbiter/BridgemateSettingsDialog";

type Completeness = {
  expected: number;
  received: number;
  valid: number;
  special: number;
  invalid: number;
  readyToPublish: boolean;
  missing: { message: string }[];
  blocking: { message: string }[];
};

type StatusPayload = {
  round: number;
  board_count: number;
  publication: { status: string; published_at: string | null };
  completeness: Completeness;
};

type BusyKind = "pbn" | "bws" | "recalc" | "publish";

type HonorButlerContextValue = {
  round: number;
  status: StatusPayload | null;
  statusLoading: boolean;
  busy: BusyKind | null;
  lastAction: BusyKind | null;
  busyFile: string | null;
  message: string | null;
  error: string | null;
  boardCount: number;
  boardsReady: boolean;
  published: boolean;
  /** Bumps after PBN/BWS/recalc/publish so result editors reload. */
  resultsEpoch: number;
  uploadPbn: (file: File) => Promise<void>;
  uploadBws: (file: File) => Promise<void>;
  recalculate: () => Promise<void>;
  publish: () => Promise<void>;
  pbnFile: File | null;
  setPbnFile: (file: File | null) => void;
  bwsFile: File | null;
  setBwsFile: (file: File | null) => void;
};

const HonorButlerContext = createContext<HonorButlerContextValue | null>(null);

function useHonorButler(): HonorButlerContextValue {
  const ctx = useContext(HonorButlerContext);
  if (!ctx) {
    throw new Error("Honor butler components require HonorButlerWorkflow");
  }
  return ctx;
}

/** Optional access for sibling editors that may sit inside the workflow. */
export function useHonorButlerResultsEpoch(): number {
  return useContext(HonorButlerContext)?.resultsEpoch ?? 0;
}

function ActionFeedback({
  kinds,
}: {
  kinds: readonly BusyKind[];
}) {
  const t = useTranslations("arbiter.honorButler");
  const { busy, lastAction, busyFile, message, error } = useHonorButler();

  const processing =
    busy != null && kinds.includes(busy)
      ? busy === "pbn"
        ? t("processingPbn")
        : busy === "bws"
          ? t("processingBws")
          : busy === "recalc"
            ? t("processingRecalc")
            : t("processingPublish")
      : null;

  const showResult =
    busy == null &&
    lastAction != null &&
    kinds.includes(lastAction) &&
    (message != null || error != null);

  if (!processing && !showResult) return null;

  return (
    <>
      {processing ? (
        <div
          className="mt-4 flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950"
          role="status"
          aria-live="polite"
        >
          <span
            className="mt-0.5 inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-amber-700 border-t-transparent"
            aria-hidden
          />
          <div className="min-w-0">
            <p className="font-medium">{processing}</p>
            {busyFile ? (
              <p className="mt-0.5 truncate text-xs text-amber-900/80">
                {busyFile}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {showResult && message ? (
        <p className="mt-3 text-sm text-emerald-800" role="status">
          {message}
        </p>
      ) : null}
      {showResult && error ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

export function HonorButlerWorkflow({
  round,
  enabled,
  children,
  onBoardCountChange,
  refreshKey = 0,
}: {
  round: number | null;
  enabled: boolean;
  children: ReactNode;
  onBoardCountChange?: (boardCount: number) => void;
  /** Bump to reload publish status without resetting file picks. */
  refreshKey?: number;
}) {
  const t = useTranslations("arbiter.honorButler");
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [busy, setBusy] = useState<BusyKind | null>(null);
  const [lastAction, setLastAction] = useState<BusyKind | null>(null);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [pbnFile, setPbnFile] = useState<File | null>(null);
  const [bwsFile, setBwsFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultsEpoch, setResultsEpoch] = useState(0);
  const loadGeneration = useRef(0);
  const publishedRef = useRef(false);
  const onBoardCountChangeRef = useRef(onBoardCountChange);
  onBoardCountChangeRef.current = onBoardCountChange;

  const load = useCallback(async () => {
    if (round == null || !enabled) return;
    const generation = ++loadGeneration.current;
    setStatusLoading(true);
    try {
      const res = await fetch(`/api/arbiter/honor/rounds/${round}/publish`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? t("loadFailed"));
      }
      const data = (await res.json()) as StatusPayload;
      if (generation !== loadGeneration.current) return;
      setStatus(data);
      onBoardCountChangeRef.current?.(data.board_count);
    } catch (err) {
      if (generation !== loadGeneration.current) return;
      setError(err instanceof Error ? err.message : t("loadFailed"));
      setLastAction(null);
      setStatus(null);
      onBoardCountChangeRef.current?.(0);
    } finally {
      if (generation === loadGeneration.current) {
        setStatusLoading(false);
      }
    }
  }, [round, enabled, t]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    setStatus(null);
    setStatusLoading(true);
    setPbnFile(null);
    setBwsFile(null);
    setMessage(null);
    setError(null);
    setLastAction(null);
    setResultsEpoch(0);
    onBoardCountChangeRef.current?.(0);
  }, [round]);

  useEffect(() => {
    publishedRef.current = status?.publication?.status === "published";
  }, [status?.publication?.status]);

  function startBusy(kind: BusyKind, filename?: string) {
    setBusy(kind);
    setLastAction(kind);
    setBusyFile(filename ?? null);
    setMessage(null);
    setError(null);
  }

  function clearBusy() {
    setBusy(null);
    setBusyFile(null);
  }

  function bumpResults() {
    setResultsEpoch((n) => n + 1);
  }

  const uploadPbn = useCallback(
    async (file: File) => {
      if (round == null) return;
      startBusy("pbn", file.name);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(
          `/api/arbiter/honor/rounds/${round}/boards/pbn`,
          { method: "POST", body: form },
        );
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          boardCount?: number;
        } | null;
        if (!res.ok) throw new Error(body?.error ?? t("pbnFailed"));
        setMessage(t("pbnSuccess", { count: body?.boardCount ?? 0 }));
        bumpResults();
        await load();
      } catch (err) {
        setError(err instanceof Error ? err.message : t("pbnFailed"));
      } finally {
        clearBusy();
      }
    },
    [round, t, load],
  );

  const uploadBws = useCallback(
    async (file: File) => {
      if (round == null) return;
      startBusy("bws", file.name);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(
          `/api/arbiter/honor/rounds/${round}/bridgemate/bws`,
          { method: "POST", body: form },
        );
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          created?: number;
          butlerUpdated?: number;
          matchScores?: { matchId: string }[] | null;
          mappingErrors?: string[];
        } | null;
        if (!res.ok) {
          const detail =
            body?.mappingErrors?.length && body.mappingErrors[0]
              ? ` ${body.mappingErrors[0]}`
              : "";
          throw new Error((body?.error ?? t("bwsFailed")) + detail);
        }
        if ((body?.created ?? 0) === 0) {
          throw new Error(
            body?.mappingErrors?.[0] ??
              t("bwsSuccess", {
                created: 0,
                butler: body?.butlerUpdated ?? 0,
              }),
          );
        }
        const matchScoreCount = body?.matchScores?.length ?? 0;
        setMessage(
          matchScoreCount > 0
            ? t("bwsSuccessWithMatchScores", {
                created: body?.created ?? 0,
                butler: body?.butlerUpdated ?? 0,
                matches: matchScoreCount,
              })
            : t("bwsSuccess", {
                created: body?.created ?? 0,
                butler: body?.butlerUpdated ?? 0,
              }),
        );
        bumpResults();
        await load();
      } catch (err) {
        setError(err instanceof Error ? err.message : t("bwsFailed"));
      } finally {
        clearBusy();
      }
    },
    [round, t, load],
  );

  const recalculate = useCallback(async () => {
    if (round == null) return;
    startBusy("recalc");
    try {
      const res = await fetch(
        `/api/arbiter/honor/rounds/${round}/recalculate`,
        { method: "POST" },
      );
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        updatedCount?: number;
      } | null;
      if (!res.ok) throw new Error(body?.error ?? t("recalcFailed"));
      setMessage(t("recalcSuccess", { count: body?.updatedCount ?? 0 }));
      bumpResults();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("recalcFailed"));
    } finally {
      clearBusy();
    }
  }, [round, t, load]);

  const publish = useCallback(async () => {
    if (round == null) return;
    const wasPublished = publishedRef.current;
    startBusy("publish");
    try {
      const res = await fetch(`/api/arbiter/honor/rounds/${round}/publish`, {
        method: "POST",
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) throw new Error(body?.error ?? t("publishFailed"));
      setMessage(wasPublished ? t("republishSuccess") : t("publishSuccess"));
      bumpResults();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("publishFailed"));
    } finally {
      clearBusy();
    }
  }, [round, t, load]);

  const boardCount = status?.board_count ?? 0;
  const published = status?.publication?.status === "published";

  const value = useMemo<HonorButlerContextValue | null>(() => {
    if (!enabled || round == null) return null;
    return {
      round,
      status,
      statusLoading,
      busy,
      lastAction,
      busyFile,
      message,
      error,
      boardCount,
      boardsReady: boardCount > 0,
      published,
      resultsEpoch,
      uploadPbn,
      uploadBws,
      recalculate,
      publish,
      pbnFile,
      setPbnFile,
      bwsFile,
      setBwsFile,
    };
  }, [
    enabled,
    round,
    status,
    statusLoading,
    busy,
    lastAction,
    busyFile,
    message,
    error,
    boardCount,
    published,
    resultsEpoch,
    uploadPbn,
    uploadBws,
    recalculate,
    publish,
    pbnFile,
    bwsFile,
  ]);

  if (!value) return null;

  return (
    <HonorButlerContext.Provider value={value}>
      {children}
    </HonorButlerContext.Provider>
  );
}

export function HonorPbnUploadStep() {
  const t = useTranslations("arbiter.honorButler");
  const { round, busy, boardCount, pbnFile, setPbnFile, uploadPbn } =
    useHonorButler();

  return (
    <section
      className="rounded-lg border border-zinc-200 bg-white px-4 py-4"
      aria-busy={busy === "pbn"}
    >
      <h2 className="text-lg font-semibold text-zinc-900">{t("pbnStepTitle")}</h2>
      <p className="mt-1 text-sm text-zinc-600">{t("pbnStepDescription")}</p>
      {boardCount > 0 ? (
        <p className="mt-2 text-xs text-zinc-600">
          {t("pbnBoardsLoaded", { count: boardCount })}
        </p>
      ) : null}
      <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-3">
        <p className="text-sm font-medium text-zinc-900">{t("uploadPbn")}</p>
        <div className="mt-2">
          <FilePickerField
            id={`honor-butler-pbn-${round}`}
            file={pbnFile}
            hint={t("pbnHint")}
            accept=".pbn"
            disabled={busy != null}
            onFileChange={(file) => {
              setPbnFile(file);
              if (file) void uploadPbn(file);
            }}
          />
        </div>
      </div>
      <ActionFeedback kinds={["pbn"]} />
    </section>
  );
}

export function HonorBwsUploadStep() {
  const t = useTranslations("arbiter.honorButler");
  const {
    round,
    busy,
    boardsReady,
    bwsFile,
    setBwsFile,
    uploadBws,
  } = useHonorButler();

  return (
    <section
      className="rounded-lg border border-zinc-200 bg-white px-4 py-4"
      aria-busy={busy === "bws"}
    >
      <h2 className="text-lg font-semibold text-zinc-900">
        {t("bwsUploadStepTitle")}
      </h2>
      <p className="mt-1 text-sm text-zinc-600">{t("bwsUploadStepDescription")}</p>
      {!boardsReady ? (
        <p className="mt-2 text-xs text-amber-800">{t("bwsUploadNeedsBoards")}</p>
      ) : null}
      <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-3">
        <p className="text-sm font-medium text-zinc-900">{t("uploadBws")}</p>
        <div className="mt-2">
          <FilePickerField
            id={`honor-butler-bws-${round}`}
            file={bwsFile}
            hint={t("bwsHint")}
            accept=".bws"
            disabled={busy != null}
            onFileChange={(file) => {
              setBwsFile(file);
              if (file) void uploadBws(file);
            }}
          />
        </div>
      </div>
      <ActionFeedback kinds={["bws"]} />
    </section>
  );
}

/** Manual step: open the downloaded .bws in BCS with the right settings. */
export function HonorOpenInBcsStep() {
  const t = useTranslations("arbiter.honorButler");
  return (
    <section className="rounded-lg border border-zinc-200 bg-white px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-semibold text-zinc-900">
          {t("openInBcsStepTitle")}
        </h2>
        <BridgemateSettingsButton />
      </div>
      <p className="mt-1 text-sm text-zinc-600">
        {t("openInBcsStepDescription")}
      </p>
    </section>
  );
}

/** Manual step: sync the session in the Bridgemate software (no action here). */
export function HonorSyncSessionStep() {
  const t = useTranslations("arbiter.honorButler");
  return (
    <section className="rounded-lg border border-zinc-200 bg-white px-4 py-4">
      <h2 className="text-lg font-semibold text-zinc-900">
        {t("syncStepTitle")}
      </h2>
      <p className="mt-1 text-sm text-zinc-600">{t("syncStepDescription")}</p>
      <a
        href="/arbiter/bridgemate/bcs-synchronize.png"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 block w-full max-w-md overflow-hidden rounded-md border border-zinc-200 bg-zinc-50 transition-shadow hover:shadow-md"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/arbiter/bridgemate/bcs-synchronize.png"
          alt={t("syncStepImageAlt")}
          width={490}
          height={380}
          loading="lazy"
          className="h-auto w-full"
        />
      </a>
    </section>
  );
}

export function HonorPublishStep() {
  const t = useTranslations("arbiter.honorButler");
  const {
    status,
    statusLoading,
    busy,
    lastAction,
    error,
    published,
    recalculate,
    publish,
  } = useHonorButler();

  const c = status?.completeness;

  return (
    <section
      className="rounded-lg border border-zinc-200 bg-white px-4 py-4"
      aria-busy={busy === "recalc" || busy === "publish"}
    >
      <h2 className="text-lg font-semibold text-zinc-900">
        {t("publishStepTitle")}
      </h2>
      <p className="mt-1 text-sm text-zinc-600">
        {published
          ? t("publishStepDescriptionPublished")
          : t("publishStepDescription")}
      </p>

      {statusLoading && !status ? (
        <p className="mt-4 text-sm text-zinc-600">{t("working")}</p>
      ) : null}

      {!statusLoading && !status && error && lastAction == null ? (
        <p className="mt-4 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {status ? (
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-zinc-500">{t("boards")}</dt>
            <dd className="font-mono tabular-nums">{status.board_count}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">{t("results")}</dt>
            <dd className="font-mono tabular-nums">
              {c?.received ?? 0}/{c?.expected ?? 0}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">{t("status")}</dt>
            <dd>{published ? t("published") : t("draft")}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">{t("ready")}</dt>
            <dd>{c?.readyToPublish ? t("yes") : t("no")}</dd>
          </div>
        </dl>
      ) : null}

      {c && c.blocking.length > 0 ? (
        <details className="mt-3 text-sm text-zinc-700">
          <summary className="cursor-pointer font-medium">
            {t("blocking", { count: c.blocking.length })}
          </summary>
          <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5 text-xs text-zinc-600">
            {c.blocking.slice(0, 40).map((b, i) => (
              <li key={`${b.message}-${i}`}>{b.message}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy != null}
          onClick={() => void recalculate()}
          className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {busy === "recalc" ? t("working") : t("recalculate")}
        </button>
        <button
          type="button"
          disabled={busy != null || !c?.readyToPublish}
          onClick={() => void publish()}
          className="rounded border border-zinc-900 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:border-zinc-300 disabled:bg-zinc-300"
        >
          {busy === "publish"
            ? t("working")
            : published
              ? t("republish")
              : t("publish")}
        </button>
      </div>

      <ActionFeedback kinds={["recalc", "publish"]} />
    </section>
  );
}
