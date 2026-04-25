import { useEffect, useRef } from "react";
import type { UIMessage } from "ai";
import { MessageBubble } from "./MessageBubble";

export function ChatThread({
  messages,
  status,
  onToolApproval,
}: {
  messages: UIMessage[];
  status: "submitted" | "streaming" | "ready" | "error";
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
}) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-3 py-4">
      {messages.map((message, index) => (
        <MessageBubble
          key={message.id}
          message={message}
          isLastMessage={index === messages.length - 1}
          isStreaming={status === "streaming"}
          onToolApproval={onToolApproval}
        />
      ))}
      <div ref={endRef} />
    </div>
  );
}
