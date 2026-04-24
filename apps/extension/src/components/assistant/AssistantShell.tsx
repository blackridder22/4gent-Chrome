import { MoreVertical, PanelRightClose, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveTabContext } from "@/hooks/useActiveTabContext";
import { useSidebarChat } from "@/hooks/useSidebarChat";
import { ChatThread } from "./ChatThread";
import { Composer } from "./Composer";
import { ContextChips } from "./ContextChips";
import { WelcomeScreen } from "./WelcomeScreen";

export function AssistantShell() {
  const pageContext = useActiveTabContext();
  const chat = useSidebarChat(pageContext.context);

  const hasMessages = chat.messages.length > 0;

  return (
    <main className="flex h-screen min-h-[560px] w-full flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center justify-end gap-1 border-b px-3">
        {hasMessages ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={chat.clearThread}
            title="Clear thread"
          >
            <RotateCcw className="size-4 text-muted-foreground" />
          </Button>
        ) : null}
        <Button variant="ghost" size="icon" className="size-8" title="More">
          <MoreVertical className="size-4 text-muted-foreground" />
        </Button>
        <Button variant="ghost" size="icon" className="size-8" title="Close panel">
          <PanelRightClose className="size-4 text-muted-foreground" />
        </Button>
      </header>

      {hasMessages ? (
        <ChatThread messages={chat.messages} />
      ) : (
        <WelcomeScreen onSelectPrompt={(prompt) => chat.setInput(prompt)} />
      )}

      <section className="shrink-0 border-t bg-background p-3">
        {chat.error ? (
          <div className="mb-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {chat.error.message}
          </div>
        ) : null}
        <ContextChips
          context={pageContext.context}
          isLoading={pageContext.isLoading}
          error={pageContext.error}
          onRefresh={pageContext.refresh}
          onRemove={pageContext.removeScope}
        />
        <Composer
          input={chat.input}
          onInputChange={chat.setInput}
          onSend={() => chat.send()}
          onStop={chat.stop}
          status={chat.status}
          modelId={chat.modelId}
          onModelChange={chat.setModelId}
        />
      </section>
    </main>
  );
}
