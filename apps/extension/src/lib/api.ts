export const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

export function chatEndpoint() {
  return `${apiUrl.replace(/\/$/, "")}/api/chat`;
}
