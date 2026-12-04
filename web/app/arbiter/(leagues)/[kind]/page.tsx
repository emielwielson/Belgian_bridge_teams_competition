import { notFound, redirect } from "next/navigation";
import { ArbiterInbox } from "@/components/arbiter/ArbiterInbox";
import {
  isCompetitionKindCode,
  resolveArbiterKindPermissions,
} from "@/lib/auth/arbiter-scope";
import { loadArbiterInbox } from "@/lib/competition/arbiter-inbox";
import { createServiceClient } from "@/lib/supabase/server-client";
import { getLeagueInboxAccess } from "../inbox-access";

type Props = {
  params: Promise<{ kind: string }>;
};

export default async function ArbiterKindInboxPage({ params }: Props) {
  const { kind: kindParam } = await params;
  if (!isCompetitionKindCode(kindParam)) notFound();

  const { user, supabase, access } = await getLeagueInboxAccess();
  const permissions = resolveArbiterKindPermissions(access, kindParam);

  if (!access.nav.kinds.includes(kindParam) || !permissions.canOpen) {
    if (access.nav.href) redirect(access.nav.href);
    redirect("/?error=forbidden");
  }

  const data = await loadArbiterInbox({
    supabase,
    service: createServiceClient(),
    kind: kindParam,
    canAssign: permissions.canAssign,
  });

  return (
    <ArbiterInbox
      key={kindParam}
      kind={kindParam}
      initialData={data}
      currentUserId={user.id}
      canCancelRequests={permissions.canCancel}
    />
  );
}
