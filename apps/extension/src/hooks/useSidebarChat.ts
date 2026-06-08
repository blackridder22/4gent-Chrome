import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  getToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls,
  type FileUIPart,
  type UIMessage,
} from "ai";
import {
  chromeAgentToolMetadata,
  defaultToolSettings,
  getDefaultReasoningEffort,
  getReasoningCapability,
  getReasoningEffortsForModel,
  defaultModelId,
  defaultToolPolicy,
  isModelId,
  isChromeAgentToolName,
  isOllamaModelId,
  type BrowserContextPayload,
  type ChatRequest,
  type ChromeAgentToolName,
  type ModelId,
  type PersonalizationMemory,
  type ProviderCredential,
  type QuickActionId,
  type ReasoningEffort,
  type ToolSettings,
  type TranscriptionResponse,
} from "@agent-chrome/shared";
import {
  chatEndpoint,
  consoleLogEndpoint,
  defaultApiUrl,
  titleEndpoint,
  transcriptionEndpoint,
} from "@/lib/api";
import {
  executeChromeAgentTool,
  setChromeAgentActivity,
} from "@/lib/chrome-messaging";
import {
  applyMemoryToolOutput,
  compactMemoryForRequest,
  getSupermemoryCredential,
  getMemorySettings,
  MEMORY_STORAGE_KEY,
  SUPERMEMORY_API_KEY_STORAGE_KEY,
} from "@/lib/memory";
import {
  sanitizeMessagesForStorage,
  sanitizeMessagesForRequest,
  sanitizeSessionForStorage,
  sanitizeSessionsForStorage,
} from "@/lib/message-storage";
import { getProviderCredentialForModel, getProviderKey } from "@/lib/provider-keys";
import { getWebToolCredentialsForRequest } from "@/lib/web-provider-keys";
import {
  getActiveToolsForRequest,
  getToolSettings,
  isChromeToolRequest,
  mentionsChromeControl,
  saveToolSettings,
  TOOL_SETTINGS_STORAGE_KEY,
} from "@/lib/tools";
import {
  getMigratedStorageValues,
  legacyStorageKey,
  storageKey,
} from "@/lib/storage-keys";

const STORAGE_KEYS = {
  messages: storageKey("messages"),
  modelId: storageKey("model-id:v2"),
  legacyModelId: storageKey("model-id"),
  reasoningEffort: storageKey("reasoning-effort:v1"),
  apiUrl: storageKey("api-url"),
  sessions: storageKey("sessions"),
  currentThreadId: storageKey("current-thread-id"),
} as const;

const LEGACY_STORAGE_KEYS = {
  messages: legacyStorageKey("messages"),
  modelId: legacyStorageKey("model-id:v2"),
  legacyModelId: legacyStorageKey("model-id"),
  reasoningEffort: legacyStorageKey("reasoning-effort:v1"),
  apiUrl: legacyStorageKey("api-url"),
  sessions: legacyStorageKey("sessions"),
  currentThreadId: legacyStorageKey("current-thread-id"),
} as const;

const MIGRATED_STORAGE_KEYS = {
  messages: {
    key: STORAGE_KEYS.messages,
    legacyKey: LEGACY_STORAGE_KEYS.messages,
  },
  modelId: {
    key: STORAGE_KEYS.modelId,
    legacyKey: LEGACY_STORAGE_KEYS.modelId,
  },
  legacyModelId: {
    key: STORAGE_KEYS.legacyModelId,
    legacyKey: LEGACY_STORAGE_KEYS.legacyModelId,
  },
  reasoningEffort: {
    key: STORAGE_KEYS.reasoningEffort,
    legacyKey: LEGACY_STORAGE_KEYS.reasoningEffort,
  },
  apiUrl: {
    key: STORAGE_KEYS.apiUrl,
    legacyKey: LEGACY_STORAGE_KEYS.apiUrl,
  },
  sessions: {
    key: STORAGE_KEYS.sessions,
    legacyKey: LEGACY_STORAGE_KEYS.sessions,
  },
  currentThreadId: {
    key: STORAGE_KEYS.currentThreadId,
    legacyKey: LEGACY_STORAGE_KEYS.currentThreadId,
  },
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
  const chatRef = useRef<ReturnType<typeof useChat> | null>(null);
  const chromeAgentActivityActiveRef = useRef(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: chatEndpoint(apiUrl),
        fetch: createChatFetch(apiUrl),
        prepareSendMessagesRequest: ({
          id,
          messages,
          body,
          headers,
          credentials,
          trigger,
          messageId,
        }) => ({
          body: {
            ...body,
            id,
            messages: sanitizeMessagesForRequest(messages),
            trigger,
            messageId,
          },
          headers,
          credentials,
        }),
      }),
    [apiUrl],
  );

  const chat = useChat({
    transport,
    sendAutomaticallyWhen: ({ messages }) =>
      lastAssistantMessageIsCompleteWithApprovalResponses({ messages }) ||
      lastAssistantMessageIsCompleteWithToolCalls({ messages }),
    onToolCall: ({ toolCall }) => {
      handleClientToolCall(toolCall as ClientToolCall);
    },
    onFinish: ({ messages }) => {
      void chrome.storage.local.set({
        [STORAGE_KEYS.messages]: sanitizeMessagesForStorage(messages),
      });
      void persistSession(currentThreadId, messages);
      if (shouldReleaseChromeActivity(messages)) {
        void releaseChromeAgentActivity();
      }
    },
    onError: () => {
      void releaseChromeAgentActivity();
    },
  });
  chatRef.current = chat;

  useEffect(() => {
    void getMemorySettings().then(setMemory);
    void getToolSettings().then(setToolSettingsState);
    getMigratedStorageValues(MIGRATED_STORAGE_KEYS)
      .then((stored) => {
        const storedMessages = stored.messages.value as UIMessage[] | undefined;
        const storedModelId = (stored.modelId.value ??
          stored.legacyModelId.value) as unknown;
        const storedReasoningEffort = stored.reasoningEffort.value as
          | ReasoningEffort
          | undefined;
        const storedApiUrl = stored.apiUrl.value as string | undefined;
        const storedSessions = stored.sessions.value as ChatSession[] | undefined;
        const storedThreadId = stored.currentThreadId.value as string | undefined;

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

        void chrome.storage.local.remove([
          STORAGE_KEYS.legacyModelId,
          LEGACY_STORAGE_KEYS.legacyModelId,
        ]);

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

      if (changes[SUPERMEMORY_API_KEY_STORAGE_KEY]) {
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

    upsertPendingSessionTitle(currentThreadId, messageText, chat.messages);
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

  const branchFromMessage = async (messageId: string, nextText: string) => {
    const text = nextText.trim();
    const messageIndex = chat.messages.findIndex((message) => message.id === messageId);
    const message = chat.messages[messageIndex];

    if (
      !text ||
      messageIndex === -1 ||
      message?.role !== "user" ||
      chat.status === "streaming" ||
      chat.status === "submitted"
    ) {
      return;
    }

    if (chat.messages.length > 0) {
      await persistSession(currentThreadId, chat.messages);
    }

    const history = chat.messages.slice(0, messageIndex);
    const nextThreadId = createId();
    const body = await createChatBody(undefined, text);
    lastChatRequestBodyRef.current = body;

    setCurrentThreadId(nextThreadId);
    chat.setMessages(history);
    await chrome.storage.local.set({
      [STORAGE_KEYS.currentThreadId]: nextThreadId,
      [STORAGE_KEYS.messages]: sanitizeMessagesForStorage(history),
    });

    chat.sendMessage(
      {
        text,
      },
      {
        body,
      },
    );

    upsertPendingSessionTitle(nextThreadId, text, history);
    setInput("");
    setFiles([]);
    setQuickActionId(undefined);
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
    void releaseChromeAgentActivity();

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
    void releaseChromeAgentActivity();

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

    const provisionalSession = sanitizeSessionForStorage({
      id: threadId,
      title: titleFromMessages(messages),
      updatedAt: Date.now(),
      messages,
    });
    upsertSession(provisionalSession);

    const title = await generateConversationTitle({
      apiUrl,
      modelId,
      messages,
    });

    upsertSession(sanitizeSessionForStorage({
      id: threadId,
      title,
      updatedAt: Date.now(),
      messages,
    }));
  };

  const upsertSession = (nextSession: ChatSession) => {
    setSessions((current) => {
      const nextSessions = sanitizeSessionsForStorage([
        nextSession,
        ...current.filter((session) => session.id !== nextSession.id),
      ]);

      void chrome.storage.local.set({ [STORAGE_KEYS.sessions]: nextSessions });
      return nextSessions;
    });
  };

  const upsertPendingSessionTitle = (
    threadId: string,
    text: string,
    messages: UIMessage[],
  ) => {
    const nextSession = sanitizeSessionForStorage({
      id: threadId,
      title: compactConversationTitle(text),
      updatedAt: Date.now(),
      messages,
    });

    upsertSession(nextSession);
  };

  const stopChat = () => {
    void releaseChromeAgentActivity();
    chat.stop();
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
    branchFromMessage,
    loadSession,
    deleteSession,
    send,
    clearThread,
    stop: stopChat,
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
    const memoryCredential =
      latestMemory.enabled && latestMemory.provider === "supermemory"
        ? await getSupermemoryCredential()
        : undefined;
    const chromeToolWorkflowPreferred = isChromeToolRequest(inputText);
    const chromeToolsAvailable =
      toolSettings.mode !== "off" &&
      toolSettings.chromeTools.enabled &&
      (toolSettings.mode === "auto" || chromeToolWorkflowPreferred);
    const activeTools = getActiveToolsForRequest({
      inputText,
      modelId,
      toolMode: toolSettings.mode,
      chromeToolSettings: toolSettings.chromeTools,
      webToolSettings: toolSettings.webTools,
      memoryProvider: requestMemory?.provider ?? "agent-chrome-mem",
    });
    const imageCredential = activeTools.includes("createImage")
      ? await getImageCredentialForRequest()
      : undefined;
    const effectiveReasoningEffort = getEffectiveReasoningEffort({
      modelId,
      reasoningEffort,
    });

    return {
      modelId,
      currentDateTime: getCurrentDateTime(),
      context,
      quickActionId: activeQuickActionId,
      credential,
      imageCredential,
      webToolCredentials: activeTools.some((tool) =>
        tool === "webSearch" || tool === "webExtract",
      )
        ? await getWebToolCredentialsForRequest()
        : undefined,
      webToolSettings: toolSettings.webTools,
      memory: requestMemory,
      memoryCredential,
      toolPolicy: {
        ...defaultToolPolicy,
        chromeToolApprovalMode: toolSettings.chromeTools.approvalMode,
      },
      activeTools,
      reasoningEffort: effectiveReasoningEffort,
      chromeToolsRequested: mentionsChromeControl(inputText),
      chromeToolsAvailable,
      chromeToolWorkflowPreferred,
    };
  }

  async function getImageCredentialForRequest(): Promise<
    ProviderCredential | undefined
  > {
    const openAiKey = await getProviderKey("openai");
    if (openAiKey) {
      return {
        provider: "openai",
        apiKey: openAiKey,
        source: "chrome-storage",
      };
    }

    const googleKey = await getProviderKey("google");
    if (googleKey) {
      return {
        provider: "google",
        apiKey: googleKey,
        source: "chrome-storage",
      };
    }

    return undefined;
  }

  async function applyCompletedMemoryToolCalls() {
    for (const message of chat.messages) {
      if (message.role !== "assistant") {
        continue;
      }

      for (const part of message.parts) {
        if (
          !isToolUIPart(part) ||
          !isLocalMemoryMutationTool(getToolName(part)) ||
          part.state !== "output-available" ||
          appliedMemoryToolCallIds.current.has(part.toolCallId)
        ) {
          continue;
        }

        const nextMemory = await applyMemoryToolOutput(memory, part.output);

        if (!nextMemory) {
          appliedMemoryToolCallIds.current.add(part.toolCallId);
          continue;
        }

        appliedMemoryToolCallIds.current.add(part.toolCallId);
        setMemory(nextMemory);
      }
    }
  }

  function handleClientToolCall(toolCall: ClientToolCall) {
    if (toolCall.dynamic || !isChromeAgentToolName(toolCall.toolName)) {
      return;
    }

    const chatApi = chatRef.current;
    if (!chatApi) {
      return;
    }

    void runChromeToolCall(toolCall.toolName, toolCall.toolCallId, toolCall.input);
  }

  async function runChromeToolCall(
    toolName: ChromeAgentToolName,
    toolCallId: string,
    toolInput: unknown,
  ) {
    const startedAt = Date.now();
    const chatApi = chatRef.current;
    if (!chatApi) {
      return;
    }

    const addToolOutput = chatApi.addToolOutput as (args: {
      tool: string;
      toolCallId: string;
      output?: unknown;
      state?: "output-error";
      errorText?: string;
      options?: { body?: ChatRequestMetadata };
    }) => void;

    if (!toolSettings.chromeTools.enabled || toolSettings.mode === "off") {
      void reportClientConsoleLog(apiUrl, "warn", "Chrome tool unavailable", {
        toolName,
        toolCallId,
      });
      addToolOutput({
        tool: toolName,
        toolCallId,
        output: {
          ok: false,
          toolName,
          status: "unsupported",
          message: "Chrome tools are disabled. Enable them in Settings > Tools.",
          recoverable: false,
        },
        options: { body: lastChatRequestBodyRef.current },
      });
      return;
    }

    void reportClientConsoleLog(apiUrl, "info", "Chrome tool started", {
      toolName,
      toolCallId,
      input: describeToolInputForLog(toolInput),
    });

    if (
      toolSettings.chromeTools.approvalMode === "approval-required" &&
      !globalThis.confirm(`Allow Agent Chrome to ${getChromeToolLabel(toolName)}?`)
    ) {
      void reportClientConsoleLog(apiUrl, "warn", "Chrome tool denied", {
        toolName,
        toolCallId,
        durationMs: Date.now() - startedAt,
      });
      addToolOutput({
        tool: toolName,
        toolCallId,
        output: {
          ok: false,
          toolName,
          status: "denied",
          message: "Chrome tool denied by user.",
        },
        options: { body: lastChatRequestBodyRef.current },
      });
      return;
    }

    try {
      await holdChromeAgentActivity();
      const result = await executeChromeAgentTool({
        toolName,
        toolCallId,
        input: toolInput,
        approvalMode: toolSettings.chromeTools.approvalMode,
        followAgentTab: toolSettings.chromeTools.followAgentTab,
      });

      if (result.ok) {
        void reportClientConsoleLog(apiUrl, "info", "Chrome tool completed", {
          toolName,
          toolCallId,
          status: result.status,
          durationMs: Date.now() - startedAt,
        });
        addToolOutput({
          tool: toolName,
          toolCallId,
          output: result,
          options: { body: lastChatRequestBodyRef.current },
        });
      } else {
        void reportClientConsoleLog(apiUrl, "error", "Chrome tool failed", {
          toolName,
          toolCallId,
          status: result.status,
          message: result.message,
          durationMs: Date.now() - startedAt,
        });
        addToolOutput({
          tool: toolName,
          toolCallId,
          output: {
            ...result,
            recoverable: true,
          },
          options: { body: lastChatRequestBodyRef.current },
        });
      }
    } catch (error) {
      void reportClientConsoleLog(apiUrl, "error", "Chrome tool failed", {
        toolName,
        toolCallId,
        message: error instanceof Error ? error.message : "Chrome tool failed.",
        durationMs: Date.now() - startedAt,
      });
      addToolOutput({
        tool: toolName,
        toolCallId,
        state: "output-error",
        errorText: error instanceof Error ? error.message : "Chrome tool failed.",
        options: { body: lastChatRequestBodyRef.current },
      });
    }
  }

  async function holdChromeAgentActivity() {
    if (chromeAgentActivityActiveRef.current) {
      return;
    }

    try {
      await setChromeAgentActivity(true);
      chromeAgentActivityActiveRef.current = true;
    } catch {
      // The tool call can still run; the shimmer is a visibility aid.
    }
  }

  async function releaseChromeAgentActivity() {
    if (!chromeAgentActivityActiveRef.current) {
      return;
    }

    chromeAgentActivityActiveRef.current = false;
    await setChromeAgentActivity(false).catch(() => undefined);
  }
}

function getEffectiveReasoningEffort({
  modelId,
  reasoningEffort,
}: {
  modelId: ModelId;
  reasoningEffort: ReasoningEffort | undefined;
}) {
  if (!reasoningEffort) {
    return undefined;
  }

  const capability = getReasoningCapability(modelId);
  if (capability.kind === "none" || !capability.options.includes(reasoningEffort)) {
    return undefined;
  }

  return reasoningEffort;
}

function getCurrentDateTime() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");

  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(now),
  };
}

type ClientToolCall = {
  dynamic?: boolean;
  toolName: string;
  toolCallId: string;
  input: unknown;
};

function getChromeToolLabel(toolName: ChromeAgentToolName) {
  return (
    chromeAgentToolMetadata.find((tool) => tool.name === toolName)?.label ??
    toolName.replace(/_/g, " ")
  );
}

function shouldReleaseChromeActivity(messages: UIMessage[]) {
  const lastAssistantMessage = [...messages]
    .reverse()
    .find((message) => message.role === "assistant");

  if (!lastAssistantMessage) {
    return true;
  }

  let lastChromeToolIndex = -1;
  let lastTextIndex = -1;

  lastAssistantMessage.parts.forEach((part, index) => {
    if (part.type === "text" && part.text.trim()) {
      lastTextIndex = index;
      return;
    }

    if (isToolUIPart(part) && isChromeAgentToolName(getToolName(part))) {
      lastChromeToolIndex = index;
    }
  });

  return lastChromeToolIndex === -1 || lastTextIndex > lastChromeToolIndex;
}

async function reportClientConsoleLog(
  apiUrl: string,
  level: "info" | "warn" | "error",
  message: string,
  data: Record<string, unknown>,
) {
  try {
    await fetch(consoleLogEndpoint(apiUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        level,
        message,
        data,
        source: "extension",
      }),
    });
  } catch {
    // Logging should never block the chat or tool loop.
  }
}

function describeToolInputForLog(input: unknown) {
  return {
    keys:
      input && typeof input === "object" && !Array.isArray(input)
        ? Object.keys(input as Record<string, unknown>).sort()
        : [],
    approxSize: approximateJsonSize(input),
  };
}

function approximateJsonSize(value: unknown) {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    return 0;
  }
}

function isLocalMemoryMutationTool(toolName: string) {
  return (
    toolName === "createMemory" ||
    toolName === "updateMemory" ||
    toolName === "deleteMemory" ||
    toolName === "mergeMemories"
  );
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
