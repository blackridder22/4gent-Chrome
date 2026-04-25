import { useEffect, useMemo, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import {
  defaultModelId,
  isModelId,
  type BrowserContextPayload,
  type ModelId,
  type QuickActionId,
} from "@4gent/shared";
import { chatEndpoint, defaultApiUrl, titleEndpoint } from "@/lib/api";

const STORAGE_KEYS = {
  messages: "4gent:messages",
  modelId: "4gent:model-id:v2",
  legacyModelId: "4gent:model-id",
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

export function useSidebarChat(context?: BrowserContextPayload) {
  const [input, setInput] = useState("");
  const [modelId, setModelId] = useState<ModelId>(defaultModelId);
  const [apiUrl, setApiUrlState] = useState(defaultApiUrl);
  const [quickActionId, setQuickActionId] = useState<QuickActionId>();
  const [files, setFiles] = useState<FileUIPart[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentThreadId, setCurrentThreadId] = useState<string>(() => createId());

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
    onFinish: ({ messages }) => {
      void chrome.storage.local.set({ [STORAGE_KEYS.messages]: messages });
      void persistSession(currentThreadId, messages);
    },
  });

  useEffect(() => {
    chrome.storage.local
      .get([
        STORAGE_KEYS.messages,
        STORAGE_KEYS.modelId,
        STORAGE_KEYS.legacyModelId,
        STORAGE_KEYS.apiUrl,
        STORAGE_KEYS.sessions,
        STORAGE_KEYS.currentThreadId,
      ])
      .then((stored) => {
        const storedMessages = stored[STORAGE_KEYS.messages] as UIMessage[] | undefined;
        const storedModelId = stored[STORAGE_KEYS.modelId] as unknown;
        const storedApiUrl = stored[STORAGE_KEYS.apiUrl] as string | undefined;
        const storedSessions = stored[STORAGE_KEYS.sessions] as ChatSession[] | undefined;
        const storedThreadId = stored[STORAGE_KEYS.currentThreadId] as string | undefined;

        if (storedMessages?.length) {
          chat.setMessages(storedMessages);
        }

        if (isModelId(storedModelId)) {
          setModelId(storedModelId);
        }

        void chrome.storage.local.remove(STORAGE_KEYS.legacyModelId);

        if (storedApiUrl) {
          setApiUrlState(storedApiUrl);
        }

        if (storedSessions) {
          setSessions(storedSessions);
        }

        if (storedThreadId) {
          setCurrentThreadId(storedThreadId);
        }
      });
    // Restore once after the chat instance is created.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void chrome.storage.local.set({ [STORAGE_KEYS.modelId]: modelId });
  }, [modelId]);

  const setApiUrl = (nextApiUrl: string) => {
    setApiUrlState(nextApiUrl);
    void chrome.storage.local.set({ [STORAGE_KEYS.apiUrl]: nextApiUrl });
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

  const send = (override?: { text?: string; quickActionId?: QuickActionId }) => {
    const text = (override?.text ?? input).trim();

    if (
      (!text && files.length === 0) ||
      chat.status === "streaming" ||
      chat.status === "submitted"
    ) {
      return;
    }

    const activeQuickActionId = override?.quickActionId ?? quickActionId;

    chat.sendMessage(
      {
        text: text || "Please review the attached file.",
        files: files.length ? files : undefined,
      },
      {
        body: {
          modelId,
          context,
          quickActionId: activeQuickActionId,
        },
      },
    );

    setInput("");
    setFiles([]);
    setQuickActionId(undefined);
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
      [STORAGE_KEYS.messages]: session.messages,
    });
  };

  const deleteSession = (sessionId: string) => {
    const nextSessions = sessions.filter((session) => session.id !== sessionId);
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

    const nextSession: ChatSession = {
      id: threadId,
      title,
      updatedAt: Date.now(),
      messages,
    };

    setSessions((current) => {
      const nextSessions = [
        nextSession,
        ...current.filter((session) => session.id !== threadId),
      ].slice(0, 20);

      void chrome.storage.local.set({ [STORAGE_KEYS.sessions]: nextSessions });
      return nextSessions;
    });
  };

  return {
    ...chat,
    input,
    setInput,
    modelId,
    setModelId,
    apiUrl,
    setApiUrl,
    quickActionId,
    setQuickActionId,
    files,
    addFiles,
    removeFile,
    sessions,
    currentThreadId,
    loadSession,
    deleteSession,
    send,
    clearThread,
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

  try {
    const response = await fetch(titleEndpoint(apiUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        modelId,
        userText: firstUserText,
        assistantText: firstAssistantText,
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

async function fileToUIPart(file: File): Promise<FileUIPart> {
  return {
    type: "file",
    filename: file.name,
    mediaType: file.type || "application/octet-stream",
    url: await readFileAsDataUrl(file),
  };
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file);
  });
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
