import type { UIMessage } from "ai";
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
          if (part.type !== "text") {
            return null;
          }

          if (isUser) {
            return <p key={index}>{part.text}</p>;
          }

          return (
            <div key={index} className="prose prose-sm max-w-none dark:prose-invert">
              <Streamdown>{part.text}</Streamdown>
            </div>
          );
        })}
      </div>
    </article>
  );
}
