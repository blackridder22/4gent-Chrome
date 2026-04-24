import { useEffect, useMemo, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { defaultModelId, type BrowserContextPayload, type ModelId, type QuickActionId } from "@4gent/shared";
import { chatEndpoint } from "@/lib/api";

const STORAGE_KEYS = {
  messages: "4gent:messages",
  modelId: "4gent:model-id",
} as const;

export function useSidebarChat(context?: BrowserContextPayload) {
  const [input, setInput] = useState("");
  const [modelId, setModelId] = useState<ModelId>(defaultModelId);
  const [quickActionId, setQuickActionId] = useState<QuickActionId>();

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: chatEndpoint(),
      }),
    [],
  );

  const chat = useChat({
    transport,
    onFinish: ({ messages }) => {
      void chrome.storage.local.set({ [STORAGE_KEYS.messages]: messages });
    },
  });

  useEffect(() => {
    chrome.storage.local
      .get([STORAGE_KEYS.messages, STORAGE_KEYS.modelId])
      .then((stored) => {
        const storedMessages = stored[STORAGE_KEYS.messages] as UIMessage[] | undefined;
        const storedModelId = stored[STORAGE_KEYS.modelId] as ModelId | undefined;

        if (storedMessages?.length) {
          chat.setMessages(storedMessages);
        }

        if (storedModelId) {
          setModelId(storedModelId);
        }
      });
    // Restore once after the chat instance is created.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void chrome.storage.local.set({ [STORAGE_KEYS.modelId]: modelId });
  }, [modelId]);

  const send = (override?: { text?: string; quickActionId?: QuickActionId }) => {
    const text = (override?.text ?? input).trim();

    if (!text || chat.status === "streaming" || chat.status === "submitted") {
      return;
    }

    const activeQuickActionId = override?.quickActionId ?? quickActionId;

    chat.sendMessage(
      { text },
      {
        body: {
          modelId,
          context,
          quickActionId: activeQuickActionId,
        },
      },
    );

    setInput("");
    setQuickActionId(undefined);
  };

  const clearThread = () => {
    chat.setMessages([]);
    void chrome.storage.local.remove(STORAGE_KEYS.messages);
  };

  return {
    ...chat,
    input,
    setInput,
    modelId,
    setModelId,
    quickActionId,
    setQuickActionId,
    send,
    clearThread,
  };
}
