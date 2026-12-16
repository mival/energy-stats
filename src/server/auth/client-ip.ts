import "server-only";
import { headers } from "next/headers";

/** The client IP. The reverse proxy (Traefik in Dokploy) sets X-Real-Ip. */
export async function clientIp() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return h.get("x-real-ip") ?? forwarded ?? "unknown";
}
