# Dev Servers And Chrome

This repo runs two separate dev surfaces:

```txt
Backend API:          http://localhost:3001
Extension dev server: http://localhost:3002
Unpacked extension:   apps/extension/.output/chrome-mv3-dev
```

The Chrome side panel is not opened from `http://localhost:3002` like a normal
website. The WXT dev server serves hot-reload assets, but Chrome loads the
extension from the unpacked extension folder.

## 1. Start The Backend API

From the repo root:

```bash
pnpm --filter @agent-chrome/api dev
```

Expected URL:

```txt
http://localhost:3001
```

Quick checks:

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/models
```

The extension Settings drawer uses tabs. Open `Settings -> General` and set:

```txt
http://localhost:3001
```

## 2. Start The Extension Dev Server

In another terminal, from the repo root:

```bash
pnpm --filter @agent-chrome/extension dev
```

Expected WXT dev server URL:

```txt
http://localhost:3002
```

Expected unpacked extension folder:

```txt
apps/extension/.output/chrome-mv3-dev
```

## 3. Open Chrome Automatically With The Extension

### Option A: Let WXT Launch Chrome

From the repo root:

```bash
pnpm --filter @agent-chrome/extension exec wxt --browser chrome
```

This starts the extension dev server and asks WXT to launch Chrome with the dev
extension loaded.

If the backend is not already running, start it separately:

```bash
pnpm --filter @agent-chrome/api dev
```

### Option B: macOS Chrome Command

Use this when you want a clean Chrome profile dedicated to extension testing:

```bash
open -na "Google Chrome" --args \
  --user-data-dir="/tmp/agent-chrome-dev-profile" \
  --disable-extensions-except="$PWD/apps/extension/.output/chrome-mv3-dev" \
  --load-extension="$PWD/apps/extension/.output/chrome-mv3-dev" \
  "http://localhost:3002"
```

Keep the WXT dev server running while using this Chrome window.

## 4. Manual Chrome Load Flow

If automatic launch does not work:

1. Open Chrome.
2. Go to:

```txt
chrome://extensions
```

3. Enable `Developer mode`.
4. Click `Load unpacked`.
5. Select:

```txt
apps/extension/.output/chrome-mv3-dev
```

6. Pin or click the `4gent` extension icon.
7. The side panel should open.

## 5. One Command For Both Dev Servers

From the repo root:

```bash
pnpm dev
```

This runs Turbo dev for both workspaces:

```txt
@agent-chrome/api       -> Next.js API on 3001
@agent-chrome/extension -> WXT dev server on 3002
```

After `pnpm dev`, open Chrome with Option A, Option B, or the manual load flow.

## Troubleshooting

### Backend URL Fails In The Extension

Confirm the API is running:

```bash
curl http://localhost:3001/api/health
```

Then open `Settings -> General` in the side panel and set:

```txt
Backend API URL = http://localhost:3001
```

### Extension Output Folder Missing

Run:

```bash
pnpm --filter @agent-chrome/extension dev
```

WXT will create:

```txt
apps/extension/.output/chrome-mv3-dev
```

### Port Already In Use

API:

```bash
lsof -ti tcp:3001
```

Extension:

```bash
lsof -ti tcp:3002
```

Stop the process using the port, then restart the matching dev server.

### Side Panel Opens But Chat Fails

Check:

```bash
curl http://localhost:3001/api/models
```

For Ollama testing, also check:

```bash
curl http://127.0.0.1:11434/api/tags
```

If Ollama is not running:

```bash
ollama serve
```

For Ollama reasoning tests, select an installed Ollama model in
`Settings -> Models` or the composer model picker, turn Thinking on, and use a
model that supports Ollama `think`.
