import "server-only";
import { env } from "@/env";
import { PluggyClient } from "./client";

export * from "./client";
export type * from "./types";

const globalForPluggy = globalThis as unknown as { __coinlyPluggy?: PluggyClient };

/** Client compartilhado (mantém a apiKey em cache entre invocações quentes). */
export function getPluggy(): PluggyClient {
  if (!globalForPluggy.__coinlyPluggy) {
    const { PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET } = env("pluggy");
    globalForPluggy.__coinlyPluggy = new PluggyClient({
      clientId: PLUGGY_CLIENT_ID,
      clientSecret: PLUGGY_CLIENT_SECRET,
    });
  }
  return globalForPluggy.__coinlyPluggy;
}
