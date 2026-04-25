import {
  CheckCircle2,
  KeyRound,
  MessageSquare,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import type { ContextPreference } from "@4gent/shared";
import type { ChatSession } from "@/hooks/useSidebarChat";
import { Button } from "@/components/ui/button";
import { healthEndpoint } from "@/lib/api";
import { useState } from "react";

type DrawerMode = "history" | "settings";

export function AssistantDrawer({
  mode,
  apiUrl,
  sessions,
  currentThreadId,
  contextPreference,
  onApiUrlChange,
  onContextPreferenceChange,
  onClose,
  onLoadSession,
  onDeleteSession,
}: {
  mode: DrawerMode;
  apiUrl: string;
  sessions: ChatSession[];
  currentThreadId: string;
  contextPreference: ContextPreference;
  onApiUrlChange: (apiUrl: string) => void;
  onContextPreferenceChange: (preference: ContextPreference) => void;
  onClose: () => void;
  onLoadSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  return (
    <aside className="absolute inset-y-0 right-0 z-30 flex w-[86%] max-w-[360px] flex-col border-l bg-background shadow-xl">
      <div className="flex h-12 items-center justify-between border-b px-3">
        <h2 className="text-sm font-medium">
          {mode === "history" ? "History" : "Settings"}
        </h2>
        <Button variant="ghost" size="icon" className="size-8" onClick={onClose}>
          <XCircle className="size-4 text-muted-foreground" />
        </Button>
      </div>

      {mode === "history" ? (
        <HistoryPanel
          sessions={sessions}
          currentThreadId={currentThreadId}
          onLoadSession={onLoadSession}
          onDeleteSession={onDeleteSession}
        />
      ) : (
        <SettingsPanel
          apiUrl={apiUrl}
          contextPreference={contextPreference}
          onApiUrlChange={onApiUrlChange}
          onContextPreferenceChange={onContextPreferenceChange}
        />
      )}
    </aside>
  );
}

function HistoryPanel({
  sessions,
  currentThreadId,
  onLoadSession,
  onDeleteSession,
}: {
  sessions: ChatSession[];
  currentThreadId: string;
  onLoadSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  if (sessions.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-sm text-muted-foreground">
        <MessageSquare className="size-5" />
        <p>No saved conversations yet.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-2">
      {sessions.map((session) => (
        <div
          key={session.id}
          className="group flex items-start gap-2 rounded-md px-2 py-2 hover:bg-accent"
        >
          <button
            type="button"
            className="min-w-0 flex-1 text-left"
            onClick={() => onLoadSession(session.id)}
          >
            <div className="truncate text-sm font-medium">{session.title}</div>
            <div className="text-xs text-muted-foreground">
              {new Date(session.updatedAt).toLocaleString()}
              {session.id === currentThreadId ? " · Current" : ""}
            </div>
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 opacity-70 group-hover:opacity-100"
            onClick={() => onDeleteSession(session.id)}
            title="Delete conversation"
          >
            <Trash2 className="size-3.5 text-muted-foreground" />
          </Button>
        </div>
      ))}
    </div>
  );
}

function SettingsPanel({
  apiUrl,
  contextPreference,
  onApiUrlChange,
  onContextPreferenceChange,
}: {
  apiUrl: string;
  contextPreference: ContextPreference;
  onApiUrlChange: (apiUrl: string) => void;
  onContextPreferenceChange: (preference: ContextPreference) => void;
}) {
  const [draftApiUrl, setDraftApiUrl] = useState(apiUrl);
  const [status, setStatus] = useState<"idle" | "ok" | "error" | "checking">("idle");

  const save = () => {
    onApiUrlChange(draftApiUrl.trim());
    setStatus("idle");
  };

  const check = async () => {
    setStatus("checking");

    try {
      const response = await fetch(healthEndpoint(draftApiUrl), {
        method: "GET",
      });
      setStatus(response.ok ? "ok" : "error");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-3">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Backend API URL</span>
        <input
          value={draftApiUrl}
          onChange={(event) => setDraftApiUrl(event.target.value)}
          className="h-9 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          placeholder="http://localhost:3001"
        />
      </label>

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={save}>
          Save
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={check}>
          Check
        </Button>
        {status === "ok" ? (
          <span className="inline-flex items-center gap-1 text-xs text-green-600">
            <CheckCircle2 className="size-3.5" />
            Connected
          </span>
        ) : null}
        {status === "error" ? (
          <span className="inline-flex items-center gap-1 text-xs text-destructive">
            <XCircle className="size-3.5" />
            No health response
          </span>
        ) : null}
        {status === "checking" ? (
          <span className="text-xs text-muted-foreground">Checking...</span>
        ) : null}
      </div>

      <p className="text-xs leading-5 text-muted-foreground">
        The extension sends chat requests to this backend. Provider keys stay on
        the backend; the Chrome extension should never store them.
      </p>

      <section className="flex flex-col gap-2 border-t pt-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-muted-foreground" />
          <h3 className="text-sm font-medium">Browser context</h3>
        </div>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-xs text-muted-foreground">Default context sent to chat</span>
          <select
            value={contextPreference}
            onChange={(event) =>
              onContextPreferenceChange(event.target.value as ContextPreference)
            }
            className="h-9 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <option value="current-page">Page I am on only</option>
            <option value="all-pages">All pages in current browser window</option>
            <option value="none">None</option>
          </select>
        </label>
        <p className="text-xs leading-5 text-muted-foreground">
          Current page can include selected text and a page excerpt. All pages
          adds open-tab titles and URLs, but does not read every tab body.
        </p>
      </section>

      <section className="flex flex-col gap-3 border-t pt-4">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-muted-foreground" />
          <h3 className="text-sm font-medium">Provider API keys</h3>
        </div>
        {providerKeyRows.map((provider) => (
          <label key={provider.env} className="flex flex-col gap-1 text-sm">
            <span className="text-xs font-medium">{provider.label}</span>
            <input
              type="password"
              disabled
              value=""
              placeholder={`${provider.env} is managed by the backend`}
              className="h-9 rounded-md border bg-muted/40 px-3 text-sm outline-none"
            />
          </label>
        ))}
        <p className="text-xs leading-5 text-muted-foreground">
          API keys should be saved by the backend after auth is added. This UI
          shows where key management belongs without storing secrets in Chrome.
        </p>
      </section>
    </div>
  );
}

const providerKeyRows = [
  { label: "OpenAI", env: "OPENAI_API_KEY" },
  { label: "Google", env: "GOOGLE_GENERATIVE_AI_API_KEY" },
  { label: "Anthropic", env: "ANTHROPIC_API_KEY" },
  { label: "Perplexity", env: "PERPLEXITY_API_KEY" },
  { label: "MoonshotAI", env: "MOONSHOT_API_KEY" },
  { label: "xAI Grok", env: "XAI_API_KEY" },
] as const;
