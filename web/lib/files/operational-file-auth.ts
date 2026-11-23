import { assertCanDisciplineTeam } from "@/lib/auth/match-access";
import { ARBITER_ACCESS_ROLES, hasAnyRole } from "@/lib/auth/roles";
import type { requireAuth } from "@/lib/auth/route-auth";
import type { OperationalFilePurpose } from "./operational-file-upload";

type SessionSupabase = Awaited<ReturnType<typeof requireAuth>>["supabase"];

export async function assertCanUploadForPurpose(
  supabase: SessionSupabase,
  purpose: OperationalFilePurpose,
  matchId: string,
  roles: string[],
): Promise<void> {
  if (purpose === "ruling") {
    if (!hasAnyRole(roles, [...ARBITER_ACCESS_ROLES])) {
      throw new Error("Forbidden");
    }
    return;
  }

  if (purpose === "penalty") {
    const teamId = matchId;
    const { data: team, error: teamError } = await supabase
      .from("teams")
      .select("id")
      .eq("id", teamId)
      .maybeSingle();
    if (teamError) throw teamError;
    if (!team) throw new Error("Team not found");
    await assertCanDisciplineTeam(supabase, roles, teamId);
    return;
  }

  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select("home_team_id, away_team_id")
    .eq("id", matchId)
    .maybeSingle();
  if (matchError) throw matchError;
  if (!match) throw new Error("Match not found");

  const { data: canSubmit, error: canSubmitError } = await supabase.rpc(
    "current_user_can_submit_score",
    { p_match_id: matchId },
  );
  if (canSubmitError) throw canSubmitError;
  if (!canSubmit) {
    throw new Error("Forbidden");
  }
}
