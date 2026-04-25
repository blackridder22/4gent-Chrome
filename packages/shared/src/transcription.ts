import { z } from "zod";
import { providerCredentialSchema } from "./credentials";

export const transcriptionRequestSchema = z.object({
  audio: z.string().min(1),
  mediaType: z.string().trim().min(1).optional(),
  credential: providerCredentialSchema.optional(),
});

export const transcriptionResponseSchema = z.object({
  text: z.string(),
  language: z.string().optional(),
  durationInSeconds: z.number().optional(),
});

export type TranscriptionRequest = z.infer<typeof transcriptionRequestSchema>;
export type TranscriptionResponse = z.infer<typeof transcriptionResponseSchema>;
