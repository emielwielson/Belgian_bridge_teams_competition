import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadRequesterContacts } from "./requester-contact";

function mockService(options: {
  profiles?: Array<{
    user_id: string;
    display_name: string | null;
    active_player_id: string | null;
  }>;
  links?: Array<{
    auth_user_id: string;
    player: {
      id: string;
      name: string | null;
      email: string | null;
      phone: string | null;
      mobile_phone: string | null;
    } | null;
  }>;
  authEmails?: Record<string, string | undefined>;
}) {
  const getUserById = vi.fn(async (userId: string) => ({
    data: { user: { email: options.authEmails?.[userId] ?? null } },
    error: null,
  }));

  const supabase = {
    from: (table: string) => {
      if (table === "user_profiles") {
        return {
          select: () => ({
            in: (_col: string, ids: string[]) =>
              Promise.resolve({
                data: (options.profiles ?? []).filter((p) =>
                  ids.includes(p.user_id),
                ),
                error: null,
              }),
          }),
        };
      }
      if (table === "player_auth_links") {
        return {
          select: () => ({
            in: (_col: string, ids: string[]) =>
              Promise.resolve({
                data: (options.links ?? []).filter((l) =>
                  ids.includes(l.auth_user_id),
                ),
                error: null,
              }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
    auth: { admin: { getUserById } },
  };

  return supabase as unknown as SupabaseClient;
}

describe("loadRequesterContacts", () => {
  it("prefers display_name then auth email for contact", async () => {
    const supabase = mockService({
      profiles: [
        {
          user_id: "u1",
          display_name: "Arbiter Admin",
          active_player_id: null,
        },
      ],
      links: [
        {
          auth_user_id: "u1",
          player: {
            id: "p1",
            name: "Jan",
            email: "player@example.com",
            phone: "011",
            mobile_phone: "0471",
          },
        },
      ],
      authEmails: { u1: "auth@example.com" },
    });

    const contacts = await loadRequesterContacts(supabase, ["u1"]);
    expect(contacts.get("u1")).toEqual({
      name: "Arbiter Admin",
      email: "auth@example.com",
      phone: "011",
      mobile_phone: "0471",
    });
  });

  it("falls back to player name and player email when no profile/auth email", async () => {
    const supabase = mockService({
      links: [
        {
          auth_user_id: "u2",
          player: {
            id: "p2",
            name: "Piet Pieters",
            email: "piet@example.com",
            phone: null,
            mobile_phone: "0499",
          },
        },
      ],
    });

    const contacts = await loadRequesterContacts(supabase, ["u2"]);
    expect(contacts.get("u2")).toEqual({
      name: "Piet Pieters",
      email: "piet@example.com",
      phone: null,
      mobile_phone: "0499",
    });
  });

  it("prefers active_player_id when multiple player links exist", async () => {
    const supabase = mockService({
      profiles: [
        {
          user_id: "u3",
          display_name: null,
          active_player_id: "p-active",
        },
      ],
      links: [
        {
          auth_user_id: "u3",
          player: {
            id: "p-other",
            name: "Other",
            email: null,
            phone: "1",
            mobile_phone: null,
          },
        },
        {
          auth_user_id: "u3",
          player: {
            id: "p-active",
            name: "Active Player",
            email: null,
            phone: "2",
            mobile_phone: "3",
          },
        },
      ],
      authEmails: { u3: "u3@example.com" },
    });

    const contacts = await loadRequesterContacts(supabase, ["u3"]);
    expect(contacts.get("u3")).toMatchObject({
      name: "Active Player",
      phone: "2",
      mobile_phone: "3",
    });
  });

  it("returns empty map for empty input", async () => {
    const supabase = mockService({});
    const contacts = await loadRequesterContacts(supabase, []);
    expect(contacts.size).toBe(0);
  });
});
