# @askable-ui/mcp

MCP server and browser bridge primitives for askable UI context.

## What this repo is for

This package turns askable's semantic UI context into MCP-friendly resources and tools.

Instead of relying on generic browser scraping, screenshot OCR, or DOM reconstruction, askable-mcp exposes the app-authored meaning of the UI:

- current focus (`ui_context`)
- recent interaction history (`ui_history`)
- visible annotated elements (`ui_viewport`)
- a command channel for explicit focus actions (`select_element`)

## Why this is different from generic browser MCP

Generic browser MCP servers help agents inspect or control web pages.

askable-mcp is a different layer:
- **browser MCP** reconstructs meaning from DOM/layout/screenshots
- **askable-mcp** exposes semantic context the app already knows

Example:

```json
{
  "metric": "revenue",
  "delta": "-12%",
  "period": "Q3",
  "screen": "RevenueScreen"
}
```

That makes the MCP surface much higher-signal for copilots, IDE agents, and desktop AI tools.

## Current slice

This initial repo setup ships:

- `createAskableMcpSnapshot()` — serialize an `AskableContext` into an MCP-friendly session snapshot
- `createAskableMcpBridge()` — send snapshot updates through an injected transport
- `AskableMcpServer` — in-memory session/resource/tool state
- `createAskableMcpSdkServer()` — MCP SDK adapter exposing askable resources and the `select_element` tool

## Install

```bash
npm install @askable-ui/mcp @askable-ui/core
```

## Example

```ts
import { createAskableContext } from '@askable-ui/core';
import {
  AskableMcpServer,
  createAskableMcpBridge,
  createAskableMcpSdkServer,
} from '@askable-ui/mcp';

const ctx = createAskableContext({ viewport: true });
const state = new AskableMcpServer({
  onCommand(command) {
    console.log('bridge command', command);
  },
});

createAskableMcpBridge({
  ctx,
  sessionId: 'dashboard-tab',
  pageUrl: 'https://app.example.com/revenue',
  pageTitle: 'Revenue dashboard',
  includeViewport: true,
  transport: {
    send(message) {
      state.ingestBridgeMessage(message);
    },
  },
});

const mcpServer = createAskableMcpSdkServer(state, {
  name: 'askable-mcp',
  version: '0.1.0',
});
```

## Planned follow-up work

- stdio runner for Claude Desktop / Cursor local usage
- Streamable HTTP / WebSocket deployment story
- browser-side command handling for `select_element`
- multi-session routing and active-session selection
- setup docs for Claude Desktop and Cursor

## Development

```bash
npm install
npm test
npm run build
```
