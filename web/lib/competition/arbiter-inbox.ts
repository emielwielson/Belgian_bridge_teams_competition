import type { SupabaseClient } from "@supabase/supabase-js";
import { ROLES } from "@/lib/auth/roles";
import type { CompetitionKindCode } from "@/lib/auth/competition-scope";
import {
  loadAuthEmails,
  loadRequesterContacts,
} from "@/lib/auth/requester-contact";
import type { InboxMatchContext } from "@/lib/competition/arbiter-request";
import {
  parseScoringContextFromGroupRow,
  type GroupScoringRow,
} from "@/lib/competition/match-scoring-context";
import { createOperationalSignedUrls } from "@/lib/files/operational-file-storage";
import { rulingFilePath } from "@/lib/files/ruling-file";
import { allowsBoardChoice } from "@/lib/scoring/board-count-rules";
import {
  ARBITER_INBOX_HISTORY_LIMIT,
  type ArbiterInboxData,
  type ArbiterInboxRequest,
  type ArbiterInboxStatus,
} from "./arbiter-inbox-types";

export * from "./arbiter-inbox-types";

type TeamRef = { id: string; name: string };

type MatchRow = {
  round: number;
  datetime: string;
  group_id: string;
  home_team_id: string;
  away_team_id: string;
  imps_home: number | null;
  imps_away: number | null;
  vp_home: number | null;
  vp_away: number | null;
  played_at: string | null;
  mis_seating: boolean | null;
  vp_board_count: number | null;
  selected_board_count: number | null;
  board_count: number;
  home_team: TeamRef | TeamRef[] | null;
  away_team: TeamRef | TeamRef[] | null;
};

type RulingRow = { id: string; file_path: string; file_name: string | null };

type RequestRow = {
  id: string;
  match_id: string;
  description: string | null;
  image_path: string | null;
  status: string;
  created_at: string;
  submitted_by: string | null;
  assigned_arbiter_id: string | null;
  assigned_at: string | null;
  attachments: { storage_path: string; sort_order: number }[] | null;
  rulings: RulingRow | RulingRow[] | null;
  match: MatchRow | MatchRow[] | null;
};

const REQUEST_SELECT = `
  id,
  match_id,
  description,
  image_path,
  status,
  created_at,
  submitted_by,
  assigned_arbiter_id,
  assigned_at,
  attachments:arbiter_request_attachments (
    storage_path,
    sort_order
  ),
  rulings (id, file_path, file_name),
  match:matches!inner (
    round,
    datetime,
    group_id,
    home_team_id,
    away_team_id,
    imps_home,
    imps_away,
    vp_home,
    vp_away,
    played_at,
    mis_seating,
    vp_board_count,
    selected_board_count,
    board_count,
    home_team:teams!matches_home_team_id_fkey (id, name),
    away_team:teams!matches_away_team_id_fkey (id, name)
  )
`;

/** Same shape as GROUP_SCORING_SELECT, inner-joined so we can filter by kind. */
const KIND_GROUPS_SELECT = `
  id,
  division:divisions!inner (
    division_level_id,
    division_level:division_levels ( code ),
    league:leagues!inner (
      scope,
      competition_kind:competition_kinds!inner ( code )
    )
  )
`;

function first<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function normalizeStatus(status: string): ArbiterInboxStatus {
  if (status === "resolved" || status === "cancelled") return status;
  return "open";
}

/**
 * Groups of a competition kind with their scoring context, in one query
 * (was: four chained queries + one scoring query per inbox row).
 */
async function loadKindGroups(
  supabase: SupabaseClient,
  kind: CompetitionKindCode,
): Promise<Map<string, boolean>> {
  const { data, error } = await supabase
    .from("groups")
    .select(KIND_GROUPS_SELECT)
    .eq("division.league.competition_kind.code", kind);
  if (error) throw error;

  const allowsByGroup = new Map<string, boolean>();
  for (const row of (data ?? []) as unknown as GroupScoringRow[]) {
    let allows = false;
    try {
      allows = allowsBoardChoice(parseScoringContextFromGroupRow(row));
    } catch {
      allows = false;
    }
    allowsByGroup.set(row.id, allows);
  }
  return allowsByGroup;
}

async function loadAssignableArbiterIds(
  service: SupabaseClient,
  kind: CompetitionKindCode,
): Promise<string[]> {
  const { data: scopeRows, error: scopeError } = await service
    .from("arbiter_competition_scopes")
    .select("user_id, competition_kind:competition_kinds!inner(code)")
    .eq("competition_kind.code", kind);
  if (scopeError) throw scopeError;

  const userIds = [...new Set((scopeRows ?? []).map((r) => r.user_id as string))];
  if (userIds.length === 0) return [];

  const { data: roleRows, error: roleError } = await service
    .from("user_roles")
    .select("user_id")
    .eq("role", ROLES.ARBITER)
    .in("user_id", userIds);
  if (roleError) throw roleError;
  return [...new Set((roleRows ?? []).map((r) => r.user_id as string))];
}

async function loadRequestRows(
  supabase: SupabaseClient,
  groupIds: string[],
): Promise<{ rows: RequestRow[]; historyTruncated: boolean }> {
  const [open, history] = await Promise.all([
    supabase
      .from("arbiter_requests")
      .select(REQUEST_SELECT)
      .eq("status", "open")
      .in("match.group_id", groupIds)
      .order("created_at", { ascending: false }),
    supabase
      .from("arbiter_requests")
      .select(REQUEST_SELECT)
      .neq("status", "open")
      .in("match.group_id", groupIds)
      .order("created_at", { ascending: false })
      .limit(ARBITER_INBOX_HISTORY_LIMIT),
  ]);
  if (open.error) throw open.error;
  if (history.error) throw history.error;

  const historyRows = (history.data ?? []) as unknown as RequestRow[];
  return {
    rows: [...((open.data ?? []) as unknown as RequestRow[]), ...historyRows],
    historyTruncated: historyRows.length >= ARBITER_INBOX_HISTORY_LIMIT,
  };
}

function attachmentPathsFor(row: RequestRow) {
  const raw = Array.isArray(row.attachments) ? row.attachments : [];
  if (raw.length > 0) {
    return raw
      .filter((a) => a.storage_path)
      .sort((a, b) => a.sort_order - b.sort_order);
  }
  return row.image_path
    ? [{ storage_path: row.image_path, sort_order: 0 }]
    : [];
}

function toMatchContext(
  match: MatchRow | null,
  allowsByGroup: Map<string, boolean>,
): InboxMatchContext | null {
  if (!match) return null;
  return {
    round: match.round,
    datetime: match.datetime,
    group_id: match.group_id,
    home_team_id: match.home_team_id,
    away_team_id: match.away_team_id,
    imps_home: match.imps_home,
    imps_away: match.imps_away,
    vp_home: match.vp_home,
    vp_away: match.vp_away,
    played_at: match.played_at,
    mis_seating: match.mis_seating ?? false,
    vp_board_count: match.vp_board_count,
    selected_board_count: match.selected_board_count,
    board_count: match.board_count,
    home_team: first(match.home_team),
    away_team: first(match.away_team),
    allows_board_choice: allowsByGroup.get(match.group_id) ?? false,
  };
}

/**
 * Everything the league arbiter inbox shows for one competition kind,
 * all statuses, with a constant number of round trips.
 * Caller must have authorized the kind (see resolveArbiterKindPermissions).
 */
export async function loadArbiterInbox(options: {
  supabase: SupabaseClient;
  service: SupabaseClient;
  kind: CompetitionKindCode;
  canAssign: boolean;
}): Promise<ArbiterInboxData> {
  const { supabase, service, kind, canAssign } = options;

  const [allowsByGroup, assignableIds] = await Promise.all([
    loadKindGroups(supabase, kind),
    canAssign ? loadAssignableArbiterIds(service, kind) : Promise.resolve([]),
  ]);

  const groupIds = [...allowsByGroup.keys()];
  const { rows, historyTruncated } =
    groupIds.length > 0
      ? await loadRequestRows(supabase, groupIds)
      : { rows: [], historyTruncated: false };

  const submitterIds = rows
    .map((r) => r.submitted_by)
    .filter((id): id is string => Boolean(id));
  const assignedIds = rows
    .map((r) => r.assigned_arbiter_id)
    .filter((id): id is string => Boolean(id));
  const allPaths = rows.flatMap((r) =>
    attachmentPathsFor(r).map((a) => a.storage_path),
  );

  const [authEmails, signedByPath] = await Promise.all([
    loadAuthEmails(service, [...assignableIds, ...assignedIds, ...submitterIds]),
    createOperationalSignedUrls(service, allPaths),
  ]);
  const requesterByUserId = await loadRequesterContacts(service, submitterIds, {
    authEmails,
  });

  const counts: Record<ArbiterInboxStatus, number> = {
    open: 0,
    resolved: 0,
    cancelled: 0,
  };

  const requests: ArbiterInboxRequest[] = rows.map((row) => {
    const status = normalizeStatus(row.status);
    counts[status] += 1;
    const ruling = first(row.rulings);
    return {
      id: row.id,
      match_id: row.match_id,
      description: row.description,
      status,
      created_at: row.created_at,
      attachments: attachmentPathsFor(row).map((a) => ({
        storage_path: a.storage_path,
        sort_order: a.sort_order,
        signed_url: signedByPath.get(a.storage_path) ?? null,
      })),
      submitted_by: row.submitted_by,
      requester: row.submitted_by
        ? (requesterByUserId.get(row.submitted_by) ?? null)
        : null,
      assigned_arbiter_id: row.assigned_arbiter_id,
      assigned_at: row.assigned_at,
      assigned_arbiter_email: row.assigned_arbiter_id
        ? (authEmails.get(row.assigned_arbiter_id) ?? null)
        : null,
      ruling_signed_url: ruling?.id
        ? rulingFilePath(ruling.id, ruling.file_name, ruling.file_path)
        : null,
      match: toMatchContext(first(row.match), allowsByGroup),
    };
  });

  requests.sort((a, b) => b.created_at.localeCompare(a.created_at));

  const assignableArbiters = assignableIds
    .map((userId) => ({ userId, email: authEmails.get(userId) ?? null }))
    .sort((a, b) => (a.email ?? a.userId).localeCompare(b.email ?? b.userId));

  return { requests, counts, historyTruncated, canAssign, assignableArbiters };
}
