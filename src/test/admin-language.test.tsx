import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { AdminLanguageProvider, useAdminLanguage } from "@/components/admin/admin-language";

const savedValues = new Map<string, string>();
const localStorageMock = {
  clear: () => savedValues.clear(),
  getItem: (key: string) => savedValues.get(key) ?? null,
  setItem: (key: string, value: string) => savedValues.set(key, value),
};

function LanguageProbe() {
  const { language, setLanguage, t } = useAdminLanguage();

  return (
    <div>
      <button onClick={() => setLanguage("en")} type="button">
        English
      </button>
      <button onClick={() => setLanguage("fr")} type="button">
        Français
      </button>
      <p>{t("Statistiques")}</p>
      <p>{t("Visites au total")}</p>
      <span>{language}</span>
    </div>
  );
}

function renderProbe() {
  return render(
    <AdminLanguageProvider>
      <LanguageProbe />
    </AdminLanguageProvider>,
  );
}

describe("Admin language", () => {
  beforeEach(() => {
    localStorageMock.clear();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: localStorageMock,
    });
    document.documentElement.lang = "fr";
  });

  it("translates the statistics interface and restores the selected language", async () => {
    const firstRender = renderProbe();
    expect(await screen.findByText("Statistiques")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(await screen.findByText("Statistics")).toBeInTheDocument();
    expect(screen.getByText("Total visits")).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
    expect(window.localStorage.getItem("sawad-admin-language")).toBe("en");

    firstRender.unmount();
    renderProbe();
    expect(await screen.findByText("Statistics")).toBeInTheDocument();
  });

  it("switches back to French", async () => {
    window.localStorage.setItem("sawad-admin-language", "en");
    renderProbe();

    fireEvent.click(await screen.findByRole("button", { name: "Français" }));
    expect(await screen.findByText("Statistiques")).toBeInTheDocument();
    expect(screen.getByText("Visites au total")).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe("fr"));
  });
});
