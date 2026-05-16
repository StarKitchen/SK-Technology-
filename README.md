# SK-Technology-

SK AI Service — **SK AI Designer**, an AI-powered UI/layout designer.

Describe a web page or screen in plain language and the app generates a complete,
self-contained, responsive HTML design using Claude. Preview it live, view the
code, copy it, or download it.

## Architecture

- **`client/`** — React + Vite + TypeScript front end. Prompt input, live preview
  (sandboxed `iframe`), and a code view.
- **`server/`** — Node + Express API. The `/api/generate` endpoint streams a design
  from the Claude API (`claude-opus-4-7`) back to the browser over SSE.

## Prerequisites

- Node.js 20+
- An Anthropic API key — get one at https://console.anthropic.com/

## Setup

```bash
# 1. Install dependencies (installs both workspaces)
npm install

# 2. Configure the API key
cp server/.env.example server/.env
# then edit server/.env and set ANTHROPIC_API_KEY
```

## Run

```bash
npm run dev
```

This starts both the API server (http://localhost:3001) and the Vite dev server
(http://localhost:5173). Open **http://localhost:5173**.

The Vite dev server proxies `/api` requests to the API server, so you only need
the one URL.

## Production build

```bash
npm run build      # builds the client into client/dist
npm start          # runs the API server
```

Serve `client/dist` with any static host and point it at the API server.

## How it works

1. You enter a description and click **Generate design**.
2. The browser POSTs the prompt to `/api/generate`.
3. The server calls Claude with a UI-designer system prompt and streams the
   generated HTML back as Server-Sent Events.
4. The client renders the HTML in a sandboxed `iframe` as it streams in.
