import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  srcDir: "src",
  manifest: {
    name: "4gent",
    description: "AI side panel for Chrome with page context.",
    version: "0.0.1",
    permissions: ["sidePanel", "activeTab", "storage", "scripting"],
    host_permissions: [
      "http://localhost:3000/*",
      "http://localhost:3001/*",
      "https://YOUR_API_HOST/*",
    ],
    action: {
      default_title: "Open 4gent",
    },
    side_panel: {
      default_path: "sidepanel.html",
    },
  },
  vite: () => ({
    plugins: [react(), tailwindcss()],
  }),
  dev: {
    server: {
      port: 3002,
      origin: "http://localhost:3002",
      strictPort: true,
    },
  },
});
