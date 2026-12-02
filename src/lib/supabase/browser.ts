import { createBrowserClient } from "@supabase/ssr";

function getSupabaseConfig() {
  const url: string | undefined = import.meta.env["VITE_SUPABASE_URL"];
  const key: string | undefined =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    import.meta.env["VITE_SUPABASE_ANON_KEY"];

  if (!url) {
    throw new Error("Missing required environment variable: VITE_SUPABASE_URL");
  }

  if (!key) {
    throw new Error(
      "Missing required public Supabase key: set VITE_SUPABASE_PUBLISHABLE_KEY or VITE_SUPABASE_ANON_KEY",
    );
  }

  return { url, key };
}

export function getSupabaseBrowserClient() {
  if (typeof window === "undefined") {
    throw new Error("The Supabase browser client can only be initialized in a browser.");
  }

  const { url, key } = getSupabaseConfig();
  return createBrowserClient(url, key);
}
