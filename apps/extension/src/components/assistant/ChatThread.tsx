import { useEffect, useRef, useState } from "react";
import type { UIMessage } from "ai";
import { ArrowDown } from "lucide-react";
import { MessageBubble } from "./MessageBubble";

export function ChatThread({
  messages,
  status,
  onToolApproval,
  onBranchMessage,
}: {
  messages: UIMessage[];
  status: "submitted" | "streaming" | "ready" | "error";
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
  onBranchMessage: (messageId: string, text: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const shouldFollowRef = useRef(true);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);

  useEffect(() => {
    if (shouldFollowRef.current) {
      endRef.current?.scrollIntoView({ block: "end" });
      setShowJumpToBottom(false);
      return;
    }

    setShowJumpToBottom(true);
  }, [messages, status]);

  const handleScroll = () => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 96;
    shouldFollowRef.current = isNearBottom;
    setShowJumpToBottom(!isNearBottom);
  };

  const jumpToBottom = () => {
    shouldFollowRef.current = true;
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    setShowJumpToBottom(false);
  };

  return (
    <div className="relative flex min-h-0 flex-1">
      <div
        ref={containerRef}
        className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-3"
        onScroll={handleScroll}
      >
        {messages.map((message, index) => (
          <MessageBubble
            key={message.id}
            message={message}
            isLastMessage={index === messages.length - 1}
            isStreaming={status === "streaming"}
            canBranch={status !== "streaming" && status !== "submitted"}
            onToolApproval={onToolApproval}
            onBranchMessage={onBranchMessage}
          />
        ))}
        <div ref={endRef} />
      </div>
      {showJumpToBottom ? (
        <button
          type="button"
          className="surface-raised absolute bottom-3 left-1/2 z-10 inline-flex size-9 -translate-x-1/2 items-center justify-center rounded-full text-foreground shadow-[var(--shadow-control-muted)]"
          onClick={jumpToBottom}
          title="Jump to latest"
          aria-label="Jump to latest"
        >
          <ArrowDown className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
