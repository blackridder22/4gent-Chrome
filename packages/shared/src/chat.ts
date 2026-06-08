import type { UIMessage } from "ai";
import { z } from "zod";
import { browserContextSchema } from "./context";
import { providerCredentialSchema } from "./credentials";
import { memoryCredentialSchema, personalizationMemorySchema } from "./memory";
import { modelIdSchema } from "./models";
import { quickActionIdSchema } from "./quick-actions";
import { reasoningEffortSchema } from "./reasoning";
import {
  agentToolNameSchema,
  toolPolicySchema,
  webToolCredentialSchema,
  webToolSettingsSchema,
} from "./tools";

export const currentDateTimeSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}:\d{2}$/),
  weekday: z.string().min(1),
});

export const chatRequestSchema = z.object({
  messages: z.array(z.custom<UIMessage>()).min(1),
  modelId: modelIdSchema.optional(),
  currentDateTime: currentDateTimeSchema.optional(),
  context: browserContextSchema.optional(),
  quickActionId: quickActionIdSchema.optional(),
  credential: providerCredentialSchema.optional(),
  imageCredential: providerCredentialSchema.optional(),
  webToolCredentials: z.array(webToolCredentialSchema).optional(),
  webToolSettings: webToolSettingsSchema.optional(),
  memory: personalizationMemorySchema.optional(),
  memoryCredential: memoryCredentialSchema.optional(),
  toolPolicy: toolPolicySchema.optional(),
  activeTools: z.array(agentToolNameSchema).optional(),
  reasoningEffort: reasoningEffortSchema.optional(),
  chromeToolsRequested: z.boolean().optional(),
  chromeToolsAvailable: z.boolean().optional(),
  chromeToolWorkflowPreferred: z.boolean().optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type CurrentDateTime = z.infer<typeof currentDateTimeSchema>;
