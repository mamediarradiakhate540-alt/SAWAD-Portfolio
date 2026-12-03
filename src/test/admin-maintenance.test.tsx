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

import { PortfolioSiteControlsManagement } from "@/components/admin/portfolio-site-controls-management";

describe("Portfolio maintenance management", () => {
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

  it("confirms activation and saves the maintenance state to Supabase", async () => {
    getControlsMock
      .mockResolvedValueOnce({
        ok: true,
        controls: { maintenance_enabled: false, professional_status: null },
      })
      .mockResolvedValueOnce({
        ok: true,
        controls: { maintenance_enabled: true, professional_status: null },
      });
    saveControlsMock.mockResolvedValue({
      ok: true,
      controls: {
        maintenance_enabled: true,
        professional_status: null,
      },
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(
      <AdminLanguageProvider>
        <PortfolioSiteControlsManagement />
      </AdminLanguageProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Activer la maintenance" }));

    await waitFor(() =>
      expect(saveControlsMock).toHaveBeenCalledWith({
        data: {
          maintenance_enabled: true,
          professional_status: null,
        },
      }),
    );
    expect(await screen.findByText("ACTIVÉ")).toBeInTheDocument();
  });

  it("does not save when the user cancels activation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <AdminLanguageProvider>
        <PortfolioSiteControlsManagement />
      </AdminLanguageProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Activer la maintenance" }));

    expect(saveControlsMock).not.toHaveBeenCalled();
  });
});
