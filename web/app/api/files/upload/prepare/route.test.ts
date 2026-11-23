import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthError } from "@/lib/auth/auth-error";
import { ErrorCodes } from "@/lib/http/error-codes";
import { POST } from "./route";

vi.mock("@/lib/auth/route-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/route-auth")>();
  return {
    ...actual,
    requireAuth: vi.fn(),
  };
});

vi.mock("@/lib/files/operational-file-auth", () => ({
  assertCanUploadForPurpose: vi.fn(),
}));

vi.mock("@/lib/files/operational-file-storage", () => ({
  createOperationalSignedUploadUrl: vi.fn(),
}));

vi.mock("@/lib/supabase/server-client", () => ({
  createServiceClient: vi.fn(() => ({})),
}));

import { requireAuth } from "@/lib/auth/route-auth";
import { assertCanUploadForPurpose } from "@/lib/files/operational-file-auth";
import { createOperationalSignedUploadUrl } from "@/lib/files/operational-file-storage";

describe("/api/files/upload/prepare", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAuth).mockResolvedValue({
      user: { id: "user-1" },
      roles: ["player"],
      supabase: {} as never,
    });
    vi.mocked(assertCanUploadForPurpose).mockResolvedValue(undefined);
    vi.mocked(createOperationalSignedUploadUrl).mockResolvedValue({
      path: "arbiter/match-1/abc.jpg",
      token: "token-1",
      signedUrl: "https://storage.example/upload",
    });
  });

  it("returns signed upload credentials", async () => {
    const res = await POST(
      new Request("http://x/api/files/upload/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "arbiter_request",
          matchId: "match-1",
          fileName: "photo.jpg",
          mime: "image/jpeg",
          size: 1_500_000,
        }),
      }),
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.path).toMatch(/^arbiter\/match-1\/.+\.jpg$/);
    expect(body.fileName).toBe("photo.jpg");
    expect(body.token).toBe("token-1");
    expect(body.signedUrl).toBe("https://storage.example/upload");
    expect(assertCanUploadForPurpose).toHaveBeenCalled();
    expect(createOperationalSignedUploadUrl).toHaveBeenCalledWith(
      {},
      body.path,
    );
  });

  it("rejects invalid purpose", async () => {
    const res = await POST(
      new Request("http://x/api/files/upload/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "other",
          matchId: "match-1",
          fileName: "photo.jpg",
          mime: "image/jpeg",
          size: 100,
        }),
      }),
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: ErrorCodes.api.purposeInvalid,
    });
  });

  it("rejects oversize files", async () => {
    const res = await POST(
      new Request("http://x/api/files/upload/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "arbiter_request",
          matchId: "match-1",
          fileName: "huge.jpg",
          mime: "image/jpeg",
          size: 11 * 1024 * 1024,
        }),
      }),
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: ErrorCodes.files.tooLarge,
    });
  });

  it("rejects invalid mime types", async () => {
    const res = await POST(
      new Request("http://x/api/files/upload/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "arbiter_request",
          matchId: "match-1",
          fileName: "x.gif",
          mime: "image/gif",
          size: 100,
        }),
      }),
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: ErrorCodes.files.invalidType,
    });
  });

  it("returns forbidden when auth check fails", async () => {
    vi.mocked(assertCanUploadForPurpose).mockRejectedValue(
      new Error("Forbidden"),
    );
    const res = await POST(
      new Request("http://x/api/files/upload/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "arbiter_request",
          matchId: "match-1",
          fileName: "photo.jpg",
          mime: "image/jpeg",
          size: 100,
        }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new AuthError("Unauthorized", 401));
    const res = await POST(
      new Request("http://x/api/files/upload/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "arbiter_request",
          matchId: "match-1",
          fileName: "photo.jpg",
          mime: "image/jpeg",
          size: 100,
        }),
      }),
    );
    expect(res.status).toBe(401);
  });
});
