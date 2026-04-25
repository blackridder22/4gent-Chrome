import type { UIMessage } from "ai";
import { z } from "zod";
import { browserContextSchema } from "./context";
import { providerCredentialSchema } from "./credentials";
import { personalizationMemorySchema } from "./memory";
import { modelIdSchema } from "./models";
import { quickActionIdSchema } from "./quick-actions";
import { reasoningEffortSchema } from "./reasoning";
import { agentToolNameSchema, toolPolicySchema } from "./tools";

export const chatRequestSchema = z.object({
  messages: z.array(z.custom<UIMessage>()).min(1),
  modelId: modelIdSchema.optional(),
  context: browserContextSchema.optional(),
  quickActionId: quickActionIdSchema.optional(),
  credential: providerCredentialSchema.optional(),
  memory: personalizationMemorySchema.optional(),
  toolPolicy: toolPolicySchema.optional(),
  activeTools: z.array(agentToolNameSchema).optional(),
  reasoningEffort: reasoningEffortSchema.optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
