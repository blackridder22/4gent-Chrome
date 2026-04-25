import { z } from "zod";
import { cloudProviderSchema, type CloudProvider } from "./models";

export const providerCredentialSchema = z.object({
  provider: cloudProviderSchema,
  apiKey: z.string().trim().min(1),
  source: z.literal("chrome-storage"),
});

export type ProviderCredential = z.infer<typeof providerCredentialSchema>;
export type ProviderApiKeys = Partial<Record<CloudProvider, string>>;
