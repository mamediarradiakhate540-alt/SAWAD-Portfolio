import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAdminPortfolioContentMock, saveAdminPortfolioContentMock } = vi.hoisted(() => ({
  getAdminPortfolioContentMock: vi.fn(),
  saveAdminPortfolioContentMock: vi.fn(),
}));

vi.mock("@/lib/supabase/portfolio-content-functions", () => ({
  getAdminPortfolioContent: getAdminPortfolioContentMock,
  publishAdminPortfolioContent: vi.fn(),
  saveAdminPortfolioContent: saveAdminPortfolioContentMock,
}));

import { PortfolioContentManagement } from "@/components/admin/portfolio-content-management";
import {
  clonePortfolioCmsDocument,
  defaultPortfolioCmsDocument,
} from "@/lib/portfolio-cms-defaults";

describe("PortfolioContentManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminPortfolioContentMock.mockResolvedValue({
      ok: true,
      draft: clonePortfolioCmsDocument(defaultPortfolioCmsDocument),
      published: clonePortfolioCmsDocument(defaultPortfolioCmsDocument),
      updatedAt: "2026-03-22T12:00:00.000Z",
    });
    saveAdminPortfolioContentMock.mockResolvedValue({
      ok: true,
      updatedAt: "2026-03-22T12:01:00.000Z",
    });
  });

  it("saves social profile changes from form events", async () => {
    render(<PortfolioContentManagement section="contact" />);

    const [activeCheckbox] = await screen.findAllByRole("checkbox", { name: "Affiché" });
    expect(activeCheckbox).toBeDefined();
    if (!activeCheckbox) throw new Error("No social profile visibility checkbox was rendered.");
    const [prioritySelect] = screen.getAllByLabelText("Position");
    expect(prioritySelect).toBeDefined();
    if (!prioritySelect) throw new Error("No social profile priority selector was rendered.");

    fireEvent.click(activeCheckbox);
    fireEvent.change(prioritySelect, { target: { value: "secondary" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le brouillon" }));

    await waitFor(() => expect(saveAdminPortfolioContentMock).toHaveBeenCalledTimes(1));
    const savedDocument = saveAdminPortfolioContentMock.mock.calls[0]?.[0].data.content;
    expect(savedDocument.site.socialProfiles[0]?.is_active).toBe(false);
    expect(savedDocument.site.socialProfiles[0]?.priority).toBe("secondary");
  });
});
