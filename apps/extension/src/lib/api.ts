export const defaultApiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

export function normalizeApiUrl(value: string) {
  return value.trim().replace(/\/$/, "");
}

export function chatEndpoint(apiUrl = defaultApiUrl) {
  return `${normalizeApiUrl(apiUrl)}/api/chat`;
}

export function healthEndpoint(apiUrl = defaultApiUrl) {
  return `${normalizeApiUrl(apiUrl)}/api/health`;
}

export function modelsEndpoint(apiUrl = defaultApiUrl) {
  return `${normalizeApiUrl(apiUrl)}/api/models`;
}

export function titleEndpoint(apiUrl = defaultApiUrl) {
  return `${normalizeApiUrl(apiUrl)}/api/title`;
}

export function transcriptionEndpoint(apiUrl = defaultApiUrl) {
  return `${normalizeApiUrl(apiUrl)}/api/transcribe`;
}

export function consoleLogEndpoint(apiUrl = defaultApiUrl) {
  return `${normalizeApiUrl(apiUrl)}/api/console/log`;
}
