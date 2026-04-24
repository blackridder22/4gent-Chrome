import type { UIMessage } from "ai";
import { z } from "zod";
import { browserContextSchema } from "./context";
import { modelIdSchema } from "./models";
import { quickActionIdSchema } from "./quick-actions";

export const chatRequestSchema = z.object({
  messages: z.array(z.custom<UIMessage>()).min(1),
  modelId: modelIdSchema.optional(),
  context: browserContextSchema.optional(),
  quickActionId: quickActionIdSchema.optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
