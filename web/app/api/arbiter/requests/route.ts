import { ARBITER_ACCESS_ROLES } from "@/lib/auth/roles";
import {
  isCompetitionKindCode,
  loadArbiterInboxAccess,
  resolveArbiterKindPermissions,
} from "@/lib/auth/arbiter-scope";
import { AuthError, requireRoles } from "@/lib/auth/route-auth";
import { loadArbiterInbox } from "@/lib/competition/arbiter-inbox";
import { jsonError, jsonFromError, jsonOk } from "@/lib/http/api-response";
import { createServiceClient } from "@/lib/supabase/server-client";

/**
 * League arbiter inbox for one competition kind (all statuses; the client
 * filters by status). Response: ArbiterInboxData.
 */
export async function GET(request: Request) {
  try {
    const { user, roles, supabase } = await requireRoles([
      ...ARBITER_ACCESS_ROLES,
    ]);

    const kindParam = new URL(request.url).searchParams.get("kind");
    if (!kindParam || !isCompetitionKindCode(kindParam)) {
      return jsonError(
        "kind must be national, flanders, wallonia, or zweiffel",
        400,
      );
    }

    const access = await loadArbiterInboxAccess(supabase, user.id, roles);
    const permissions = resolveArbiterKindPermissions(access, kindParam);
    if (!permissions.canOpen) {
      throw new AuthError("Forbidden: cannot access this competition inbox", 403);
    }

    const data = await loadArbiterInbox({
      supabase,
      service: createServiceClient(),
      kind: kindParam,
      canAssign: permissions.canAssign,
    });
    return jsonOk(data);
  } catch (err) {
    return jsonFromError(err);
  }
}
