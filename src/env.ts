import { z } from "zod";

/**
 * Variáveis de ambiente validadas sob demanda (lazy), para que o build não
 * quebre por falta de uma variável que só é usada em runtime.
 */

const nonEmpty = z.string().trim().min(1, "não preenchida");
/** Opcional: ausente ou vazia ("VAR=" no .env) viram undefined. */
const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

const schemas = {
  db: z.object({ DATABASE_URL: nonEmpty }),
  auth: z.object({
    SESSION_SECRET: z.string().min(32, "SESSION_SECRET precisa de pelo menos 32 caracteres"),
    AUTH_PASSWORD_HASH: nonEmpty,
  }),
  pluggy: z.object({
    PLUGGY_CLIENT_ID: nonEmpty,
    PLUGGY_CLIENT_SECRET: nonEmpty,
    PLUGGY_ITEM_ID: optional,
  }),
} as const;

type Schemas = typeof schemas;
type Group = keyof Schemas;

const cache = new Map<Group, unknown>();

export function env<G extends Group>(group: G): z.infer<Schemas[G]> {
  if (!cache.has(group)) {
    const parsed = schemas[group].safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`Variáveis de ambiente inválidas (${group}): ${issues}`);
    }
    cache.set(group, parsed.data);
  }
  return cache.get(group) as z.infer<Schemas[G]>;
}
