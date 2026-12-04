"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  ArbiterResolveScoreFields,
  emptyScoreCorrection,
  isScoreCorrectionComplete,
  scoreCorrectionToPayload,
  type ScoreCorrectionValue,
} from "@/components/arbiter/ArbiterResolveScoreFields";
import { Icon } from "@/components/arbiter/arbiter-inbox-ui";
import {
  DisciplinePenaltyFields,
  emptyPenaltyFields,
  isPenaltyFieldsComplete,
  penaltyFieldsToPayload,
  type PenaltyFieldsValue,
} from "@/components/discipline/DisciplinePenaltyFields";
import {
  DisciplineWarningFields,
  emptyWarningFields,
  isWarningFieldsComplete,
  warningFieldsToPayload,
  type WarningFieldsValue,
} from "@/components/discipline/DisciplineWarningFields";
import { FilePickerField, FILE_PICKER_ACCEPT } from "@/components/files/FilePickerField";
import type { ArbiterInboxRequest } from "@/lib/competition/arbiter-inbox-types";
import type { InboxMatchContext } from "@/lib/competition/arbiter-request";
import { uploadOperationalFileClient } from "@/lib/files/upload-operational-file-client";
import { useTranslateApiError } from "@/lib/i18n/translate-api-error";

export type ResolveDraft = {
  file: File | null;
  uploadedPath: string | null;
  uploadedFileName: string | null;
  uploading: boolean;
  fileInputKey: number;
  adjustScore: boolean;
  score: ScoreCorrectionValue | null;
  addPenalty: boolean;
  penalty: PenaltyFieldsValue | null;
  addWarning: boolean;
  warning: WarningFieldsValue | null;
};

export function emptyResolveDraft(match: InboxMatchContext | null): ResolveDraft {
  const homeTeamId = match?.home_team?.id ?? "";
  return {
    file: null,
    uploadedPath: null,
    uploadedFileName: null,
    uploading: false,
    fileInputKey: 0,
    adjustScore: false,
    score: match
      ? emptyScoreCorrection(
          match.imps_home,
          match.imps_away,
          match.mis_seating,
          match.selected_board_count,
        )
      : null,
    addPenalty: false,
    penalty: homeTeamId ? emptyPenaltyFields(homeTeamId) : null,
    addWarning: false,
    warning: homeTeamId ? emptyWarningFields(homeTeamId) : null,
  };
}

function StepNumber({ n, done }: { n: number; done?: boolean }) {
  return (
    <span
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
        done ? "bg-emerald-600 text-white" : "bg-zinc-900 text-white"
      }`}
      aria-hidden
    >
      {done ? <Icon name="check" className="h-3.5 w-3.5" /> : n}
    </span>
  );
}

function OptionCard({
  id,
  checked,
  onChange,
  disabled,
  title,
  hint,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
  title: string;
  hint: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`rounded-lg border transition-colors ${
        checked ? "border-emerald-600 bg-white shadow-sm" : "border-zinc-200 bg-white"
      }`}
    >
      <label
        htmlFor={id}
        className="flex cursor-pointer items-start justify-between gap-3 p-3"
      >
        <span>
          <span className="block text-sm font-medium text-zinc-900">{title}</span>
          <span className="mt-0.5 block text-xs text-zinc-500">{hint}</span>
        </span>
        <span className="relative mt-0.5 inline-flex shrink-0">
          <input
            id={id}
            type="checkbox"
            role="switch"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            disabled={disabled}
            className="peer sr-only"
          />
          <span className="h-5 w-9 rounded-full bg-zinc-300 transition-colors peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50" />
          <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
        </span>
      </label>
      {checked && children ? (
        <div className="border-t border-zinc-100 p-3">{children}</div>
      ) : null}
    </div>
  );
}

type Props = {
  request: ArbiterInboxRequest;
  draft: ResolveDraft;
  onDraftChange: (patch: Partial<ResolveDraft>) => void;
  onDraftClear: () => void;
  canCancel: boolean;
  onMutated: (
    message: string,
    optimistic?: Partial<ArbiterInboxRequest>,
  ) => Promise<void>;
  onError: (message: string) => void;
};

export function ArbiterResolvePanel({
  request,
  draft,
  onDraftChange,
  onDraftClear,
  canCancel,
  onMutated,
  onError,
}: Props) {
  const t = useTranslations("arbiter");
  const translateApiError = useTranslateApiError();
  const [busy, setBusy] = useState<"resolve" | "cancel" | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const m = request.match;
  const teams =
    m?.home_team && m.away_team
      ? {
          homeTeam: { id: m.home_team.id, name: m.home_team.name },
          awayTeam: { id: m.away_team.id, name: m.away_team.name },
        }
      : null;
  const disabled = busy !== null;

  async function handleFile(next: File | null) {
    onDraftChange({
      file: next,
      uploadedPath: null,
      uploadedFileName: null,
      uploading: Boolean(next),
    });
    if (!next) return;
    try {
      const uploaded = await uploadOperationalFileClient({
        file: next,
        purpose: "ruling",
        matchId: request.match_id,
      });
      onDraftChange({
        file: next,
        uploadedPath: uploaded.path,
        uploadedFileName: uploaded.fileName,
        uploading: false,
      });
    } catch (e) {
      onDraftChange({
        file: null,
        uploadedPath: null,
        uploadedFileName: null,
        uploading: false,
        fileInputKey: draft.fileInputKey + 1,
      });
      const code = e instanceof Error ? e.message : null;
      onError((code ? translateApiError(code) : t("uploadRulingFailed")));
    }
  }

  function validate(): string | null {
    if (!draft.uploadedPath) return t("uploadRulingFirst");
    if (!m) return t("resolveFailed");
    if (draft.adjustScore && draft.score) {
      if (!m.played_at) return t("scoreRequiresPlayed");
      if (!isScoreCorrectionComplete(draft.score, m.allows_board_choice)) {
        return t("scoreFieldsIncomplete");
      }
    }
    if (draft.addPenalty && draft.penalty && !isPenaltyFieldsComplete(draft.penalty)) {
      return t("penaltyFieldsIncomplete");
    }
    if (draft.addWarning && draft.warning && !isWarningFieldsComplete(draft.warning)) {
      return t("warningFieldsIncomplete");
    }
    return null;
  }

  async function resolve() {
    const error = validate();
    if (error) {
      onError(error);
      return;
    }
    setBusy("resolve");
    try {
      const payload: Record<string, unknown> = {
        file_path: draft.uploadedPath,
        file_name: draft.uploadedFileName,
      };
      if (draft.adjustScore && draft.score && m) {
        payload.score_change = scoreCorrectionToPayload(
          draft.score,
          m.allows_board_choice,
        );
      }
      if (draft.addPenalty && draft.penalty) {
        payload.penalties = [penaltyFieldsToPayload(draft.penalty)];
      }
      if (draft.addWarning && draft.warning) {
        payload.warnings = [warningFieldsToPayload(draft.warning)];
      }
      const res = await fetch(`/api/arbiter/requests/${request.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error((body.error ? translateApiError(body.error) : t("resolveFailed")));
      }
      onDraftClear();
      await onMutated(t("resolvedSuccess"), {
        status: "resolved",
        ruling_signed_url: body.rulingSignedUrl ?? request.ruling_signed_url,
      });
    } catch (e) {
      onError(e instanceof Error ? e.message : t("resolveFailed"));
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    setBusy("cancel");
    try {
      const res = await fetch(`/api/arbiter/requests/${request.id}/cancel`, {
        method: "POST",
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error((body.error ? translateApiError(body.error) : t("cancelFailed")));
      }
      setConfirmCancel(false);
      onDraftClear();
      await onMutated(t("cancelledSuccess"), { status: "cancelled" });
    } catch (e) {
      setConfirmCancel(false);
      onError(e instanceof Error ? e.message : t("cancelFailed"));
    } finally {
      setBusy(null);
    }
  }

  const canResolve = Boolean(draft.uploadedPath) && !draft.uploading && !disabled;

  return (
    <div className="space-y-5">
      <div className="flex gap-3">
        <StepNumber n={1} done={Boolean(draft.uploadedPath)} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-zinc-900">{t("resolveStepUpload")}</p>
          <p className="mt-0.5 text-xs text-zinc-500">{t("resolveHint")}</p>
          <div className="mt-3">
            <FilePickerField
              key={draft.fileInputKey}
              id={`ruling-file-${request.id}`}
              file={draft.file}
              onFileChange={(next) => void handleFile(next)}
              hint={t("rulingFileHint")}
              accept={FILE_PICKER_ACCEPT}
              disabled={disabled || draft.uploading}
            />
            {draft.uploading ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-zinc-600">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-emerald-600" />
                {t("uploadingRuling")}
              </p>
            ) : draft.uploadedPath ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                <Icon name="check" className="h-3.5 w-3.5" />
                {t("rulingUploaded")}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {teams ? (
        <div className="flex gap-3">
          <StepNumber n={2} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-zinc-900">{t("resolveStepExtras")}</p>
            <div className="mt-3 space-y-2">
              {m?.played_at && draft.score ? (
                <OptionCard
                  id={`adjust-score-${request.id}`}
                  checked={draft.adjustScore}
                  onChange={(checked) => onDraftChange({ adjustScore: checked })}
                  disabled={disabled}
                  title={t("adjustScore")}
                  hint={t("adjustScoreHint")}
                >
                  <ArbiterResolveScoreFields
                    scheduledBoardCount={m.board_count}
                    allowsBoardChoice={m.allows_board_choice}
                    initialVpHome={m.vp_home}
                    initialVpAway={m.vp_away}
                    value={draft.score}
                    onChange={(score) => onDraftChange({ score })}
                    disabled={disabled}
                    idPrefix={`score-${request.id}`}
                  />
                </OptionCard>
              ) : null}
              {draft.penalty ? (
                <OptionCard
                  id={`add-penalty-${request.id}`}
                  checked={draft.addPenalty}
                  onChange={(checked) => onDraftChange({ addPenalty: checked })}
                  disabled={disabled}
                  title={t("addPenalty")}
                  hint={t("addPenaltyHint")}
                >
                  <DisciplinePenaltyFields
                    homeTeam={teams.homeTeam}
                    awayTeam={teams.awayTeam}
                    value={draft.penalty}
                    onChange={(penalty) => onDraftChange({ penalty })}
                    disabled={disabled}
                    idPrefix={`penalty-${request.id}`}
                  />
                </OptionCard>
              ) : null}
              {draft.warning ? (
                <OptionCard
                  id={`add-warning-${request.id}`}
                  checked={draft.addWarning}
                  onChange={(checked) => onDraftChange({ addWarning: checked })}
                  disabled={disabled}
                  title={t("addWarning")}
                  hint={t("addWarningHint")}
                >
                  <DisciplineWarningFields
                    homeTeam={teams.homeTeam}
                    awayTeam={teams.awayTeam}
                    value={draft.warning}
                    onChange={(warning) => onDraftChange({ warning })}
                    disabled={disabled}
                    idPrefix={`warning-${request.id}`}
                  />
                </OptionCard>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <div className="-mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-zinc-100 bg-zinc-50/80 px-5 py-4 sm:-mx-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        {canCancel ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setConfirmCancel(true)}
            className="rounded-lg px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
          >
            {t("cancelButton")}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          disabled={!canResolve}
          onClick={() => void resolve()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 disabled:shadow-none"
        >
          {busy === "resolve" ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          ) : (
            <Icon name="check" className="h-4 w-4" />
          )}
          {busy === "resolve" ? t("resolving") : t("resolveButton")}
        </button>
      </div>

      {confirmCancel ? (
        <ConfirmDialog
          title={t("cancelDialogTitle")}
          message={t("cancelConfirm")}
          confirmLabel={t("cancelButton")}
          cancelLabel={t("keepRequest")}
          onConfirm={() => void cancel()}
          onCancel={() => setConfirmCancel(false)}
          confirming={busy === "cancel"}
        />
      ) : null}
    </div>
  );
}
