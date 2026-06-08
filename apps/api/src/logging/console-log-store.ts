type ConsoleLevel = "debug" | "info" | "log" | "warn" | "error";

export type ConsoleLogEntry = {
  id: string;
  level: ConsoleLevel;
  timestamp: string;
  source: "backend" | "extension";
  message: string;
  args: unknown[];
};

type ConsoleStore = {
  installed: boolean;
  entries: ConsoleLogEntry[];
  originals: Partial<Record<ConsoleLevel, (...args: unknown[]) => void>>;
};

const MAX_LOG_ENTRIES = 500;
const STORE_KEY = "__agent_chrome_console_log_store__";
const SECRET_KEY_PATTERN =
  /(api[_-]?key|authorization|bearer|token|secret|password|credential|providerkey)/i;

export function installConsoleLogCapture() {
  const store = getStore();

  if (store.installed) {
    return;
  }

  store.installed = true;

  for (const level of ["debug", "info", "log", "warn", "error"] as const) {
    const original = console[level].bind(console) as (...args: unknown[]) => void;
    store.originals[level] = original;

    console[level] = (...args: unknown[]) => {
      appendConsoleLog(level, args);
      original(...args);
    };
  }
}

export function getConsoleLogs(options?: {
  limit?: number;
  level?: ConsoleLevel;
}) {
  const store = getStore();
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), MAX_LOG_ENTRIES);
  const entries = options?.level
    ? store.entries.filter((entry) => entry.level === options.level)
    : store.entries;

  return entries.slice(-limit);
}

export function clearConsoleLogs() {
  getStore().entries = [];
}

export function recordConsoleLog(
  level: ConsoleLevel,
  args: unknown[],
  source: ConsoleLogEntry["source"] = "backend",
) {
  appendConsoleLog(level, args, source);
}

function appendConsoleLog(
  level: ConsoleLevel,
  args: unknown[],
  source: ConsoleLogEntry["source"] = "backend",
) {
  const store = getStore();
  const normalizedArgs = args.map((arg) => normalizeLogValue(arg, 0));
  const entry: ConsoleLogEntry = {
    id: crypto.randomUUID(),
    level,
    timestamp: new Date().toISOString(),
    source,
    message: normalizedArgs.map(formatMessagePart).join(" "),
    args: normalizedArgs,
  };

  store.entries.push(entry);

  if (store.entries.length > MAX_LOG_ENTRIES) {
    store.entries.splice(0, store.entries.length - MAX_LOG_ENTRIES);
  }
}

function getStore(): ConsoleStore {
  const globalStore = globalThis as typeof globalThis & {
    [STORE_KEY]?: ConsoleStore;
  };

  globalStore[STORE_KEY] ??= {
    installed: false,
    entries: [],
    originals: {},
  };

  return globalStore[STORE_KEY];
}

function normalizeLogValue(value: unknown, depth: number): unknown {
  if (depth > 4) {
    return "[Max depth]";
  }

  if (typeof value === "string") {
    return redactString(value);
  }

  if (
    value == null ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
      stack: redactString(value.stack ?? ""),
    };
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => normalizeLogValue(item, depth + 1));
  }

  if (typeof value === "object") {
    const output: Record<string, unknown> = {};

    for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
      output[key] = SECRET_KEY_PATTERN.test(key)
        ? "[REDACTED]"
        : normalizeLogValue(nestedValue, depth + 1);
    }

    return output;
  }

  return String(value);
}

function formatMessagePart(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function redactString(value: string) {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/sk-[A-Za-z0-9._-]{12,}/g, "sk-[REDACTED]")
    .slice(0, 8_000);
}
