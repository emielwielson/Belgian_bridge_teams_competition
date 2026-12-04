import type { SupabaseClient } from "@supabase/supabase-js";
import { formatPersonName } from "@/lib/person-name";

export type RequesterContact = {
  name: string;
  email: string | null;
  phone: string | null;
  mobile_phone: string | null;
};

type PlayerRow = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  mobile_phone: string | null;
};

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function trimOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function pickPlayer(
  links: Array<{ player: PlayerRow | null }>,
  activePlayerId: string | null,
): PlayerRow | null {
  if (activePlayerId) {
    const active = links.find((l) => l.player?.id === activePlayerId)?.player;
    if (active) return active;
  }
  return links.find((l) => l.player != null)?.player ?? null;
}

/** Look up auth emails for many users concurrently (admin API has no batch get). */
export async function loadAuthEmails(
  service: SupabaseClient,
  userIds: string[],
): Promise<Map<string, string | null>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  const entries = await Promise.all(
    uniqueIds.map(async (userId) => {
      try {
        const { data } = await service.auth.admin.getUserById(userId);
        return [userId, trimOrNull(data.user?.email)] as const;
      } catch {
        return [userId, null] as const;
      }
    }),
  );
  return new Map(entries);
}

/**
 * Resolve name/email/phone for auth users (e.g. arbiter request submitters).
 * Prefers profile display_name, then linked player, then auth email.
 */
export async function loadRequesterContacts(
  service: SupabaseClient,
  userIds: string[],
  options?: { authEmails?: Map<string, string | null> },
): Promise<Map<string, RequesterContact>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  const result = new Map<string, RequesterContact>();
  if (uniqueIds.length === 0) return result;

  const missingEmailIds = uniqueIds.filter(
    (id) => !options?.authEmails?.has(id),
  );
  const [
    { data: profiles, error: profileError },
    { data: linkRows, error: linkError },
    fetchedEmails,
  ] = await Promise.all([
    service
      .from("user_profiles")
      .select("user_id, display_name, active_player_id")
      .in("user_id", uniqueIds),
    service
      .from("player_auth_links")
      .select(
        "auth_user_id, player:players(id, name, email, phone, mobile_phone)",
      )
      .in("auth_user_id", uniqueIds),
    loadAuthEmails(service, missingEmailIds),
  ]);
  if (profileError) throw profileError;
  if (linkError) throw linkError;

  const profileByUser = new Map(
    (profiles ?? []).map((p) => [
      p.user_id as string,
      {
        displayName: trimOrNull(p.display_name as string | null),
        activePlayerId: (p.active_player_id as string | null) ?? null,
      },
    ]),
  );

  const linksByUser = new Map<string, Array<{ player: PlayerRow | null }>>();
  for (const row of linkRows ?? []) {
    const userId = row.auth_user_id as string;
    const player = unwrapOne(
      row.player as PlayerRow | PlayerRow[] | null,
    );
    const list = linksByUser.get(userId) ?? [];
    list.push({ player });
    linksByUser.set(userId, list);
  }

  for (const userId of uniqueIds) {
    const profile = profileByUser.get(userId);
    const player = pickPlayer(
      linksByUser.get(userId) ?? [],
      profile?.activePlayerId ?? null,
    );

    const authEmail =
      options?.authEmails?.get(userId) ?? fetchedEmails.get(userId) ?? null;

    const playerName = player?.name?.trim()
      ? formatPersonName(player.name)
      : null;
    const name =
      profile?.displayName || playerName || authEmail || player?.email?.trim() || null;

    if (!name) continue;

    result.set(userId, {
      name,
      email: authEmail || trimOrNull(player?.email) || null,
      phone: trimOrNull(player?.phone),
      mobile_phone: trimOrNull(player?.mobile_phone),
    });
  }

  return result;
}

export async function loadRequesterContact(
  service: SupabaseClient,
  userId: string | null | undefined,
): Promise<RequesterContact | null> {
  if (!userId) return null;
  const map = await loadRequesterContacts(service, [userId]);
  return map.get(userId) ?? null;
}
