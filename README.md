# WebMCP Relay Playground

An educational Node.js MCP server that relays tools exposed by an external
WebMCP-enabled web application running in a local browser.

## Planned architecture

This repository contains only the Node.js relay:

- `src/mcp/` exposes browser tools to MCP clients over stdio.
- `src/relay/` manages the local WebSocket connection and relay protocol.

The WebMCP-enabled web application is external to this repository. It connects to
the relay over a localhost WebSocket.

The implementation will be added incrementally so each step can be explained and
tested independently. Node.js executes the TypeScript source directly using its
built-in type stripping, so the project does not have a build step.

## Requirements

- Node.js 24.16 or later
- npm 10 or later

The repository pins Node.js `24.16.0` in `.nvmrc` and `.node-version` for common
version managers.

## Development

Install dependencies:

```sh
npm install
```

Check formatting:

```sh
npm run format:check
```
