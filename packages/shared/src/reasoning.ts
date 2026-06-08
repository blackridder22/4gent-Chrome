import { z } from "zod";
import { getModelProvider, toNativeModelName, type ModelId } from "./models";

export const reasoningEfforts = [
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;

export const reasoningEffortSchema = z.enum(reasoningEfforts);

export type ReasoningEffort = (typeof reasoningEfforts)[number];

export type ReasoningControlKind = "effort" | "toggle" | "none";

export type ReasoningCapability = {
  kind: ReasoningControlKind;
  options: ReasoningEffort[];
  defaultEffort?: ReasoningEffort;
};

export function isReasoningModelId(modelId: ModelId) {
  return getReasoningCapability(modelId).kind !== "none";
}

export function getReasoningCapability(modelId: ModelId): ReasoningCapability {
  const nativeModelName = toNativeModelName(modelId).toLowerCase();
  const provider = getModelProvider(modelId);

  if (provider === "ollama") {
    return {
      kind: "toggle",
      options: ["medium"],
      defaultEffort: "medium",
    };
  }

  if (provider === "openai") {
    if (!/^(o\d|gpt-5|gpt-[5-9])/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    const options: ReasoningEffort[] = nativeModelName.includes("gpt-5.1")
      ? ["minimal", "low", "medium", "high", "xhigh"]
      : ["minimal", "low", "medium", "high"];

    return {
      kind: "effort",
      options,
      defaultEffort: defaultEffortFromOptions(options),
    };
  }

  if (provider === "deepseek") {
    if (!/reason|r1|thinking|v4/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    const options: ReasoningEffort[] = ["low", "medium", "high", "xhigh", "max"];

    return {
      kind: "effort",
      options,
      defaultEffort: defaultEffortFromOptions(options),
    };
  }

  if (provider === "mistral") {
    if (!/magistral|reasoning|mistral-medium-3\.5|mistral-small/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    return {
      kind: "toggle",
      options: ["medium"],
      defaultEffort: "medium",
    };
  }

  if (provider === "anthropic") {
    if (!/claude-(sonnet|opus|haiku)-4/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    const options: ReasoningEffort[] = ["low", "medium", "high", "xhigh", "max"];

    return {
      kind: "effort",
      options,
      defaultEffort: defaultEffortFromOptions(options),
    };
  }

  if (provider === "google") {
    if (!/gemini-3/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    const options: ReasoningEffort[] = ["minimal", "low", "medium", "high"];

    return {
      kind: "effort",
      options,
      defaultEffort: defaultEffortFromOptions(options),
    };
  }

  if (provider === "xai") {
    if (!/grok-4|reasoning/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    const options: ReasoningEffort[] = nativeModelName.includes("responses")
      ? ["low", "medium", "high"]
      : ["low", "high"];

    return {
      kind: "effort",
      options,
      defaultEffort: defaultEffortFromOptions(options),
    };
  }

  if (provider === "moonshotai") {
    if (!/kimi|thinking|reasoning/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    return {
      kind: "toggle",
      options: ["medium"],
      defaultEffort: "medium",
    };
  }

  if (provider === "perplexity") {
    if (!/reasoning|deep-research/.test(nativeModelName)) {
      return noReasoningCapability;
    }

    return {
      kind: "toggle",
      options: ["medium"],
      defaultEffort: "medium",
    };
  }

  return noReasoningCapability;
}

export function getReasoningEffortsForModel(modelId: ModelId): ReasoningEffort[] {
  return getReasoningCapability(modelId).options;
}

export function getDefaultReasoningEffort(modelId: ModelId): ReasoningEffort | undefined {
  return getReasoningCapability(modelId).defaultEffort;
}

export function isOllamaReasoningModelName(modelName: string) {
  return /r1|deepseek-r1|qwq|qwen|thinking|reasoning|think|magistral/i.test(modelName);
}

function defaultEffortFromOptions(efforts: ReasoningEffort[]) {
  if (efforts.includes("medium")) {
    return "medium";
  }

  return efforts[0];
}

const noReasoningCapability: ReasoningCapability = {
  kind: "none",
  options: [],
};
