import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getSessionMock,
  getUserMock,
  rpcMock,
  storageFromMock,
  uploadMock,
  getSupabaseBrowserClientMock,
} = vi.hoisted(() => {
  const getSessionMock = vi.fn();
  const getUserMock = vi.fn();
  const rpcMock = vi.fn();
  const uploadMock = vi.fn();
  const storageFromMock = vi.fn(() => ({ upload: uploadMock }));
  const getSupabaseBrowserClientMock = vi.fn(() => ({
    auth: { getSession: getSessionMock, getUser: getUserMock },
    rpc: rpcMock,
    storage: { from: storageFromMock },
  }));
  return {
    getSessionMock,
    getUserMock,
    rpcMock,
    storageFromMock,
    uploadMock,
    getSupabaseBrowserClientMock,
  };
});

vi.mock("@/lib/supabase/browser", () => ({
  getSupabaseBrowserClient: getSupabaseBrowserClientMock,
}));

vi.mock("@/lib/supabase/admin-project-functions", () => ({
  createAdminProjectMedia: vi.fn(),
  replaceAdminProjectMedia: vi.fn(),
}));

import { uploadPortfolioObject } from "@/lib/supabase/media-upload-client";

describe("portfolio media upload authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSessionMock.mockResolvedValue({
      data: { session: { access_token: "test-access-token" } },
      error: null,
    });
    getUserMock.mockResolvedValue({ data: { user: { id: "admin-user" } }, error: null });
    rpcMock.mockResolvedValue({ data: true, error: null });
    uploadMock.mockResolvedValue({ error: null });
  });

  it("does not start a Storage upload when the current account is not an administrator", async () => {
    rpcMock.mockResolvedValue({ data: false, error: null });

    await expect(
      uploadPortfolioObject(
        new File(["media"], "portfolio.png", { type: "image/png" }),
        "project/portfolio.png",
        vi.fn(),
      ),
    ).rejects.toThrow("n’est pas reconnu comme administrateur");

    expect(storageFromMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("uploads to the private portfolio bucket after the account is verified", async () => {
    const onProgress = vi.fn();

    await uploadPortfolioObject(
      new File(["media"], "portfolio.png", { type: "image/png" }),
      "project/portfolio.png",
      onProgress,
    );

    expect(storageFromMock).toHaveBeenCalledWith("sawad-portfolio-media");
    expect(uploadMock).toHaveBeenCalledWith(
      "project/portfolio.png",
      expect.any(File),
      expect.objectContaining({ upsert: false, contentType: "image/png" }),
    );
    expect(onProgress).toHaveBeenCalledWith(100);
  });
});
