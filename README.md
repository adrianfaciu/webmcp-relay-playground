# WebMCP Relay Playground

An educational project that explores how an MCP server can relay tools exposed by
a web application running in a local browser.

## Planned architecture

The project will contain three small parts:

- `src/mcp/` exposes browser tools to MCP clients over stdio.
- `src/relay/` manages the local WebSocket connection and relay protocol.
- `web/` contains the example web application and its WebMCP bridge.

Implementation will be added incrementally so each step can be explained and
tested independently.

## Requirements

- Node.js 20 or later
- npm 10 or later

## Development

Install dependencies:

```sh
npm install
```

Check formatting:

```sh
npm run format:check
```
