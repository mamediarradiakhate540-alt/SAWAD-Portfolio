import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminLanguageProvider } from "@/components/admin/admin-language";
const { getControlsMock, saveControlsMock } = vi.hoisted(() => ({
  getControlsMock: vi.fn(),
  saveControlsMock: vi.fn(),
}));

vi.mock("@/lib/supabase/portfolio-site-controls", () => ({
  getAdminPortfolioSiteControls: getControlsMock,
  saveAdminPortfolioSiteControls: saveControlsMock,
}));

import { PortfolioBadgeManagement } from "@/components/admin/portfolio-badge-management";

describe("Portfolio badge management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getControlsMock.mockResolvedValue({
      ok: true,
      controls: {
        maintenance_enabled: false,
        professional_status: null,
      },
    });
  });

  it("saves a selected professional status", async () => {
    saveControlsMock.mockResolvedValue({
      ok: true,
      controls: {
        maintenance_enabled: false,
        professional_status: "available",
      },
    });
    render(
      <AdminLanguageProvider>
        <PortfolioBadgeManagement />
      </AdminLanguageProvider>,
    );

    fireEvent.change(await screen.findByLabelText("Statut à afficher"), {
      target: { value: "available" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le badge" }));

    await waitFor(() =>
      expect(saveControlsMock).toHaveBeenCalledWith({
        data: {
          maintenance_enabled: false,
          professional_status: "available",
        },
      }),
    );
  });

  it("can remove the badge", async () => {
    getControlsMock.mockResolvedValue({
      ok: true,
      controls: {
        maintenance_enabled: false,
        professional_status: "employed",
      },
    });
    saveControlsMock.mockResolvedValue({
      ok: true,
      controls: {
        maintenance_enabled: false,
        professional_status: null,
      },
    });
    render(
      <AdminLanguageProvider>
        <PortfolioBadgeManagement />
      </AdminLanguageProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Retirer le badge" }));

    await waitFor(() =>
      expect(saveControlsMock).toHaveBeenCalledWith({
        data: {
          maintenance_enabled: false,
          professional_status: null,
        },
      }),
    );
  });

  it("shows the saved badge as a colored status", async () => {
    getControlsMock.mockResolvedValue({
      ok: true,
      controls: {
        maintenance_enabled: false,
        professional_status: "freelance",
      },
    });
    render(
      <AdminLanguageProvider>
        <PortfolioBadgeManagement />
      </AdminLanguageProvider>,
    );

    const status = await screen.findByText("Disponible en freelance", { selector: "p" });
    expect(status.classList.contains("professional-status-badge")).toBe(true);
    expect(status.getAttribute("data-status")).toBe("freelance");
  });
});
