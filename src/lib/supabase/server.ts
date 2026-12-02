import { createServerClient } from "@supabase/ssr";
import {
  getCookies,
  getResponseHeaders,
  setCookie,
} from "@tanstack/react-start/server";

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

export function createSupabaseServerClient() {
  const { url, key } = getSupabaseConfig();

  return createServerClient(url, key, {
    cookies: {
      getAll: () =>
        Object.entries(getCookies()).map(([name, value]) => ({ name, value })),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value, options } of cookiesToSet) {
          setCookie(name, value, options);
        }

        const responseHeaders = getResponseHeaders();
        for (const [name, value] of Object.entries(headers)) {
          responseHeaders.set(name, value);
        }
      },
    },
  });
}
