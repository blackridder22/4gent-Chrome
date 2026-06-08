import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  srcDir: "src",
  manifest: {
    name: "4gent",
    description: "AI side panel for Chrome with page context.",
    version: "4.0.0",
    permissions: [
      "sidePanel",
      "activeTab",
      "storage",
      "scripting",
      "tabs",
      "debugger",
      "audioCapture",
      "clipboardWrite",
    ],
    host_permissions: [
      "http://localhost:3000/*",
      "http://localhost:3001/*",
      "https://YOUR_API_HOST/*",
    ],
    action: {
      default_title: "Open 4gent",
      default_icon: {
        "16": "agent-chrome-16.png",
        "48": "agent-chrome-48.png",
        "128": "agent-chrome-128.png",
      },
    },
    icons: {
      "16": "agent-chrome-16.png",
      "48": "agent-chrome-48.png",
      "128": "agent-chrome-128.png",
    },
    side_panel: {
      default_path: "sidepanel.html",
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  dev: {
    server: {
      port: 3002,
      origin: "http://localhost:3002",
      strictPort: true,
    },
  },
});
