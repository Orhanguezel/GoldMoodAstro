// src/modules/_shared/swagger-helpers.ts
// Swagger / OpenAPI schema helpers

import { z } from 'zod';

/** Bearer token security definition for Swagger */
export const authSecurity = [{ bearerAuth: [] }];

/**
 * Zod schema → Fastify-uyumlu JSON Schema objesi.
 */
export function fromZodSchema(schema: z.ZodType, title?: string): Record<string, unknown> {
  const { $schema: _dialect, ...jsonSchema } = z.toJSONSchema(schema, { target: 'draft-7', io: 'input', unrepresentable: 'any' });
  return title ? { ...jsonSchema, title } : jsonSchema;
}
