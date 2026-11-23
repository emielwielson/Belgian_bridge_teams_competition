import { randomUUID } from "node:crypto";
import { requireAuth } from "@/lib/auth/route-auth";
import { assertCanUploadForPurpose } from "@/lib/files/operational-file-auth";
import {
  buildOperationalStoragePath,
  isOperationalFilePurpose,
  sanitizeOperationalFilename,
  validateOperationalFileMeta,
} from "@/lib/files/operational-file-upload";
import { createOperationalSignedUploadUrl } from "@/lib/files/operational-file-storage";
import { jsonFromError, jsonOk, jsonErrorCode } from "@/lib/http/api-response";
import { ErrorCodes } from "@/lib/http/error-codes";
import { createServiceClient } from "@/lib/supabase/server-client";

type PrepareBody = {
  purpose?: unknown;
  matchId?: unknown;
  teamId?: unknown;
  fileName?: unknown;
  mime?: unknown;
  size?: unknown;
};

export async function POST(request: Request) {
  try {
    const { roles, supabase } = await requireAuth();
    const body = (await request.json()) as PrepareBody;

    if (typeof body.purpose !== "string" || !body.purpose.trim()) {
      return jsonErrorCode(ErrorCodes.api.purposeRequired, 400);
    }
    if (typeof body.matchId !== "string" || !body.matchId.trim()) {
      return jsonErrorCode(ErrorCodes.api.matchIdRequired, 400);
    }

    const purposeRaw = body.purpose.trim();
    if (!isOperationalFilePurpose(purposeRaw)) {
      return jsonErrorCode(ErrorCodes.api.purposeInvalid, 400);
    }
    const purpose = purposeRaw;

    const matchId = body.matchId.trim();
    const teamId =
      typeof body.teamId === "string" ? body.teamId.trim() : "";
    const entityId = purpose === "penalty" ? teamId || matchId : matchId;

    if (purpose === "penalty" && !entityId) {
      return jsonErrorCode(ErrorCodes.api.teamIdRequiredPenalty, 400);
    }

    if (typeof body.mime !== "string" || !body.mime.trim()) {
      return jsonErrorCode(ErrorCodes.api.fileRequired, 400);
    }
    if (typeof body.size !== "number" || !Number.isFinite(body.size)) {
      return jsonErrorCode(ErrorCodes.api.fileRequired, 400);
    }
    if (typeof body.fileName !== "string" || !body.fileName.trim()) {
      return jsonErrorCode(ErrorCodes.api.fileRequired, 400);
    }

    await assertCanUploadForPurpose(supabase, purpose, entityId, roles);

    const validated = validateOperationalFileMeta({
      size: body.size,
      mime: body.mime.trim(),
    });
    const fileName = sanitizeOperationalFilename(
      body.fileName.trim() || `document.${validated.extension}`,
      validated.extension,
    );
    const fileId = randomUUID();
    const storagePath = buildOperationalStoragePath({
      purpose,
      entityId,
      extension: validated.extension,
      fileId,
      fileName,
    });

    const service = createServiceClient();
    const upload = await createOperationalSignedUploadUrl(service, storagePath);

    return jsonOk(
      {
        path: storagePath,
        fileName,
        token: upload.token,
        signedUrl: upload.signedUrl,
      },
      { status: 201 },
    );
  } catch (err) {
    return jsonFromError(err);
  }
}
