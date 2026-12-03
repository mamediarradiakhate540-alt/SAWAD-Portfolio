import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminLanguageProvider } from "@/components/admin/admin-language";
const { listMessagesMock, updateStatusMock } = vi.hoisted(() => ({
  listMessagesMock: vi.fn(),
  updateStatusMock: vi.fn(),
}));

vi.mock("@/lib/supabase/contact-messages", () => ({
  listAdminContactMessages: listMessagesMock,
  updateAdminContactMessageStatus: updateStatusMock,
}));

import { PortfolioMessageInbox } from "@/components/admin/portfolio-message-inbox";

const initialMessage = {
  id: "11111111-1111-4111-8111-111111111111",
  sender_name: "Aminata Diallo",
  sender_email: "aminata@example.test",
  subject: "Demande de projet",
  message_body: "Bonjour, je souhaite discuter d’un projet.",
  received_at: "2026-03-01T10:00:00.000Z",
  is_read: false,
  is_archived: false,
};

describe("Portfolio message inbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("marks an opened message as read and refreshes the unread count", async () => {
    const message = { ...initialMessage };
    listMessagesMock.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        messages: [{ ...message }],
        unreadCount: message.is_read ? 0 : 1,
        hasMore: false,
      }),
    );
    updateStatusMock.mockImplementation(({ data }) => {
      message.is_read = data.isRead;
      message.is_archived = data.isArchived;
      return Promise.resolve({ ok: true });
    });

    render(
      <AdminLanguageProvider>
        <PortfolioMessageInbox />
      </AdminLanguageProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Demande de projet/ }));

    await waitFor(() =>
      expect(updateStatusMock).toHaveBeenCalledWith({
        data: {
          id: initialMessage.id,
          isRead: true,
          isArchived: false,
        },
      }),
    );
    expect(await screen.findByRole("button", { name: /Marquer non lu/ })).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByText(
          (_, element) =>
            element?.tagName === "P" &&
            element.textContent?.includes("0 messages non lus") === true,
        ),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText(initialMessage.message_body)).toBeInTheDocument();
  });

  it("archives a selected message and removes it from the inbox", async () => {
    const message = { ...initialMessage };
    listMessagesMock.mockImplementation(({ data }) =>
      Promise.resolve({
        ok: true,
        messages: message.is_archived === data.archived ? [{ ...message }] : [],
        unreadCount: message.is_read || message.is_archived ? 0 : 1,
        hasMore: false,
      }),
    );
    updateStatusMock.mockImplementation(({ data }) => {
      message.is_read = data.isRead;
      message.is_archived = data.isArchived;
      return Promise.resolve({ ok: true });
    });

    render(
      <AdminLanguageProvider>
        <PortfolioMessageInbox />
      </AdminLanguageProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Demande de projet/ }));
    const archiveButton = await screen.findByRole("button", { name: "Archiver" });
    await waitFor(() => expect(archiveButton).not.toBeDisabled());
    fireEvent.click(archiveButton);

    await waitFor(() =>
      expect(updateStatusMock).toHaveBeenLastCalledWith({
        data: {
          id: initialMessage.id,
          isRead: true,
          isArchived: true,
        },
      }),
    );
    expect(await screen.findByText("Aucun message reçu pour le moment.")).toBeInTheDocument();
  });

  it("passes the search term to the server-side message query", async () => {
    listMessagesMock.mockResolvedValue({
      ok: true,
      messages: [],
      unreadCount: 0,
      hasMore: false,
    });
    render(
      <AdminLanguageProvider>
        <PortfolioMessageInbox />
      </AdminLanguageProvider>,
    );

    fireEvent.change(
      await screen.findByRole("searchbox", { name: "Rechercher par nom, e-mail ou sujet" }),
      {
        target: { value: "aminata@example.test" },
      },
    );

    await waitFor(() =>
      expect(listMessagesMock).toHaveBeenLastCalledWith({
        data: {
          archived: false,
          search: "aminata@example.test",
          offset: 0,
        },
      }),
    );
  });
});
