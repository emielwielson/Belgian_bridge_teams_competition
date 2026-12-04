/** Client-safe types for the league arbiter inbox (no server imports). */
import type { InboxMatchContext } from "@/lib/competition/arbiter-request";

import type { RequesterContact } from "@/lib/auth/requester-contact";

export type { RequesterContact };

/** Most recent resolved/cancelled requests loaded per kind (open: all). */
export const ARBITER_INBOX_HISTORY_LIMIT = 300;

export type ArbiterInboxStatus = "open" | "resolved" | "cancelled";

export type ArbiterInboxAttachment = {
  storage_path: string;
  signed_url: string | null;
  sort_order: number;
};

export type AssignableArbiter = {
  userId: string;
  email: string | null;
};

export type ArbiterInboxRequest = {
  id: string;
  match_id: string;
  description: string | null;
  status: ArbiterInboxStatus;
  created_at: string;
  attachments: ArbiterInboxAttachment[];
  submitted_by: string | null;
  requester: RequesterContact | null;
  assigned_arbiter_id: string | null;
  assigned_at: string | null;
  assigned_arbiter_email: string | null;
  ruling_signed_url: string | null;
  match: InboxMatchContext | null;
};

export type ArbiterInboxData = {
  requests: ArbiterInboxRequest[];
  /** Open count is exact; resolved/cancelled are capped by the history limit. */
  counts: Record<ArbiterInboxStatus, number>;
  historyTruncated: boolean;
  canAssign: boolean;
  assignableArbiters: AssignableArbiter[];
};
