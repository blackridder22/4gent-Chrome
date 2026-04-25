import { useState } from "react";
import { History, MoreVertical, PanelRightClose, SquarePen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveTabContext } from "@/hooks/useActiveTabContext";
import { useSidebarChat } from "@/hooks/useSidebarChat";
import { AssistantDrawer } from "./AssistantDrawer";
import { ChatThread } from "./ChatThread";
import { Composer } from "./Composer";
import { ContextChips } from "./ContextChips";
import { WelcomeScreen } from "./WelcomeScreen";

export function AssistantShell() {
  const pageContext = useActiveTabContext();
  const chat = useSidebarChat(pageContext.context);
  const [drawer, setDrawer] = useState<"history" | "settings" | null>(null);

  const hasMessages = chat.messages.length > 0;
  const chatErrorMessage = chat.error ? compactChatError(chat.error.message) : undefined;

  return (
    <main className="relative flex h-screen w-full min-w-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center justify-end gap-1 border-b px-3">
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => setDrawer((current) => (current === "history" ? null : "history"))}
          title="Conversation history"
        >
          <History className="size-4 text-muted-foreground" />
        </Button>
        {hasMessages ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={chat.clearThread}
            title="New chat"
          >
            <SquarePen className="size-4 text-muted-foreground" />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          title="Settings"
          onClick={() => setDrawer((current) => (current === "settings" ? null : "settings"))}
        >
          <MoreVertical className="size-4 text-muted-foreground" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          title="Close panel"
          onClick={() => window.close()}
        >
          <PanelRightClose className="size-4 text-muted-foreground" />
        </Button>
      </header>

      {hasMessages ? (
        <ChatThread
          messages={chat.messages}
          status={chat.status}
          onToolApproval={chat.approveToolCall}
        />
      ) : (
        <WelcomeScreen onSelectPrompt={(prompt) => chat.setInput(prompt)} />
      )}

      <section className="shrink-0 border-t bg-background p-3">
        {chatErrorMessage ? (
          <div className="mb-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {chatErrorMessage}
          </div>
        ) : null}
        {chat.transcriptionError ? (
          <div className="mb-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {compactChatError(chat.transcriptionError)}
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
          reasoningEffort={chat.reasoningEffort}
          onReasoningEffortChange={chat.setReasoningEffort}
          apiUrl={chat.apiUrl}
          files={chat.files}
          onAttachFiles={(files) => void chat.addFiles(files)}
          onRemoveFile={chat.removeFile}
          transcriptionStatus={chat.transcriptionStatus}
          onRecordingChange={chat.setRecordingState}
          onRecordingError={chat.setTranscriptionFailure}
          onTranscribe={(audio) => void chat.transcribeAudio(audio)}
          toolsEnabled={chat.toolSettings.mode !== "off"}
        />
      </section>

      {drawer ? (
        <>
          <button
            type="button"
            aria-label="Close drawer"
            className="absolute inset-0 z-20 bg-background/50"
            onClick={() => setDrawer(null)}
          />
          <AssistantDrawer
            mode={drawer}
            apiUrl={chat.apiUrl}
            sessions={chat.sessions}
            currentThreadId={chat.currentThreadId}
            contextPreference={pageContext.preference}
            modelId={chat.modelId}
            reasoningEffort={chat.reasoningEffort}
            memory={chat.memory}
            toolSettings={chat.toolSettings}
            onApiUrlChange={chat.setApiUrl}
            onContextPreferenceChange={pageContext.setPreference}
            onModelChange={chat.setModelId}
            onReasoningEffortChange={chat.setReasoningEffort}
            onMemoryChange={chat.setMemory}
            onToolSettingsChange={(settings) => void chat.setToolSettings(settings)}
            onClose={() => setDrawer(null)}
            onLoadSession={(sessionId) => {
              chat.loadSession(sessionId);
              setDrawer(null);
            }}
            onDeleteSession={chat.deleteSession}
          />
        </>
      ) : null}
    </main>
  );
}

function compactChatError(message: string) {
  if (
    message.includes("components.ComponentMod.handler is not a function") ||
    message.trimStart().startsWith("<!DOCTYPE html")
  ) {
    return "Backend API returned a Next.js dev-server error. Restart the API server on port 3001; if it repeats, clear apps/api/.next and restart.";
  }

  if (message.length > 280) {
    return `${message.slice(0, 280)}...`;
  }

  return message;
}
