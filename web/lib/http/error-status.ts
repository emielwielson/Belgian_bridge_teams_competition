import { AuthError } from "@/lib/auth/route-auth";
import { NationalNotReadyError } from "@/lib/competition/national-readiness";
import { SetupLockedError } from "@/lib/competition/scope-setup";
import {
  TeamCaptainError,
  TeamValidationError,
} from "@/lib/competition/team-captain";
import { BoardCountValidationError } from "@/lib/scoring/board-count-rules";
import {
  ForfaitScoreError,
  LineupValidationError,
} from "@/lib/scoring/match-operations";
import { VpLookupError } from "@/lib/scoring/vp-lookup";

export function statusForError(err: unknown): number {
  if (err instanceof AuthError) return err.status;
  if (err instanceof SetupLockedError) return err.status;
  if (err instanceof TeamCaptainError) return err.status;
  if (err instanceof TeamValidationError) return err.status;
  if (err instanceof NationalNotReadyError) return err.status;
  if (err instanceof VpLookupError) return 400;
  if (err instanceof LineupValidationError) return 400;
  if (err instanceof ForfaitScoreError) return 400;
  if (err instanceof BoardCountValidationError) return 400;
  if (err instanceof Error && err.message.includes("must have at least")) {
    return 400;
  }
  if (
    err instanceof Error &&
    err.message.includes("max_matches_per_day_per_team")
  ) {
    return 409;
  }
  if (err instanceof Error && err.message.includes("Postponement")) {
    return 400;
  }
  if (err instanceof Error && err.message.includes("captain")) {
    return 403;
  }
  if (err instanceof Error && err.message.includes("Authentication required")) {
    return 401;
  }
  if (
    err instanceof Error &&
    (err.message === "Forbidden" || err.message.startsWith("Forbidden:"))
  ) {
    return 403;
  }
  if (
    err instanceof Error &&
    (err.message === "File is empty" ||
      err.message === "File must be 10 MB or smaller" ||
      err.message === "File must be a PDF or image (JPEG, PNG, WebP)" ||
      err.message === "Unsupported file type")
  ) {
    return 400;
  }
  return 500;
}

export function messageForError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Internal server error";
}
