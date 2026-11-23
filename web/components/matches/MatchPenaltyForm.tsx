"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  DisciplinePenaltyFields,
  emptyPenaltyFields,
  isPenaltyFieldsComplete,
  penaltyFieldsToPayload,
  type TeamOption,
} from "@/components/discipline/DisciplinePenaltyFields";
import {
  FilePickerField,
  FILE_PICKER_ACCEPT,
} from "@/components/files/FilePickerField";
import { uploadOperationalFileClient } from "@/lib/files/upload-operational-file-client";
import { useTranslateApiError } from "@/lib/i18n/translate-api-error";

type Props = {
  homeTeam: TeamOption;
  awayTeam: TeamOption;
};

export function MatchPenaltyForm({ homeTeam, awayTeam }: Props) {
  const t = useTranslations("match.penalty");
  const translateApiError = useTranslateApiError();
  const [fields, setFields] = useState(() => emptyPenaltyFields(homeTeam.id));
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    if (!isPenaltyFieldsComplete(fields)) {
      setMessage(t("motivationRequired"));
      return;
    }

    setBusy(true);
    setMessage(null);

    try {
      let filePath: string | null = null;
      if (file) {
        try {
          const uploaded = await uploadOperationalFileClient({
            file,
            purpose: "penalty",
            matchId: fields.teamId,
            teamId: fields.teamId,
          });
          filePath = uploaded.path;
        } catch (err) {
          const code = err instanceof Error ? err.message : null;
          throw new Error(translateApiError(code) || t("uploadFailed"));
        }
      }

      const res = await fetch("/api/arbiter/penalties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...penaltyFieldsToPayload(fields),
          file_path: filePath,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(
          translateApiError(body.error) ?? t("saveFailed"),
        );
      }

      setFields(emptyPenaltyFields(homeTeam.id));
      setFile(null);
      setFileInputKey((k) => k + 1);
      setMessage(t("saved"));
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : t("saveFailedGeneric"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-zinc-900">{t("title")}</h3>
      <p className="mt-1 text-xs text-zinc-500">{t("description")}</p>
      <div className="mt-3">
        <DisciplinePenaltyFields
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          value={fields}
          onChange={setFields}
          disabled={busy}
        />
        <div className="mt-3">
          <FilePickerField
            key={fileInputKey}
            id="match-penalty-file"
            file={file}
            onFileChange={setFile}
            hint={t("documentOptional")}
            accept={FILE_PICKER_ACCEPT}
            disabled={busy}
          />
        </div>
      </div>
      <button
        type="button"
        onClick={submit}
        disabled={busy}
        className="btn-primary mt-4 text-sm disabled:opacity-50"
      >
        {busy ? t("saving") : t("addPenalty")}
      </button>
      {message ? <p className="mt-2 text-xs text-zinc-700">{message}</p> : null}
    </section>
  );
}
