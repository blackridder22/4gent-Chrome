import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  getToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  type FileUIPart,
  type UIMessage,
} from "ai";
import {
  defaultToolSettings,
  getDefaultReasoningEffort,
  getReasoningEffortsForModel,
  defaultModelId,
  defaultToolPolicy,
  isModelId,
  isOllamaModelId,
  type BrowserContextPayload,
  type ChatRequest,
  type ModelId,
  type PersonalizationMemory,
  type QuickActionId,
  type ReasoningEffort,
  type ToolSettings,
  type TranscriptionResponse,
} from "@4gent/shared";
import {
  chatEndpoint,
  defaultApiUrl,
  titleEndpoint,
  transcriptionEndpoint,
} from "@/lib/api";
import {
  applyMemoryProposal,
  compactMemoryForRequest,
  getMemorySettings,
  MEMORY_STORAGE_KEY,
} from "@/lib/memory";
import {
  sanitizeMessagesForStorage,
  sanitizeSessionForStorage,
  sanitizeSessionsForStorage,
} from "@/lib/message-storage";
import { getProviderCredentialForModel, getProviderKey } from "@/lib/provider-keys";
import {
  getActiveToolsForRequest,
  getToolSettings,
  saveToolSettings,
  TOOL_SETTINGS_STORAGE_KEY,
} from "@/lib/tools";

const STORAGE_KEYS = {
  messages: "4gent:messages",
  modelId: "4gent:model-id:v2",
  legacyModelId: "4gent:model-id",
  reasoningEffort: "4gent:reasoning-effort:v1",
  apiUrl: "4gent:api-url",
  sessions: "4gent:sessions",
  currentThreadId: "4gent:current-thread-id",
} as const;

export type ChatSession = {
  id: string;
  title: string;
  updatedAt: number;
  messages: UIMessage[];
};

type ChatRequestMetadata = Omit<ChatRequest, "messages">;
type LocalFilePart = FileUIPart & {
  textContent?: string;
};

export function useSidebarChat(context?: BrowserContextPayload) {
  const [input, setInput] = useState("");
  const [modelId, setModelId] = useState<ModelId>(defaultModelId);
  const [reasoningEffort, setReasoningEffortState] = useState<
    ReasoningEffort | undefined
  >(() => getDefaultReasoningEffort(defaultModelId));
  const [apiUrl, setApiUrlState] = useState(defaultApiUrl);
  const [quickActionId, setQuickActionId] = useState<QuickActionId>();
  const [files, setFiles] = useState<LocalFilePart[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentThreadId, setCurrentThreadId] = useState<string>(() => createId());
  const [memory, setMemory] = useState<PersonalizationMemory>();
  const [toolSettings, setToolSettingsState] =
    useState<ToolSettings>(defaultToolSettings);
  const [transcriptionStatus, setTranscriptionStatus] = useState<
    "idle" | "recording" | "transcribing" | "error"
  >("idle");
  const [transcriptionError, setTranscriptionError] = useState<string>();
  const appliedMemoryToolCallIds = useRef<Set<string>>(new Set());
  const lastChatRequestBodyRef = useRef<ChatRequestMetadata | undefined>(undefined);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: chatEndpoint(apiUrl),
        fetch: createChatFetch(apiUrl),
      }),
    [apiUrl],
  );

  const chat = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: ({ messages }) => {
      void chrome.storage.local.set({
        [STORAGE_KEYS.messages]: sanitizeMessagesForStorage(messages),
      });
      void persistSession(currentThreadId, messages);
    },
  });

  useEffect(() => {
    void getMemorySettings().then(setMemory);
    void getToolSettings().then(setToolSettingsState);
    chrome.storage.local
      .get([
        STORAGE_KEYS.messages,
        STORAGE_KEYS.modelId,
        STORAGE_KEYS.legacyModelId,
        STORAGE_KEYS.reasoningEffort,
        STORAGE_KEYS.apiUrl,
        STORAGE_KEYS.sessions,
        STORAGE_KEYS.currentThreadId,
      ])
      .then((stored) => {
        const storedMessages = stored[STORAGE_KEYS.messages] as UIMessage[] | undefined;
        const storedModelId = stored[STORAGE_KEYS.modelId] as unknown;
        const storedReasoningEffort = stored[STORAGE_KEYS.reasoningEffort] as
          | ReasoningEffort
          | undefined;
        const storedApiUrl = stored[STORAGE_KEYS.apiUrl] as string | undefined;
        const storedSessions = stored[STORAGE_KEYS.sessions] as ChatSession[] | undefined;
        const storedThreadId = stored[STORAGE_KEYS.currentThreadId] as string | undefined;

        if (storedMessages?.length) {
          chat.setMessages(sanitizeMessagesForStorage(storedMessages));
        }

        if (isModelId(storedModelId)) {
          setModelId(storedModelId);
          setReasoningEffortState(
            getReasoningEffortsForModel(storedModelId).includes(
              storedReasoningEffort as ReasoningEffort,
            )
              ? storedReasoningEffort
              : getDefaultReasoningEffort(storedModelId),
          );
        }

        void chrome.storage.local.remove(STORAGE_KEYS.legacyModelId);

        if (storedApiUrl) {
          setApiUrlState(storedApiUrl);
        }

        if (storedSessions) {
          setSessions(sanitizeSessionsForStorage(storedSessions));
        }

        if (storedThreadId) {
          setCurrentThreadId(storedThreadId);
        }
      });
    // Restore once after the chat instance is created.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local") {
        return;
      }

      if (changes[MEMORY_STORAGE_KEY]) {
        void getMemorySettings().then(setMemory);
      }

      if (changes[TOOL_SETTINGS_STORAGE_KEY]) {
        void getToolSettings().then(setToolSettingsState);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  useEffect(() => {
    void chrome.storage.local.set({ [STORAGE_KEYS.modelId]: modelId });
  }, [modelId]);

  useEffect(() => {
    void applyCompletedMemoryToolCalls();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.messages, memory]);

  const setReasoningEffort = (nextEffort: ReasoningEffort | undefined) => {
    setReasoningEffortState(nextEffort);
    if (nextEffort) {
      void chrome.storage.local.set({ [STORAGE_KEYS.reasoningEffort]: nextEffort });
    } else {
      void chrome.storage.local.remove(STORAGE_KEYS.reasoningEffort);
    }
  };

  const setChatModelId = (nextModelId: ModelId) => {
    setModelId(nextModelId);
    void chrome.storage.local.set({ [STORAGE_KEYS.modelId]: nextModelId });

    const nextDefaultEffort = getDefaultReasoningEffort(nextModelId);
    setReasoningEffort(nextDefaultEffort);
  };

  const setApiUrl = (nextApiUrl: string) => {
    setApiUrlState(nextApiUrl);
    void chrome.storage.local.set({ [STORAGE_KEYS.apiUrl]: nextApiUrl });
  };

  const setToolSettings = async (nextSettings: ToolSettings) => {
    const savedSettings = await saveToolSettings(nextSettings);
    setToolSettingsState(savedSettings);
  };

  const addFiles = async (fileList: FileList) => {
    const nextFiles = await Promise.all(
      Array.from(fileList)
        .slice(0, 4)
        .map(fileToUIPart),
    );

    setFiles((current) => [...current, ...nextFiles].slice(0, 4));
  };

  const removeFile = (index: number) => {
    setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
  };

  const send = async (override?: { text?: string; quickActionId?: QuickActionId }) => {
    const text = (override?.text ?? input).trim();

    if (
      (!text && files.length === 0) ||
      chat.status === "streaming" ||
      chat.status === "submitted"
    ) {
      return;
    }

    const activeQuickActionId = override?.quickActionId ?? quickActionId;
    const body = await createChatBody(activeQuickActionId, text);
    lastChatRequestBodyRef.current = body;

    const messageText = createMessageTextWithAttachments(
      text || "Please review the attached file.",
      files,
    );

    chat.sendMessage(
      {
        text: messageText,
        files: files.length ? files.map(toSendableFilePart) : undefined,
      },
      {
        body,
      },
    );

    setInput("");
    setFiles([]);
    setQuickActionId(undefined);
  };

  const approveToolCall = async (id: string, approved: boolean, reason?: string) => {
    await chat.addToolApprovalResponse({
      id,
      approved,
      reason,
      options: {
        body: lastChatRequestBodyRef.current ?? (await createChatBody(quickActionId, input)),
      },
    });
  };

  const transcribeAudio = async (audio: Blob) => {
    setTranscriptionStatus("transcribing");
    setTranscriptionError(undefined);

    try {
      const openAiKey = await getProviderKey("openai");
      const response = await fetch(transcriptionEndpoint(apiUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio: await blobToDataUrl(audio),
          mediaType: audio.type || "audio/webm",
          credential: openAiKey
            ? {
                provider: "openai",
                apiKey: openAiKey,
                source: "chrome-storage",
              }
            : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(await normalizeApiError(response));
      }

      const body = (await response.json()) as TranscriptionResponse;
      const transcript = body.text.trim();

      if (!transcript) {
        throw new Error("No transcript was generated.");
      }

      setInput((current) => (current.trim() ? `${current.trimEnd()} ${transcript}` : transcript));
      setTranscriptionStatus("idle");
    } catch (error) {
      setTranscriptionStatus("error");
      setTranscriptionError(
        error instanceof Error ? error.message : "Unable to transcribe audio.",
      );
    }
  };

  const setRecordingState = (isRecording: boolean) => {
    setTranscriptionStatus(isRecording ? "recording" : "idle");
    setTranscriptionError(undefined);
  };

  const setTranscriptionFailure = (message: string) => {
    setTranscriptionStatus("error");
    setTranscriptionError(message);
  };

  const clearThread = () => {
    if (chat.messages.length > 0) {
      void persistSession(currentThreadId, chat.messages);
    }

    const nextThreadId = createId();
    setCurrentThreadId(nextThreadId);
    chat.setMessages([]);
    void chrome.storage.local.set({
      [STORAGE_KEYS.messages]: [],
      [STORAGE_KEYS.currentThreadId]: nextThreadId,
    });
  };

  const loadSession = (sessionId: string) => {
    const session = sessions.find((item) => item.id === sessionId);

    if (!session) {
      return;
    }

    setCurrentThreadId(session.id);
    chat.setMessages(session.messages);
    void chrome.storage.local.set({
      [STORAGE_KEYS.currentThreadId]: session.id,
      [STORAGE_KEYS.messages]: sanitizeMessagesForStorage(session.messages),
    });
  };

  const deleteSession = (sessionId: string) => {
    const nextSessions = sanitizeSessionsForStorage(
      sessions.filter((session) => session.id !== sessionId),
    );
    setSessions(nextSessions);
    void chrome.storage.local.set({ [STORAGE_KEYS.sessions]: nextSessions });
  };

  const persistSession = async (threadId: string, messages: UIMessage[]) => {
    if (messages.length === 0) {
      return;
    }

    const title = await generateConversationTitle({
      apiUrl,
      modelId,
      messages,
    });

    const nextSession = sanitizeSessionForStorage({
      id: threadId,
      title,
      updatedAt: Date.now(),
      messages,
    });

    setSessions((current) => {
      const nextSessions = sanitizeSessionsForStorage([
        nextSession,
        ...current.filter((session) => session.id !== threadId),
      ]);

      void chrome.storage.local.set({ [STORAGE_KEYS.sessions]: nextSessions });
      return nextSessions;
    });
  };

  return {
    ...chat,
    input,
    setInput,
    modelId,
    setModelId: setChatModelId,
    reasoningEffort,
    setReasoningEffort,
    apiUrl,
    setApiUrl,
    quickActionId,
    setQuickActionId,
    files,
    addFiles,
    removeFile,
    sessions,
    currentThreadId,
    memory,
    setMemory,
    toolSettings,
    setToolSettings,
    transcriptionStatus,
    transcriptionError,
    setRecordingState,
    setTranscriptionFailure,
    transcribeAudio,
    approveToolCall,
    loadSession,
    deleteSession,
    send,
    clearThread,
  };

  async function createChatBody(
    activeQuickActionId: QuickActionId | undefined,
    inputText: string,
  ): Promise<ChatRequestMetadata> {
    const credential = await getProviderCredentialForModel(modelId);
    const latestMemory = memory ?? (await getMemorySettings());
    const requestMemory = latestMemory.enabled
      ? compactMemoryForRequest(latestMemory)
      : undefined;

    return {
      modelId,
      context,
      quickActionId: activeQuickActionId,
      credential,
      memory: requestMemory,
      toolPolicy: defaultToolPolicy,
      activeTools: getActiveToolsForRequest({
        inputText,
        modelId,
        toolMode: toolSettings.mode,
      }),
      reasoningEffort,
    };
  }

  async function applyCompletedMemoryToolCalls() {
    for (const message of chat.messages) {
      if (message.role !== "assistant") {
        continue;
      }

      for (const part of message.parts) {
        if (
          !isToolUIPart(part) ||
          getToolName(part) !== "proposeMemoryUpdate" ||
          part.state !== "output-available" ||
          appliedMemoryToolCallIds.current.has(part.toolCallId)
        ) {
          continue;
        }

        const proposal = normalizeMemoryProposalOutput(part.output);

        if (!proposal) {
          appliedMemoryToolCallIds.current.add(part.toolCallId);
          continue;
        }

        appliedMemoryToolCallIds.current.add(part.toolCallId);
        const nextMemory = await applyMemoryProposal(memory, proposal);
        setMemory(nextMemory);
      }
    }
  }
}

function normalizeMemoryProposalOutput(output: unknown) {
  if (!output || typeof output !== "object") {
    return undefined;
  }

  const proposal = (output as { proposal?: unknown }).proposal;

  if (!proposal || typeof proposal !== "object") {
    return undefined;
  }

  const rawProposal = proposal as {
    profile?: unknown;
    preferences?: unknown;
    facts?: unknown;
  };

  return {
    profile: typeof rawProposal.profile === "string" ? rawProposal.profile : undefined,
    preferences: Array.isArray(rawProposal.preferences)
      ? rawProposal.preferences.filter((item): item is string => typeof item === "string")
      : undefined,
    facts: Array.isArray(rawProposal.facts)
      ? rawProposal.facts.filter((item): item is string => typeof item === "string")
      : undefined,
  };
}

function createId() {
  return crypto.randomUUID();
}

function titleFromMessages(messages: UIMessage[]) {
  const firstUserMessage = messages.find((message) => message.role === "user");
  const textPart = firstUserMessage?.parts.find((part) => part.type === "text");

  if (textPart?.type === "text" && textPart.text.trim()) {
    return compactConversationTitle(textPart.text);
  }

  return "Attached file conversation";
}

async function generateConversationTitle({
  apiUrl,
  modelId,
  messages,
}: {
  apiUrl: string;
  modelId: ModelId;
  messages: UIMessage[];
}) {
  const firstUserText = getFirstText(messages, "user");
  const firstAssistantText = getFirstText(messages, "assistant");

  if (!firstUserText) {
    return "New conversation";
  }

  if (isOllamaModelId(modelId)) {
    return titleFromMessages(messages);
  }

  try {
    const credential = await getProviderCredentialForModel(modelId);
    const response = await fetch(titleEndpoint(apiUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        modelId,
        userText: firstUserText,
        assistantText: firstAssistantText,
        credential,
      }),
    });

    if (!response.ok) {
      throw new Error("Unable to generate title.");
    }

    const body = (await response.json()) as { title?: string };
    return body.title?.trim() || compactConversationTitle(firstUserText);
  } catch {
    return titleFromMessages(messages);
  }
}

function getFirstText(messages: UIMessage[], role: UIMessage["role"]) {
  const message = messages.find((item) => item.role === role);
  const part = message?.parts.find((item) => item.type === "text");

  return part?.type === "text" ? part.text.trim() : undefined;
}

function compactConversationTitle(text: string) {
  const words = text
    .replace(/[^\w\s'-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);

  if (words.length === 0) {
    return "New conversation";
  }

  return words
    .join(" ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .slice(0, 42);
}

async function fileToUIPart(file: File): Promise<LocalFilePart> {
  return {
    type: "file",
    filename: file.name,
    mediaType: file.type || "application/octet-stream",
    url: await readFileAsDataUrl(file),
    textContent: await readTextLikeFile(file),
  };
}

function createMessageTextWithAttachments(text: string, files: LocalFilePart[]) {
  const textAttachments = files
    .filter((file) => file.textContent?.trim())
    .map((file) =>
      [
        `Attached file: ${file.filename ?? "file"}`,
        "```",
        file.textContent!.trim(),
        "```",
      ].join("\n"),
    );

  const unsupportedDocuments = files.filter(
    (file) =>
      !file.textContent?.trim() &&
      !file.mediaType?.startsWith("image/") &&
      !file.mediaType?.startsWith("audio/") &&
      !file.mediaType?.startsWith("video/"),
  );

  if (unsupportedDocuments.length > 0) {
    textAttachments.push(
      `Attached file metadata only: ${unsupportedDocuments
        .map((file) => file.filename ?? "file")
        .join(", ")}. The extension could not extract readable text from these files.`,
    );
  }

  return textAttachments.length ? `${text}\n\n${textAttachments.join("\n\n")}` : text;
}

function toSendableFilePart(file: LocalFilePart): FileUIPart {
  const { textContent, ...sendableFile } = file;
  return sendableFile;
}

async function readTextLikeFile(file: File) {
  if (!isTextLikeFile(file) || file.size > 100_000) {
    return undefined;
  }

  return file.text();
}

function isTextLikeFile(file: File) {
  const name = file.name.toLowerCase();

  return (
    file.type.startsWith("text/") ||
    [
      ".csv",
      ".json",
      ".jsonl",
      ".md",
      ".markdown",
      ".txt",
      ".ts",
      ".tsx",
      ".js",
      ".jsx",
      ".css",
      ".html",
      ".xml",
      ".yaml",
      ".yml",
    ].some((extension) => name.endsWith(extension))
  );
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(blob);
  });
}

async function normalizeApiError(response: Response) {
  const rawText = await response.text();

  try {
    const body = JSON.parse(rawText) as { error?: string; message?: string };
    return body.error ?? body.message ?? `Request failed with HTTP ${response.status}.`;
  } catch {
    return rawText.trim() || `Request failed with HTTP ${response.status}.`;
  }
}

function createChatFetch(apiUrl: string): typeof fetch {
  return async (input, init) => {
    try {
      const response = await fetch(input, init);

      if (response.ok) {
        return response;
      }

      const rawText = await response.text();
      const message = normalizeChatError(rawText, response.status, apiUrl);

      return new Response(message, {
        status: response.status,
        statusText: response.statusText,
        headers: {
          "content-type": "text/plain",
        },
      });
    } catch (error: unknown) {
      if ((error as Error).name === "AbortError") {
        throw error;
      }

      throw new Error(
        `Unable to reach the backend at ${apiUrl}. Check that the API dev server is running and that the API URL in settings is correct.`,
      );
    }
  };
}

function normalizeChatError(rawText: string, status: number, apiUrl: string) {
  if (
    rawText.includes("components.ComponentMod.handler is not a function") ||
    rawText.trimStart().startsWith("<!DOCTYPE html")
  ) {
    return `Backend API returned a Next.js dev-server error from ${apiUrl}. Restart the API server on port 3001; if it repeats, clear apps/api/.next and restart.`;
  }

  try {
    const body = JSON.parse(rawText) as { error?: string; message?: string };
    return body.error ?? body.message ?? `Backend request failed with HTTP ${status}.`;
  } catch {
    return rawText.trim() || `Backend request failed with HTTP ${status}.`;
  }
}
