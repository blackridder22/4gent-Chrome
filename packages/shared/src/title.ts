import { z } from "zod";
import { providerCredentialSchema } from "./credentials";
import { modelIdSchema } from "./models";

export const titleRequestSchema = z.object({
  modelId: modelIdSchema.optional(),
  userText: z.string().min(1).max(1200),
  assistantText: z.string().max(1600).optional(),
  credential: providerCredentialSchema.optional(),
});

export type TitleRequest = z.infer<typeof titleRequestSchema>;
