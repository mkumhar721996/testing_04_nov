import type { NestExpressApplication } from '@nestjs/platform-express';

// TRUST_PROXY_HOPS is the number of proxies (for example the load balancer) in front of the API.
// Unset or invalid means 0: no forwarded header is trusted, so a caller cannot forge its address.
export function applyTrustProxy(
  app: NestExpressApplication,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const raw = env.TRUST_PROXY_HOPS;
  const hops = raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : 0;
  app.set('trust proxy', hops);
}
