import type { UIMessage } from "ai";
import { FileText } from "lucide-react";
import { Streamdown } from "streamdown";
import { cn } from "@/lib/utils";

export function MessageBubble({ message }: { message: UIMessage }) {
  const isUser = message.role === "user";

  return (
    <article
      className={cn(
        "flex w-full",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "max-w-[92%] rounded-lg px-3 py-2 text-sm leading-6",
          isUser
            ? "bg-primary text-primary-foreground"
            : "border bg-card text-card-foreground",
        )}
      >
        {message.parts.map((part, index) => {
          if (part.type === "file") {
            if (part.mediaType?.startsWith("image/")) {
              return (
                <img
                  key={index}
                  src={part.url}
                  alt={part.filename ?? "Attached image"}
                  className="mt-2 max-h-56 rounded-md border object-contain"
                />
              );
            }

            return (
              <div
                key={index}
                className="mt-2 flex items-center gap-2 rounded-md border bg-background/60 px-2 py-1 text-xs"
              >
                <FileText className="size-3.5" />
                <span className="truncate">{part.filename ?? "Attached file"}</span>
              </div>
            );
          }

          if (part.type === "text") {
            if (isUser) {
              return <p key={index}>{part.text}</p>;
            }

            return (
              <div key={index} className="ai-markdown prose prose-sm max-w-none">
                <Streamdown
                  mode={message.role === "assistant" ? "streaming" : "static"}
                  parseIncompleteMarkdown
                  controls={{
                    table: {
                      copy: true,
                      download: true,
                      fullscreen: true,
                    },
                    code: {
                      copy: true,
                      download: true,
                    },
                  }}
                  linkSafety={{
                    enabled: true,
                  }}
                >
                  {part.text}
                </Streamdown>
              </div>
            );
          }

          return null;
        })}
      </div>
    </article>
  );
}
