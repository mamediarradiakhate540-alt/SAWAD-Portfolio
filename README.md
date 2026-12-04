# Screenshot Perfect Pixels

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a737f305-9c0a-4b51-86ba-358227277d40).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Admin security configuration

Set `VITE_ADMIN_PATH` at build time to a lowercase, single URL segment that is
not used by a public route. The default is `espace-prive-sawad`; `/admin` and
`/admin/login` are not valid Admin entry points. This URL does not replace
Supabase authentication or the existing Admin authorization checks.

The server-side login lockout requires `SUPABASE_SERVICE_ROLE_KEY` and
`ADMIN_RATE_LIMIT_HMAC_SECRET` as server-only secrets. Never prefix either
secret with `VITE_` or expose them to browser code. Apply
`supabase-admin-login-rate-limit.sql` through Lovable/Supabase before enabling
the lockout; it adds a separate table and service-role-only RPC without
changing existing RLS policies or database objects.

As an additional guard for direct calls to Supabase Auth, set the token
endpoint limit to 4 requests per 5 minutes under Supabase Authentication >
Rate Limits. Supabase applies this native limit per IP; review its effect on
token refreshes. The Admin server lockout separately tracks a hashed account
and client IP.
