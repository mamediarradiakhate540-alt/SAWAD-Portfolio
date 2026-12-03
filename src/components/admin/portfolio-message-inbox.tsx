import { useEffect, useState } from "react";
import { Archive, Inbox, Mail, MailOpen, RotateCcw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  listAdminContactMessages,
  updateAdminContactMessageStatus,
  type AdminContactMessage,
} from "@/lib/supabase/contact-messages";

type LoadState = "loading" | "ready" | "error";
const pageSize = 50;

function formatReceivedAt(value: string, language: "fr" | "en") {
  return new Intl.DateTimeFormat(language === "fr" ? "fr-FR" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function PortfolioMessageInbox() {
  const { language, t } = useAdminLanguage();
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [messages, setMessages] = useState<AdminContactMessage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    setLoadError(null);

    void listAdminContactMessages({
      data: { archived, search, offset },
    })
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setLoadState("error");
          setLoadError(result.message);
          return;
        }

        setMessages((current) => {
          if (offset === 0) return result.messages;
          const existingIds = new Set(current.map((message) => message.id));
          return [...current, ...result.messages.filter((message) => !existingIds.has(message.id))];
        });
        setUnreadCount(result.unreadCount);
        setHasMore(result.hasMore);
        setLoadState("ready");
      })
      .catch(() => {
        if (!active) return;
        setLoadState("error");
        setLoadError("La messagerie Admin n’a pas pu joindre Supabase.");
      });

    return () => {
      active = false;
    };
  }, [archived, offset, reloadKey, search]);

  const selectedMessage = messages.find((message) => message.id === selectedId) ?? null;

  async function saveStatus(message: AdminContactMessage, isRead: boolean, isArchived: boolean) {
    if (pendingActionId) return;
    setPendingActionId(message.id);
    setActionError(null);

    try {
      const result = await updateAdminContactMessageStatus({
        data: { id: message.id, isRead, isArchived },
      });
      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      if (isArchived === archived) {
        setMessages((current) =>
          current.map((item) =>
            item.id === message.id ? { ...item, is_read: isRead, is_archived: isArchived } : item,
          ),
        );
        setSelectedId(message.id);
      } else {
        setMessages((current) => current.filter((item) => item.id !== message.id));
        setSelectedId(null);
      }
      setOffset(0);
      setReloadKey((key) => key + 1);
    } catch {
      setActionError("Le statut du message n’a pas pu être enregistré.");
    } finally {
      setPendingActionId(null);
    }
  }

  function openMessage(message: AdminContactMessage) {
    if (pendingActionId) return;
    setSelectedId(message.id);
    setActionError(null);
    if (!message.is_read) {
      void saveStatus(message, true, message.is_archived);
    }
  }

  function changeView(nextArchived: boolean) {
    setArchived(nextArchived);
    setOffset(0);
    setMessages([]);
    setHasMore(false);
    setSelectedId(null);
    setActionError(null);
  }

  function changeSearch(value: string) {
    setSearch(value);
    setOffset(0);
    setMessages([]);
    setHasMore(false);
    setSelectedId(null);
    setActionError(null);
  }

  return (
    <section aria-labelledby="message-inbox-title">
      <p className="text-xs uppercase tracking-[0.16em] text-[#6B6B6B]">{t("Communication")}</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl" id="message-inbox-title">
            {t("Messagerie")}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6B6B6B]">
            {t("Les messages du formulaire de contact, enregistrés dans Supabase.")}
          </p>
        </div>
        <p className="border border-[#E8E8E8] px-4 py-3 text-sm" aria-live="polite">
          <strong>{unreadCount}</strong>{" "}
          {t(unreadCount === 1 ? "message non lu" : "messages non lus")}
        </p>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Button
          aria-pressed={!archived}
          className="border border-[#000000] px-4 py-2 text-[#000000] hover:bg-[#F7F7F7]"
          onClick={() => changeView(false)}
          type="button"
          variant="plain"
        >
          <Inbox aria-hidden="true" />
          {t("Boîte de réception")}
        </Button>
        <Button
          aria-pressed={archived}
          className="border border-[#000000] px-4 py-2 text-[#000000] hover:bg-[#F7F7F7]"
          onClick={() => changeView(true)}
          type="button"
          variant="plain"
        >
          <Archive aria-hidden="true" />
          {t("Archivés")}
        </Button>
        <label className="ml-auto flex min-w-[min(100%,20rem)] flex-1 items-center gap-2 border border-[#E8E8E8] px-3 py-2">
          <Search aria-hidden="true" className="size-4 shrink-0 text-[#6B6B6B]" />
          <span className="sr-only">{t("Rechercher par nom, e-mail ou sujet")}</span>
          <input
            aria-label={t("Rechercher par nom, e-mail ou sujet")}
            className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none"
            onChange={(event) => changeSearch(event.currentTarget.value)}
            placeholder={t("Nom, e-mail ou sujet")}
            type="search"
            value={search}
          />
        </label>
      </div>

      {actionError && (
        <p className="mt-4 border border-[#6B6B6B] p-4 text-sm" role="alert">
          {actionError}
        </p>
      )}

      <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.4fr)]">
        <section aria-label={t(archived ? "Messages archivés" : "Messages reçus")}>
          {loadState === "loading" && messages.length === 0 && (
            <p className="border border-[#E8E8E8] p-6 text-sm text-[#6B6B6B]" role="status">
              {t("Chargement des messages…")}
            </p>
          )}
          {loadState === "error" && (
            <div className="border border-[#6B6B6B] p-5" role="alert">
              <p className="text-sm">{loadError}</p>
              <Button
                className="mt-4 border border-[#000000] px-3 py-2 text-[#000000]"
                onClick={() => {
                  setOffset(0);
                  setReloadKey((key) => key + 1);
                }}
                type="button"
                variant="plain"
              >
                {t("Réessayer")}
              </Button>
            </div>
          )}
          {loadState === "ready" && messages.length === 0 && (
            <p className="border border-[#E8E8E8] p-6 text-sm text-[#6B6B6B]">
              {search
                ? t("Aucun message ne correspond à la recherche.")
                : archived
                  ? t("Aucun message archivé.")
                  : t("Aucun message reçu pour le moment.")}
            </p>
          )}
          {messages.length > 0 && (
            <ul className="divide-y divide-[#E8E8E8] border border-[#E8E8E8]">
              {messages.map((message) => (
                <li key={message.id}>
                  <button
                    aria-pressed={selectedId === message.id}
                    className={`block w-full px-4 py-4 text-left transition-colors hover:bg-[#F7F7F7] ${
                      selectedId === message.id ? "bg-[#F7F7F7]" : "bg-[#FFFFFF]"
                    }`}
                    disabled={pendingActionId === message.id}
                    onClick={() => openMessage(message)}
                    type="button"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {message.subject}
                        </span>
                        <span className="mt-1 block truncate text-xs text-[#6B6B6B]">
                          {message.sender_name} · {message.sender_email}
                        </span>
                      </span>
                      {!message.is_read && (
                        <span className="shrink-0 border border-[#000000] px-2 py-1 text-[10px]">
                          {t("Non lu")}
                        </span>
                      )}
                    </span>
                    <time
                      className="mt-3 block text-xs text-[#6B6B6B]"
                      dateTime={message.received_at}
                    >
                      {formatReceivedAt(message.received_at, language)}
                    </time>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hasMore && (
            <Button
              className="mt-3 w-full border border-[#E8E8E8] px-4 py-3 text-[#000000] hover:bg-[#F7F7F7]"
              disabled={loadState === "loading"}
              onClick={() => setOffset(messages.length)}
              type="button"
              variant="plain"
            >
              {loadState === "loading" ? t("Chargement…") : t("Charger plus de messages")}
            </Button>
          )}
        </section>

        <section
          aria-label={t("Détail du message")}
          className="min-h-64 border border-[#E8E8E8] p-5 sm:p-7"
        >
          {!selectedMessage ? (
            <div className="flex min-h-52 flex-col items-center justify-center text-center text-[#6B6B6B]">
              <Mail aria-hidden="true" className="size-7" />
              <p className="mt-3 text-sm">{t("Sélectionnez un message pour le lire.")}</p>
            </div>
          ) : (
            <article>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8E8E8] pb-5">
                <div className="min-w-0">
                  <h2 className="break-words text-xl font-semibold">{selectedMessage.subject}</h2>
                  <p className="mt-3 break-words text-sm">{selectedMessage.sender_name}</p>
                  <a
                    className="mt-1 inline-block break-all text-sm text-[#6B6B6B] underline underline-offset-2"
                    href={`mailto:${selectedMessage.sender_email}`}
                  >
                    {selectedMessage.sender_email}
                  </a>
                  <time
                    className="mt-3 block text-xs text-[#6B6B6B]"
                    dateTime={selectedMessage.received_at}
                  >
                    {t("Reçu le")} {formatReceivedAt(selectedMessage.received_at, language)}
                  </time>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="border border-[#E8E8E8] px-3 py-2 text-xs text-[#000000] hover:bg-[#F7F7F7]"
                    disabled={pendingActionId === selectedMessage.id}
                    onClick={() =>
                      void saveStatus(
                        selectedMessage,
                        !selectedMessage.is_read,
                        selectedMessage.is_archived,
                      )
                    }
                    type="button"
                    variant="plain"
                  >
                    {selectedMessage.is_read ? (
                      <Mail aria-hidden="true" />
                    ) : (
                      <MailOpen aria-hidden="true" />
                    )}
                    {t(selectedMessage.is_read ? "Marquer non lu" : "Marquer comme lu")}
                  </Button>
                  <Button
                    className="border border-[#E8E8E8] px-3 py-2 text-xs text-[#000000] hover:bg-[#F7F7F7]"
                    disabled={pendingActionId === selectedMessage.id}
                    onClick={() =>
                      void saveStatus(
                        selectedMessage,
                        selectedMessage.is_read,
                        !selectedMessage.is_archived,
                      )
                    }
                    type="button"
                    variant="plain"
                  >
                    {archived ? <RotateCcw aria-hidden="true" /> : <Archive aria-hidden="true" />}
                    {t(archived ? "Désarchiver" : "Archiver")}
                  </Button>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words pt-6 text-sm leading-7">
                {selectedMessage.message_body}
              </p>
            </article>
          )}
        </section>
      </div>
    </section>
  );
}
