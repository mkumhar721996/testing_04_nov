# testing_04_nov

## Account registration settings (Core API)

| Setting | Purpose |
| --- | --- |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ENTRA_USER_DOMAIN` | Entra app registration (Graph `User.ReadWrite.All`, admin-consented) used to create users. `ENTRA_USER_DOMAIN` is the verified domain for the user principal name. All unset by default: `POST /auth/register` then answers 503 (fail closed). |
| `TRUST_PROXY_HOPS` | Number of proxies in front of the API. Unset or invalid means 0 (no forwarded header is trusted). Set to `1` behind the load balancer so the per-IP sign-up throttle sees real client addresses. |
| `NODE_ENV=test` with `TEST_AUTH=1` | Selects the in-memory identity provider for tests. Never read in production. |

Run `pnpm migrate` in `services/api` before deploying the API (migration `002_user_profiles.sql`).
