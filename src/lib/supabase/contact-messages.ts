import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

import { requireAdminMiddleware } from "./admin-middleware";
import { createSupabaseServerClient } from "./server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const pageSize = 50;

export type AdminContactMessage = {
  id: string;
  sender_name: string;
  sender_email: string;
  subject: string;
  message_body: string;
  received_at: string;
  is_read: boolean;
  is_archived: boolean;
};

type PublicContactSubmission = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  honeypot: string;
};

type ContactMessagesFailure = {
  ok: false;
  code: "invalid_input" | "rate_limited" | "unavailable" | "not_found";
  message: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeSingleLine(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function parsePublicContactSubmission(value: unknown): PublicContactSubmission | null {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !uuidPattern.test(value["id"]) ||
    typeof value["name"] !== "string" ||
    typeof value["email"] !== "string" ||
    typeof value["subject"] !== "string" ||
    typeof value["message"] !== "string" ||
    typeof value["honeypot"] !== "string"
  ) {
    return null;
  }

  const name = normalizeSingleLine(value["name"]);
  const email = value["email"].trim().toLowerCase();
  const subject = normalizeSingleLine(value["subject"]);
  const message = value["message"].trim();
  const honeypot = value["honeypot"].trim();

  if (
    name.length < 1 ||
    name.length > 120 ||
    email.length > 254 ||
    !emailPattern.test(email) ||
    subject.length < 1 ||
    subject.length > 160 ||
    message.length < 1 ||
    message.length > 10000 ||
    honeypot.length > 200
  ) {
    return null;
  }

  return { id: value["id"], name, email, subject, message, honeypot };
}

function parseMessageListInput(value: unknown) {
  if (
    !isRecord(value) ||
    typeof value["archived"] !== "boolean" ||
    typeof value["search"] !== "string" ||
    typeof value["offset"] !== "number" ||
    !Number.isInteger(value["offset"]) ||
    value["offset"] < 0 ||
    value["offset"] > 50000
  ) {
    return null;
  }

  return {
    archived: value["archived"],
    search: value["search"].trim().slice(0, 120),
    offset: value["offset"],
  };
}

function parseMessageStatusInput(value: unknown) {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !uuidPattern.test(value["id"]) ||
    typeof value["isRead"] !== "boolean" ||
    typeof value["isArchived"] !== "boolean"
  ) {
    return null;
  }

  return {
    id: value["id"],
    isRead: value["isRead"],
    isArchived: value["isArchived"],
  };
}

function parseAdminContactMessage(value: unknown): AdminContactMessage | null {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !uuidPattern.test(value["id"]) ||
    typeof value["sender_name"] !== "string" ||
    typeof value["sender_email"] !== "string" ||
    typeof value["subject"] !== "string" ||
    typeof value["message_body"] !== "string" ||
    typeof value["received_at"] !== "string" ||
    !Number.isFinite(Date.parse(value["received_at"])) ||
    typeof value["is_read"] !== "boolean" ||
    typeof value["is_archived"] !== "boolean"
  ) {
    return null;
  }

  return {
    id: value["id"],
    sender_name: value["sender_name"],
    sender_email: value["sender_email"],
    subject: value["subject"],
    message_body: value["message_body"],
    received_at: value["received_at"],
    is_read: value["is_read"],
    is_archived: value["is_archived"],
  };
}

export const submitPublicContactMessage = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parsePublicContactSubmission(input))
  .handler(async ({ data }): Promise<{ ok: true; id: string } | ContactMessagesFailure> => {
    if (!data) {
      setResponseStatus(400);
      return {
        ok: false,
        code: "invalid_input",
        message: "Vérifiez les champs du formulaire et réessayez.",
      };
    }

    if (data.honeypot) {
      setResponseStatus(400);
      return {
        ok: false,
        code: "invalid_input",
        message: "Le formulaire n’a pas pu être traité.",
      };
    }

    try {
      const { data: savedId, error } = await createSupabaseServerClient().rpc(
        "submit_sawad_contact_message",
        {
          p_message_id: data.id,
          p_sender_name: data.name,
          p_sender_email: data.email,
          p_subject: data.subject,
          p_message_body: data.message,
          p_honeypot: data.honeypot,
        },
      );

      if (error) {
        const code = error.code;
        console.error("Contact message storage failed", { messageId: data.id, code });
        if (code === "P0001") {
          setResponseStatus(429);
          return {
            ok: false,
            code: "rate_limited",
            message: "Trop de messages ont été envoyés récemment. Réessayez plus tard.",
          };
        }
        if (code === "22023") {
          setResponseStatus(400);
          return {
            ok: false,
            code: "invalid_input",
            message: "Le formulaire contient des données invalides.",
          };
        }
        setResponseStatus(503);
        return {
          ok: false,
          code: "unavailable",
          message: "L’enregistrement Admin est momentanément indisponible.",
        };
      }

      if (savedId !== data.id) {
        console.error("Contact message storage returned an unexpected identifier", {
          messageId: data.id,
        });
        setResponseStatus(503);
        return {
          ok: false,
          code: "unavailable",
          message: "L’enregistrement Admin n’a pas été confirmé.",
        };
      }

      return { ok: true, id: savedId };
    } catch (error) {
      console.error("Contact message storage request failed", {
        messageId: data.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "L’enregistrement Admin est momentanément indisponible.",
      };
    }
  });

export const listAdminContactMessages = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => parseMessageListInput(input))
  .handler(
    async ({
      data,
    }): Promise<
      | { ok: true; messages: AdminContactMessage[]; unreadCount: number; hasMore: boolean }
      | ContactMessagesFailure
    > => {
      if (!data) {
        setResponseStatus(400);
        return {
          ok: false,
          code: "invalid_input",
          message: "La recherche de messages est invalide.",
        };
      }

      try {
        const supabase = createSupabaseServerClient();
        const [messageResult, unreadResult] = await Promise.all([
          supabase.rpc("list_sawad_admin_contact_messages", {
            p_is_archived: data.archived,
            p_search: data.search,
            p_limit: pageSize,
            p_offset: data.offset,
          }),
          supabase
            .from("portfolio_contact_messages")
            .select("id", { count: "exact", head: true })
            .eq("is_archived", false)
            .eq("is_read", false),
        ]);

        if (messageResult.error || unreadResult.error) {
          const code = messageResult.error?.code ?? unreadResult.error?.code;
          console.error("Admin contact message query failed", {
            listRpcCode: messageResult.error?.code,
            unreadQueryCode: unreadResult.error?.code,
          });
          setResponseStatus(code === "42501" ? 403 : 503);
          const schemaUnavailable =
            code === "PGRST202" || code === "PGRST205" || code === "42P01" || code === "42883";
          return {
            ok: false,
            code: "unavailable",
            message: schemaUnavailable
              ? "La messagerie SQL est absente ou pas encore visible dans le cache Supabase. Exécutez supabase-contact-messages.sql ou rechargez le schéma PostgREST."
              : code === "42501"
                ? "L’accès à la messagerie a été refusé par Supabase."
                : "Les messages n’ont pas pu être chargés depuis Supabase.",
          };
        }

        if (!Array.isArray(messageResult.data)) {
          console.error("Admin contact message query returned an invalid response");
          setResponseStatus(503);
          return {
            ok: false,
            code: "unavailable",
            message: "Supabase a renvoyé une réponse de messagerie invalide.",
          };
        }

        const messages = messageResult.data.map(parseAdminContactMessage);
        const totalCount = Number(
          isRecord(messageResult.data[0]) ? messageResult.data[0]["total_count"] : 0,
        );
        if (
          messages.some((message) => message === null) ||
          !Number.isSafeInteger(totalCount) ||
          totalCount < 0
        ) {
          console.error("Admin contact message query returned invalid message data");
          setResponseStatus(503);
          return {
            ok: false,
            code: "unavailable",
            message: "Supabase a renvoyé des messages au format invalide.",
          };
        }

        const validMessages = messages as AdminContactMessage[];
        return {
          ok: true,
          messages: validMessages,
          unreadCount: unreadResult.count ?? 0,
          hasMore: data.offset + validMessages.length < totalCount,
        };
      } catch (error) {
        console.error("Admin contact message request failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        setResponseStatus(503);
        return {
          ok: false,
          code: "unavailable",
          message: "La messagerie Admin est momentanément indisponible.",
        };
      }
    },
  );

export const updateAdminContactMessageStatus = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => parseMessageStatusInput(input))
  .handler(async ({ data }): Promise<{ ok: true } | ContactMessagesFailure> => {
    if (!data) {
      setResponseStatus(400);
      return {
        ok: false,
        code: "invalid_input",
        message: "Le statut du message est invalide.",
      };
    }

    try {
      const { data: updated, error } = await createSupabaseServerClient()
        .from("portfolio_contact_messages")
        .update({ is_read: data.isRead, is_archived: data.isArchived })
        .eq("id", data.id)
        .select("id")
        .maybeSingle();

      if (error) {
        const code = error.code;
        console.error("Admin contact message update failed", { messageId: data.id, code });
        setResponseStatus(code === "42501" ? 403 : 503);
        return {
          ok: false,
          code: "unavailable",
          message:
            code === "PGRST205" || code === "42P01"
              ? "La table de messagerie est absente du schéma Supabase. Exécutez supabase-contact-messages.sql."
              : "Le statut du message n’a pas pu être enregistré.",
        };
      }
      if (!updated) {
        setResponseStatus(404);
        return {
          ok: false,
          code: "not_found",
          message: "Ce message n’est plus disponible dans la messagerie.",
        };
      }

      return { ok: true };
    } catch (error) {
      console.error("Admin contact message update request failed", {
        messageId: data.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "La mise à jour du message a échoué.",
      };
    }
  });
