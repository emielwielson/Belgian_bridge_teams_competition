import { createBrowserClient } from "@/lib/supabase/browser-client";
import { ErrorCodes } from "@/lib/http/error-codes";
import {
  OPERATIONAL_FILES_BUCKET,
  validateOperationalFile,
  type OperationalFilePurpose,
} from "./operational-file-upload";

export type OperationalUploadResult = {
  path: string;
  fileName: string;
};

type PrepareResponse = {
  path?: string;
  fileName?: string;
  token?: string;
  signedUrl?: string;
  error?: string;
};

/** Map non-JSON upload/prepare responses (e.g. host 413) to error codes. */
export function errorCodeForNonJsonUploadResponse(
  status: number,
  text: string,
): string {
  if (
    status === 413 ||
    text.startsWith("Request Entity") ||
    text.includes("Request Entity Too Large")
  ) {
    return ErrorCodes.files.tooLarge;
  }
  return ErrorCodes.api.uploadFailed;
}

async function readApiJson<T>(res: Response): Promise<T | null> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(errorCodeForNonJsonUploadResponse(res.status, text));
  }
}

export async function uploadOperationalFileClient(params: {
  file: File;
  purpose: OperationalFilePurpose;
  matchId: string;
  teamId?: string;
}): Promise<OperationalUploadResult> {
  const validated = validateOperationalFile(params.file);

  const prepareRes = await fetch("/api/files/upload/prepare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      purpose: params.purpose,
      matchId: params.matchId,
      teamId: params.teamId,
      fileName: params.file.name || `document.${validated.extension}`,
      mime: validated.mime,
      size: validated.size,
    }),
  });

  const prepareBody = await readApiJson<PrepareResponse>(prepareRes);
  if (!prepareRes.ok) {
    throw new Error(prepareBody?.error ?? ErrorCodes.api.uploadFailed);
  }
  if (
    !prepareBody?.path ||
    !prepareBody.token ||
    typeof prepareBody.fileName !== "string"
  ) {
    throw new Error(ErrorCodes.api.uploadFailed);
  }

  const supabase = createBrowserClient();
  const { error: uploadError } = await supabase.storage
    .from(OPERATIONAL_FILES_BUCKET)
    .uploadToSignedUrl(prepareBody.path, prepareBody.token, params.file, {
      contentType: validated.mime,
    });

  if (uploadError) {
    throw new Error(ErrorCodes.api.uploadFailed);
  }

  return {
    path: prepareBody.path,
    fileName: prepareBody.fileName,
  };
}
