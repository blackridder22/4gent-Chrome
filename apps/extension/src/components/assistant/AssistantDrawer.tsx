import {
  Brain,
  CheckCircle2,
  Download,
  KeyRound,
  MessageSquare,
  ShieldCheck,
  Trash2,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  defaultMemorySettings,
  defaultToolSettings,
  type CloudProvider,
  type ContextPreference,
  getReasoningCapability,
  isOllamaModelId,
  type ModelId,
  type PersonalizationMemory,
  type ProviderApiKeys,
  type ReasoningEffort,
  type ToolMode,
  type ToolSettings,
} from "@4gent/shared";
import type { ChatSession } from "@/hooks/useSidebarChat";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { healthEndpoint } from "@/lib/api";
import {
  clearMemorySettings,
  normalizeMemoryList,
  saveMemorySettings,
} from "@/lib/memory";
import {
  deleteProviderKey,
  getProviderKeys,
  maskProviderKey,
  saveProviderKey,
} from "@/lib/provider-keys";
import { useEffect, useState } from "react";
import { ModelSelect } from "./ModelSelect";

type DrawerMode = "history" | "settings";
type SettingsTab = "general" | "models" | "keys" | "tools" | "memory";

export function AssistantDrawer({
  mode,
  apiUrl,
  sessions,
  currentThreadId,
  contextPreference,
  modelId,
  reasoningEffort,
  memory,
  toolSettings,
  onApiUrlChange,
  onContextPreferenceChange,
  onModelChange,
  onReasoningEffortChange,
  onMemoryChange,
  onToolSettingsChange,
  onClose,
  onLoadSession,
  onDeleteSession,
}: {
  mode: DrawerMode;
  apiUrl: string;
  sessions: ChatSession[];
  currentThreadId: string;
  contextPreference: ContextPreference;
  modelId: ModelId;
  reasoningEffort?: ReasoningEffort;
  memory?: PersonalizationMemory;
  toolSettings?: ToolSettings;
  onApiUrlChange: (apiUrl: string) => void;
  onContextPreferenceChange: (preference: ContextPreference) => void;
  onModelChange: (modelId: ModelId) => void;
  onReasoningEffortChange: (effort: ReasoningEffort | undefined) => void;
  onMemoryChange: (memory: PersonalizationMemory) => void;
  onToolSettingsChange: (settings: ToolSettings) => void;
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
          modelId={modelId}
          reasoningEffort={reasoningEffort}
          memory={memory}
          toolSettings={toolSettings}
          onApiUrlChange={onApiUrlChange}
          onContextPreferenceChange={onContextPreferenceChange}
          onModelChange={onModelChange}
          onReasoningEffortChange={onReasoningEffortChange}
          onMemoryChange={onMemoryChange}
          onToolSettingsChange={onToolSettingsChange}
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
  modelId,
  reasoningEffort,
  memory,
  toolSettings,
  onApiUrlChange,
  onContextPreferenceChange,
  onModelChange,
  onReasoningEffortChange,
  onMemoryChange,
  onToolSettingsChange,
}: {
  apiUrl: string;
  contextPreference: ContextPreference;
  modelId: ModelId;
  reasoningEffort?: ReasoningEffort;
  memory?: PersonalizationMemory;
  toolSettings?: ToolSettings;
  onApiUrlChange: (apiUrl: string) => void;
  onContextPreferenceChange: (preference: ContextPreference) => void;
  onModelChange: (modelId: ModelId) => void;
  onReasoningEffortChange: (effort: ReasoningEffort | undefined) => void;
  onMemoryChange: (memory: PersonalizationMemory) => void;
  onToolSettingsChange: (settings: ToolSettings) => void;
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [draftApiUrl, setDraftApiUrl] = useState(apiUrl);
  const [status, setStatus] = useState<"idle" | "ok" | "error" | "checking">("idle");
  const [providerKeys, setProviderKeys] = useState<ProviderApiKeys>({});
  const [draftProviderKeys, setDraftProviderKeys] = useState<
    Partial<Record<CloudProvider, string>>
  >({});
  const [draftMemory, setDraftMemory] = useState<PersonalizationMemory>(
    memory ?? defaultMemorySettings,
  );
  const [draftToolSettings, setDraftToolSettings] = useState<ToolSettings>(
    toolSettings ?? defaultToolSettings,
  );
  const [memoryStatus, setMemoryStatus] = useState<"idle" | "saved" | "cleared">("idle");

  useEffect(() => {
    void getProviderKeys().then(setProviderKeys);
  }, []);

  useEffect(() => {
    if (memory) {
      setDraftMemory(memory);
    }
  }, [memory]);

  useEffect(() => {
    if (toolSettings) {
      setDraftToolSettings(toolSettings);
    }
  }, [toolSettings]);

  const save = () => {
    onApiUrlChange(draftApiUrl.trim());
    setStatus("idle");
  };

  const saveKey = async (provider: CloudProvider) => {
    const key = draftProviderKeys[provider]?.trim();

    if (!key) {
      return;
    }

    const nextKeys = await saveProviderKey(provider, key);
    setProviderKeys(nextKeys);
    setDraftProviderKeys((current) => ({ ...current, [provider]: "" }));
  };

  const deleteKey = async (provider: CloudProvider) => {
    const nextKeys = await deleteProviderKey(provider);
    setProviderKeys(nextKeys);
    setDraftProviderKeys((current) => ({ ...current, [provider]: "" }));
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

  const saveMemory = async () => {
    const nextMemory = await saveMemorySettings(draftMemory);
    setDraftMemory(nextMemory);
    onMemoryChange(nextMemory);
    setMemoryStatus("saved");
  };

  const clearMemory = async () => {
    const nextMemory = await clearMemorySettings();
    setDraftMemory(nextMemory);
    onMemoryChange(nextMemory);
    setMemoryStatus("cleared");
  };

  const exportMemory = () => {
    const blob = new Blob([JSON.stringify(draftMemory, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "4gent-memory.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const setToolMode = (mode: ToolMode) => {
    const nextSettings: ToolSettings = {
      mode,
      requireApprovalForActions: true,
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const reasoningCapability = getReasoningCapability(modelId);
  const isOllamaModel = isOllamaModelId(modelId);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 overflow-x-auto border-b px-2 py-2">
        {settingsTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`h-8 rounded-md px-2.5 text-xs font-medium ${
              activeTab === tab.id
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === "general" ? (
          <div className="flex flex-col gap-5">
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

            <section className="flex flex-col gap-2 border-t pt-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-muted-foreground" />
                <h3 className="text-sm font-medium">Browser context</h3>
              </div>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-xs text-muted-foreground">
                  Default context sent to chat
                </span>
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
            </section>
          </div>
        ) : null}

        {activeTab === "models" ? (
          <div className="flex flex-col gap-5">
            <section className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Brain className="size-4 text-muted-foreground" />
                <h3 className="text-sm font-medium">Default model</h3>
              </div>
              <ModelSelect value={modelId} onValueChange={onModelChange} apiUrl={apiUrl} />
            </section>

            <section className="flex flex-col gap-2 border-t pt-4">
              <h3 className="text-sm font-medium">Reasoning default</h3>
              {reasoningCapability.kind === "none" ? (
                <p className="text-xs text-muted-foreground">
                  No reasoning control for the selected model.
                </p>
              ) : (
                <Select
                  value={
                    reasoningCapability.kind === "toggle"
                      ? reasoningEffort
                        ? "on"
                        : "off"
                      : reasoningEffort
                  }
                  onValueChange={(value) => {
                    if (reasoningCapability.kind === "toggle") {
                      onReasoningEffortChange(value === "on" ? "medium" : undefined);
                      return;
                    }

                    onReasoningEffortChange(value as ReasoningEffort);
                  }}
                >
                  <SelectTrigger size="sm" className="h-8">
                    <SelectValue placeholder="Reasoning" />
                  </SelectTrigger>
                  <SelectContent>
                    {reasoningCapability.kind === "toggle" ? (
                      <>
                        <SelectItem value="off">
                          {isOllamaModel ? "Thinking off" : "Reasoning off"}
                        </SelectItem>
                        <SelectItem value="on">
                          {isOllamaModel ? "Thinking on" : "Reasoning on"}
                        </SelectItem>
                      </>
                    ) : (
                      reasoningCapability.options.map((effort) => (
                        <SelectItem key={effort} value={effort}>
                          {effort}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              )}
            </section>

            <section className="flex flex-col gap-2 border-t pt-4 text-xs text-muted-foreground">
              <h3 className="text-sm font-medium text-foreground">Title generation</h3>
              <p>
                {isOllamaModel
                  ? "Local fallback titles are used for Ollama."
                  : "Cloud title generation is enabled for this model."}
              </p>
            </section>
          </div>
        ) : null}

        {activeTab === "keys" ? (
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-medium">Provider API keys</h3>
            </div>
            {providerKeyRows.map((provider) => {
              const savedKey = providerKeys[provider.id];
              const draftKey = draftProviderKeys[provider.id] ?? "";

              return (
                <div key={provider.id} className="flex flex-col gap-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">{provider.label}</span>
                    <span className="text-xs text-muted-foreground">
                      {savedKey ? "Saved locally" : "Not saved"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={draftKey}
                      placeholder={savedKey ? maskProviderKey(savedKey) : "Paste API key"}
                      onChange={(event) =>
                        setDraftProviderKeys((current) => ({
                          ...current,
                          [provider.id]: event.target.value,
                        }))
                      }
                      className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 shrink-0"
                      disabled={!draftKey.trim()}
                      onClick={() => void saveKey(provider.id)}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="size-9 shrink-0"
                      disabled={!savedKey}
                      onClick={() => void deleteKey(provider.id)}
                      title={`Delete ${provider.label} key`}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </section>
        ) : null}

        {activeTab === "tools" ? (
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Wrench className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-medium">Tool calling mode</h3>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-md border bg-muted/40 p-1">
              {toolModeRows.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={`h-8 rounded px-2 text-xs font-medium ${
                    draftToolSettings.mode === mode.id
                      ? "bg-background shadow-sm"
                      : "text-muted-foreground hover:bg-background/60"
                  }`}
                  onClick={() => setToolMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
              <span className="text-xs font-medium">Require approval for actions</span>
              <input
                type="checkbox"
                checked
                disabled
                className="size-4 accent-primary"
              />
            </label>
          </section>
        ) : null}

        {activeTab === "memory" ? (
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Brain className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-medium">Memory</h3>
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="text-xs font-medium">Use personalization memory</span>
              <input
                type="checkbox"
                checked={draftMemory.enabled}
                onChange={(event) =>
                  setDraftMemory((current) => ({
                    ...current,
                    enabled: event.target.checked,
                  }))
                }
                className="size-4 accent-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs text-muted-foreground">Profile</span>
              <textarea
                value={draftMemory.profile}
                onChange={(event) =>
                  setDraftMemory((current) => ({
                    ...current,
                    profile: event.target.value,
                  }))
                }
                className="min-h-24 resize-none rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs text-muted-foreground">Preferences</span>
              <textarea
                value={draftMemory.preferences.join("\n")}
                onChange={(event) =>
                  setDraftMemory((current) => ({
                    ...current,
                    preferences: normalizeMemoryList(event.target.value),
                  }))
                }
                className="min-h-20 resize-none rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs text-muted-foreground">Facts</span>
              <textarea
                value={draftMemory.facts.join("\n")}
                onChange={(event) =>
                  setDraftMemory((current) => ({
                    ...current,
                    facts: normalizeMemoryList(event.target.value),
                  }))
                }
                className="min-h-20 resize-none rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" onClick={() => void saveMemory()}>
                Save
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={exportMemory}>
                <Download className="size-3.5" />
                Export JSON
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void clearMemory()}
              >
                Clear
              </Button>
              {memoryStatus !== "idle" ? (
                <span className="text-xs text-muted-foreground">
                  {memoryStatus === "saved" ? "Saved" : "Cleared"}
                </span>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

const settingsTabs = [
  { id: "general", label: "General" },
  { id: "models", label: "Models" },
  { id: "keys", label: "Keys" },
  { id: "tools", label: "Tools" },
  { id: "memory", label: "Memory" },
] as const satisfies Array<{ id: SettingsTab; label: string }>;

const toolModeRows = [
  { id: "auto", label: "Auto" },
  { id: "slash-only", label: "Slash only" },
  { id: "off", label: "Off" },
] as const satisfies Array<{ id: ToolMode; label: string }>;

const providerKeyRows = [
  { label: "OpenAI", id: "openai" },
  { label: "Google", id: "google" },
  { label: "Anthropic", id: "anthropic" },
  { label: "Perplexity", id: "perplexity" },
  { label: "MoonshotAI", id: "moonshotai" },
  { label: "xAI Grok", id: "xai" },
] as const;
