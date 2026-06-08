import {
  Brain,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Globe2,
  KeyRound,
  MessageSquare,
  Plus,
  PlugZap,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  defaultMemorySettings,
  defaultToolSettings,
  chromeToolCategories,
  type CloudProvider,
  type ChromeToolApprovalMode,
  type ChromeToolCategory,
  type ContextPreference,
  getReasoningCapability,
  isOllamaModelId,
  type LocalMemoryEntryKind,
  type McpPluginConfig,
  type McpPluginTransport,
  type MemoryProvider,
  type ModelId,
  type PersonalizationMemory,
  type ProviderApiKeys,
  type ReasoningEffort,
  type ToolMode,
  type ToolSettings,
  type WebCredentialProvider,
  type WebExtractProvider,
  type WebSearchProvider,
  type WebToolApiKeys,
} from "@agent-chrome/shared";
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
  deleteSupermemoryApiKey,
  createLocalMemoryEntry,
  getSupermemoryApiKey,
  maskSupermemoryApiKey,
  saveMemorySettings,
  saveSupermemoryApiKey,
  SUPERMEMORY_API_KEY_STORAGE_KEY,
} from "@/lib/memory";
import {
  deleteProviderKey,
  getProviderKeys,
  maskProviderKey,
  saveProviderKey,
} from "@/lib/provider-keys";
import {
  deleteWebProviderKey,
  getWebProviderKeys,
  maskWebProviderKey,
  saveWebProviderKey,
  WEB_PROVIDER_KEYS_STORAGE_KEY,
} from "@/lib/web-provider-keys";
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
    <aside className="drawer-panel absolute inset-y-0 right-0 z-30 flex w-[86%] max-w-[360px] flex-col border-l bg-card shadow-[var(--shadow-surface)]">
      <div className="app-panel-header flex h-12 items-center justify-between px-3">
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
          className="group flex items-start gap-2 rounded-[var(--control-radius)] px-2 py-2 hover:bg-accent"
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
  const [webProviderKeys, setWebProviderKeys] = useState<WebToolApiKeys>({});
  const [draftWebProviderKeys, setDraftWebProviderKeys] = useState<
    Partial<Record<WebCredentialProvider, string>>
  >({});
  const [draftMemory, setDraftMemory] = useState<PersonalizationMemory>(
    memory ?? defaultMemorySettings,
  );
  const [supermemoryApiKey, setSupermemoryApiKey] = useState<string>();
  const [draftSupermemoryApiKey, setDraftSupermemoryApiKey] = useState("");
  const [draftToolSettings, setDraftToolSettings] = useState<ToolSettings>(
    toolSettings ?? defaultToolSettings,
  );
  const [memoryStatus, setMemoryStatus] = useState<
    "idle" | "saved" | "cleared" | "key-saved" | "key-deleted"
  >("idle");

  useEffect(() => {
    void getProviderKeys().then(setProviderKeys);
    void getWebProviderKeys().then(setWebProviderKeys);
    void getSupermemoryApiKey().then(setSupermemoryApiKey);
  }, []);

  useEffect(() => {
    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local") {
        return;
      }

      if (changes[SUPERMEMORY_API_KEY_STORAGE_KEY]) {
        void getSupermemoryApiKey().then(setSupermemoryApiKey);
      }

      if (changes[WEB_PROVIDER_KEYS_STORAGE_KEY]) {
        void getWebProviderKeys().then(setWebProviderKeys);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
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

  const saveWebKey = async (provider: WebCredentialProvider) => {
    const key = draftWebProviderKeys[provider]?.trim();

    if (!key) {
      return;
    }

    const nextKeys = await saveWebProviderKey(provider, key);
    setWebProviderKeys(nextKeys);
    setDraftWebProviderKeys((current) => ({ ...current, [provider]: "" }));
  };

  const deleteWebKey = async (provider: WebCredentialProvider) => {
    const nextKeys = await deleteWebProviderKey(provider);
    setWebProviderKeys(nextKeys);
    setDraftWebProviderKeys((current) => ({ ...current, [provider]: "" }));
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

  const saveSupermemoryKey = async () => {
    const savedKey = await saveSupermemoryApiKey(draftSupermemoryApiKey);

    if (!savedKey) {
      return;
    }

    setSupermemoryApiKey(savedKey);
    setDraftSupermemoryApiKey("");
    setMemoryStatus("key-saved");
  };

  const deleteSupermemoryKey = async () => {
    await deleteSupermemoryApiKey();
    setSupermemoryApiKey(undefined);
    setDraftSupermemoryApiKey("");
    setMemoryStatus("key-deleted");
  };

  const setMemoryProvider = (provider: MemoryProvider) => {
    setDraftMemory((current) => ({
      ...current,
      provider,
    }));
    setMemoryStatus("idle");
  };

  const addMemoryEntry = () => {
    setDraftMemory((current) => ({
      ...current,
      enabled: true,
      entries: [
        createLocalMemoryEntry({
          kind: "fact",
          source: "user",
        }),
        ...current.entries,
      ],
    }));
    setMemoryStatus("idle");
  };

  const updateMemoryEntry = (
    entryId: string,
    patch: { kind?: LocalMemoryEntryKind; text?: string },
  ) => {
    setDraftMemory((current) => ({
      ...current,
      enabled: true,
      entries: current.entries.map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              ...patch,
              updatedAt: Date.now(),
            }
          : entry,
      ),
    }));
    setMemoryStatus("idle");
  };

  const deleteMemoryEntry = (entryId: string) => {
    setDraftMemory((current) => ({
      ...current,
      entries: current.entries.filter((entry) => entry.id !== entryId),
    }));
    setMemoryStatus("idle");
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
    anchor.download = "agent-chrome-memory.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const setToolMode = (mode: ToolMode) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      mode,
      requireApprovalForActions: true,
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const updateWebTools = (patch: Partial<ToolSettings["webTools"]>) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      webTools: {
        ...draftToolSettings.webTools,
        ...patch,
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const setMcpPluginsEnabled = (enabled: boolean) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      mcpPlugins: {
        ...draftToolSettings.mcpPlugins,
        enabled,
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const addMcpPlugin = () => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      mcpPlugins: {
        ...draftToolSettings.mcpPlugins,
        enabled: true,
        plugins: [createDraftMcpPlugin(), ...draftToolSettings.mcpPlugins.plugins],
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const updateMcpPlugin = (
    pluginId: string,
    patch: Partial<McpPluginConfig>,
  ) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      mcpPlugins: {
        ...draftToolSettings.mcpPlugins,
        plugins: draftToolSettings.mcpPlugins.plugins.map((plugin) =>
          plugin.id === pluginId ? { ...plugin, ...patch } : plugin,
        ),
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const deleteMcpPlugin = (pluginId: string) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      mcpPlugins: {
        ...draftToolSettings.mcpPlugins,
        plugins: draftToolSettings.mcpPlugins.plugins.filter(
          (plugin) => plugin.id !== pluginId,
        ),
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const setChromeToolsEnabled = (enabled: boolean) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      chromeTools: {
        ...draftToolSettings.chromeTools,
        enabled,
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const setChromeToolApprovalMode = (approvalMode: ChromeToolApprovalMode) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      chromeTools: {
        ...draftToolSettings.chromeTools,
        approvalMode,
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const setChromeToolFollowAgentTab = (followAgentTab: boolean) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      chromeTools: {
        ...draftToolSettings.chromeTools,
        followAgentTab,
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const setChromeToolCategory = (category: ChromeToolCategory, enabled: boolean) => {
    const nextSettings: ToolSettings = {
      ...draftToolSettings,
      chromeTools: {
        ...draftToolSettings.chromeTools,
        categories: {
          ...draftToolSettings.chromeTools.categories,
          [category]: enabled,
        },
      },
    };
    setDraftToolSettings(nextSettings);
    onToolSettingsChange(nextSettings);
  };

  const reasoningCapability = getReasoningCapability(modelId);
  const isOllamaModel = isOllamaModelId(modelId);
  const memoryEngineLabel =
    draftMemory.provider === "supermemory" ? "Supermemory" : "agent-chrome-mem";
  const localMemoryCount = draftMemory.entries.filter((entry) =>
    entry.text.trim(),
  ).length;
  const profileMemoryCount = draftMemory.entries.filter(
    (entry) => entry.kind === "profile" && entry.text.trim(),
  ).length;
  const preferenceMemoryCount = draftMemory.entries.filter(
    (entry) => entry.kind === "preference" && entry.text.trim(),
  ).length;
  const factMemoryCount = draftMemory.entries.filter(
    (entry) => entry.kind === "fact" && entry.text.trim(),
  ).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="segmented-control mx-2 mt-2 flex gap-1 overflow-x-auto">
        {settingsTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`segmented-option h-7 px-2.5 text-xs font-medium ${
              activeTab === tab.id
                ? "segmented-option-active"
                : ""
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
                className="field-control h-9 px-3 text-sm"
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

            <section className="settings-section flex flex-col gap-2">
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
                  className="field-control h-9 px-3 text-sm"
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

            <section className="settings-section flex flex-col gap-2">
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
                  <SelectTrigger size="sm" className="control-compact h-8">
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

            <section className="settings-section flex flex-col gap-2 text-xs text-muted-foreground">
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
                      className="field-control h-9 min-w-0 flex-1 px-3 text-sm"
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
            <div className="segmented-control grid grid-cols-3 gap-1">
              {toolModeRows.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={`segmented-option h-7 px-2 text-xs font-medium ${
                    draftToolSettings.mode === mode.id
                      ? "segmented-option-active"
                      : ""
                  }`}
                  onClick={() => setToolMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <label className="context-chip flex items-center justify-between gap-3 rounded-[var(--control-radius)] px-3 py-2 text-sm">
              <span className="text-xs font-medium">Require approval for actions</span>
              <input
                type="checkbox"
                checked
                disabled
                className="size-4 accent-primary"
              />
            </label>
            <section className="settings-section flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-medium">Chrome tools</h3>
                  <p className="text-xs leading-5 text-muted-foreground">
                    Let Agent Chrome control the browser when tools are enabled.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftToolSettings.chromeTools.enabled}
                  onChange={(event) => setChromeToolsEnabled(event.target.checked)}
                  className="size-4 shrink-0 accent-primary"
                />
              </div>

              <div className="segmented-control grid grid-cols-2 gap-1">
                {chromeApprovalModeRows.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    className={`segmented-option h-7 px-2 text-xs font-medium ${
                      draftToolSettings.chromeTools.approvalMode === mode.id
                        ? "segmented-option-active"
                        : ""
                    }`}
                    onClick={() => setChromeToolApprovalMode(mode.id)}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <label className="context-chip flex items-center justify-between gap-3 rounded-[var(--control-radius)] px-3 py-2 text-sm">
                <span className="text-xs font-medium">Go to the tab agent is working</span>
                <input
                  type="checkbox"
                  checked={draftToolSettings.chromeTools.followAgentTab}
                  onChange={(event) =>
                    setChromeToolFollowAgentTab(event.target.checked)
                  }
                  className="size-4 accent-primary"
                  disabled={!draftToolSettings.chromeTools.enabled}
                />
              </label>

              <div className="overflow-hidden rounded-[var(--control-radius)] border bg-card">
                {chromeToolCategories.map((category) => (
                  <label
                    key={category}
                    className="flex items-center justify-between gap-3 border-b px-3 py-2 text-sm last:border-b-0"
                  >
                    <span className="text-xs font-medium">
                      {chromeToolCategoryLabels[category]}
                    </span>
                    <input
                      type="checkbox"
                      checked={draftToolSettings.chromeTools.categories[category]}
                      onChange={(event) =>
                        setChromeToolCategory(category, event.target.checked)
                      }
                      className="size-4 accent-primary"
                      disabled={!draftToolSettings.chromeTools.enabled}
                    />
                  </label>
                ))}
              </div>

              <p className="text-xs leading-5 text-muted-foreground">
                {draftToolSettings.chromeTools.enabled
                  ? `Chrome tools on · ${
                      draftToolSettings.chromeTools.approvalMode === "automatic"
                        ? "Automatic"
                        : "Approval required"
                    }`
                  : "Chrome tools off"}
              </p>
            </section>
          </section>
        ) : null}

        {activeTab === "memory" ? (
          <section className="flex flex-col gap-3">
            <section className="surface-raised flex flex-col gap-3 rounded-[var(--surface-radius)] p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="agent-mark grid size-8 shrink-0 place-items-center rounded-[var(--control-radius)] bg-primary/80">
                    <Brain className="size-4 text-primary-foreground" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-medium">Agent memory</h3>
                    <p className="truncate text-xs text-muted-foreground">
                      {memoryEngineLabel}
                    </p>
                  </div>
                </div>
                <label className="status-pill inline-flex shrink-0 items-center gap-2 rounded-[var(--control-radius)] px-2 py-1 text-[11px]">
                  <span>{draftMemory.enabled ? "Active" : "Paused"}</span>
                  <input
                    type="checkbox"
                    checked={draftMemory.enabled}
                    onChange={(event) =>
                      setDraftMemory((current) => ({
                        ...current,
                        enabled: event.target.checked,
                      }))
                    }
                    className="size-3.5 accent-primary"
                  />
                </label>
              </div>

              <div className="segmented-control grid grid-cols-2 gap-1">
                {memoryProviderRows.map((provider) => (
                  <button
                    key={provider.id}
                    type="button"
                    className={`segmented-option min-h-8 px-2 text-left text-xs font-medium ${
                      draftMemory.provider === provider.id
                        ? "segmented-option-active"
                        : ""
                    }`}
                    onClick={() => setMemoryProvider(provider.id)}
                  >
                    <span className="block truncate">{provider.label}</span>
                    <span className="block truncate text-[10px] font-normal text-muted-foreground">
                      {provider.caption}
                    </span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="context-chip rounded-[var(--control-radius)] px-2 py-1.5">
                  <span className="block text-[10px] text-muted-foreground">Profile</span>
                  <span className="font-medium">{profileMemoryCount}</span>
                </div>
                <div className="context-chip rounded-[var(--control-radius)] px-2 py-1.5">
                  <span className="block text-[10px] text-muted-foreground">Rules</span>
                  <span className="font-medium">{preferenceMemoryCount}</span>
                </div>
                <div className="context-chip rounded-[var(--control-radius)] px-2 py-1.5">
                  <span className="block text-[10px] text-muted-foreground">Facts</span>
                  <span className="font-medium">{factMemoryCount}</span>
                </div>
              </div>
            </section>

            {draftMemory.provider === "supermemory" ? (
              <section className="settings-section flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Database className="size-4 text-muted-foreground" />
                    <div>
                      <h3 className="text-sm font-medium">Supermemory connection</h3>
                      <p className="text-xs leading-5 text-muted-foreground">
                        Search, profile, and approved saves.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {supermemoryApiKey ? "Saved locally" : "Not saved"}
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="password"
                    value={draftSupermemoryApiKey}
                    placeholder={
                      supermemoryApiKey
                        ? maskSupermemoryApiKey(supermemoryApiKey)
                        : "Paste Supermemory API key"
                    }
                    onChange={(event) =>
                      setDraftSupermemoryApiKey(event.target.value)
                    }
                    className="field-control h-9 min-w-0 flex-1 px-3 text-sm"
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 shrink-0"
                    disabled={!draftSupermemoryApiKey.trim()}
                    onClick={() => void saveSupermemoryKey()}
                  >
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-9 shrink-0"
                    disabled={!supermemoryApiKey}
                    onClick={() => void deleteSupermemoryKey()}
                    title="Delete Supermemory key"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>

                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="text-xs text-muted-foreground">Container tag</span>
                  <input
                    value={draftMemory.supermemory.containerTag}
                    onChange={(event) =>
                      setDraftMemory((current) => ({
                        ...current,
                        supermemory: {
                          ...current.supermemory,
                          containerTag: event.target.value,
                        },
                      }))
                    }
                    className="field-control h-9 px-3 text-sm"
                    placeholder="agent-chrome-mem"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="text-xs text-muted-foreground">
                    Base URL optional
                  </span>
                  <input
                    value={draftMemory.supermemory.baseUrl}
                    onChange={(event) =>
                      setDraftMemory((current) => ({
                        ...current,
                        supermemory: {
                          ...current.supermemory,
                          baseUrl: event.target.value,
                        },
                      }))
                    }
                    className="field-control h-9 px-3 text-sm"
                    placeholder="https://api.supermemory.ai"
                  />
                </label>
              </section>
            ) : (
              <section className="settings-section flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Sparkles className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium">agent-chrome-mem</h3>
                      <p className="text-xs leading-5 text-muted-foreground">
                        Structured local records the agent can read, create, edit, merge, and delete.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 shrink-0"
                    onClick={addMemoryEntry}
                  >
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>

                <div className="flex flex-col gap-2">
                  {draftMemory.entries.length > 0 ? (
                    draftMemory.entries.map((entry) => (
                      <article
                        key={entry.id}
                        className="surface-raised flex flex-col gap-2 rounded-[var(--surface-radius)] p-3"
                      >
                        <div className="flex items-center gap-2">
                          <select
                            value={entry.kind}
                            onChange={(event) =>
                              updateMemoryEntry(entry.id, {
                                kind: event.target.value as LocalMemoryEntryKind,
                              })
                            }
                            className="field-control h-7 min-w-0 flex-1 px-2 text-xs"
                          >
                            <option value="profile">Profile</option>
                            <option value="preference">Preference</option>
                            <option value="fact">Fact</option>
                            <option value="instruction">Instruction</option>
                            <option value="project">Project</option>
                          </select>
                          <span className="status-pill rounded-[var(--control-radius)] px-2 py-1 text-[10px] capitalize">
                            {entry.status === "archived" ? "archived" : entry.source}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 shrink-0"
                            onClick={() => deleteMemoryEntry(entry.id)}
                            title="Delete memo"
                          >
                            <Trash2 className="size-3.5 text-muted-foreground" />
                          </Button>
                        </div>
                        <textarea
                          value={entry.text}
                          onChange={(event) =>
                            updateMemoryEntry(entry.id, {
                              text: event.target.value,
                            })
                          }
                          className="field-control min-h-20 resize-y px-3 py-2 text-sm"
                          placeholder="A durable memory the agent should use later."
                        />
                      </article>
                    ))
                  ) : (
                    <div className="surface-raised rounded-[var(--surface-radius)] p-3 text-sm text-muted-foreground">
                      No local memory records yet.
                    </div>
                  )}
                </div>
              </section>
            )}
            <div className="settings-section flex flex-wrap items-center gap-2">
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
                  {memoryStatusLabels[memoryStatus]}
                </span>
              ) : null}
              {draftMemory.provider === "agent-chrome-mem" ? (
                <span className="ml-auto text-xs text-muted-foreground">
                  {localMemoryCount} local entries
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

const chromeApprovalModeRows = [
  { id: "automatic", label: "Automatic" },
  { id: "approval-required", label: "Approval Required" },
] as const satisfies Array<{ id: ChromeToolApprovalMode; label: string }>;

const chromeToolCategoryLabels = {
  navigation: "Navigation",
  input: "Input",
  debugging: "Debugging",
  network: "Network",
  emulation: "Emulation",
  performance: "Performance",
  memory: "Memory",
  extensions: "Extensions",
} as const satisfies Record<ChromeToolCategory, string>;

const memoryProviderRows = [
  {
    id: "agent-chrome-mem",
    label: "Built-in",
    caption: "Local",
  },
  {
    id: "supermemory",
    label: "Supermemory",
    caption: "Cloud",
  },
] as const satisfies Array<{
  id: MemoryProvider;
  label: string;
  caption: string;
}>;

const memoryStatusLabels = {
  saved: "Saved",
  cleared: "Cleared",
  "key-saved": "Key saved",
  "key-deleted": "Key deleted",
} as const;

const providerKeyRows = [
  { label: "OpenAI", id: "openai" },
  { label: "DeepSeek", id: "deepseek" },
  { label: "Mistral", id: "mistral" },
  { label: "Google", id: "google" },
  { label: "Anthropic", id: "anthropic" },
  { label: "Perplexity", id: "perplexity" },
  { label: "MoonshotAI", id: "moonshotai" },
  { label: "xAI Grok", id: "xai" },
] as const;
