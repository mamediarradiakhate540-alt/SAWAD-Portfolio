import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { submitMessageMock } = vi.hoisted(() => ({
  submitMessageMock: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    search: _search,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    children: ReactNode;
    search?: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLocation: (options: { select: (location: { pathname: string }) => unknown }) =>
    options.select({ pathname: "/" }),
}));

vi.mock("@/lib/supabase/contact-messages", () => ({
  submitPublicContactMessage: submitMessageMock,
}));

import { PortfolioShell } from "@/components/portfolio/shell";
import { defaultPortfolioCmsDocument } from "@/lib/portfolio-cms-defaults";

const messageId = "11111111-1111-4111-8111-111111111111";

describe("Public contact form delivery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("crypto", { randomUUID: () => messageId });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true }),
      }),
    );
  });

  it("retries a failed inbox save without sending the accepted Formspree email again", async () => {
    submitMessageMock
      .mockResolvedValueOnce({
        ok: false,
        code: "unavailable",
        message: "Inbox unavailable",
      })
      .mockResolvedValueOnce({ ok: true, id: messageId });

    const { container } = render(
      <PortfolioShell cmsContent={defaultPortfolioCmsDocument} siteControls={null}>
        <div />
      </PortfolioShell>,
    );
    const form = container.querySelector("form.contact-form-fields");
    const nameInput = container.querySelector<HTMLInputElement>('input[name="name"]');
    const emailInput = container.querySelector<HTMLInputElement>('input[name="email"]');
    const subjectInput = container.querySelector<HTMLInputElement>('input[name="_subject"]');
    const messageInput = container.querySelector<HTMLTextAreaElement>('textarea[name="message"]');

    if (!form || !nameInput || !emailInput || !subjectInput || !messageInput) {
      throw new Error("The public contact form fields were not rendered.");
    }

    fireEvent.change(nameInput, { target: { value: "Aminata Diallo" } });
    fireEvent.change(emailInput, { target: { value: "aminata@example.test" } });
    fireEvent.change(subjectInput, { target: { value: "Demande de projet" } });
    fireEvent.change(messageInput, { target: { value: "Bonjour, voici mon message." } });
    fireEvent.submit(form);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Le message a bien été envoyé par e-mail",
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      "https://formspree.io/f/maeozpke",
      expect.objectContaining({ method: "POST" }),
    );
    expect(submitMessageMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({ id: messageId }),
      }),
    );

    fireEvent.submit(form);

    await waitFor(() =>
      expect(
        screen.getByText(defaultPortfolioCmsDocument.pages.fr.contact.formSent),
      ).toBeInTheDocument(),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(submitMessageMock).toHaveBeenCalledTimes(2);
    expect(submitMessageMock.mock.calls[0]?.[0]).toEqual(submitMessageMock.mock.calls[1]?.[0]);
  });
});
