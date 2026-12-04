import { cache } from "react";
import { loadArbiterInboxAccess } from "@/lib/auth/arbiter-scope";
import { requireRoles } from "@/lib/auth/route-auth";
import { ARBITER_ACCESS_ROLES } from "@/lib/auth/roles";

/** Auth + arbiter scope, deduped between the layout and page of one request. */
export const getLeagueInboxAccess = cache(async () => {
  const { user, roles, supabase } = await requireRoles([...ARBITER_ACCESS_ROLES]);
  const access = await loadArbiterInboxAccess(supabase, user.id, roles);
  return { user, supabase, access };
});
