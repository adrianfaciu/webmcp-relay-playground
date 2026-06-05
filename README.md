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

## Browser relay

The MCP server listens for one browser connection at:

```text
ws://127.0.0.1:8765
```

Set `WEBMCP_RELAY_PORT` to use a different local port.

The browser publishes its complete current tool list with:

```json
{
  "type": "tools.replace",
  "tools": [
    {
      "name": "add_task",
      "description": "Add a task",
      "inputSchema": {
        "type": "object",
        "properties": {
          "title": { "type": "string" }
        },
        "required": ["title"]
      }
    }
  ]
}
```

Replacing the list or disconnecting the browser updates MCP tool discovery.

When an MCP client invokes a tool, the relay sends:

```json
{
  "type": "tool.call",
  "id": "generated-request-id",
  "name": "add_task",
  "arguments": {
    "title": "Write article"
  }
}
```

The browser replies with an MCP tool result:

```json
{
  "type": "tool.result",
  "id": "generated-request-id",
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Task added"
      }
    ]
  }
}
```

Or with an error:

```json
{
  "type": "tool.error",
  "id": "generated-request-id",
  "error": {
    "message": "Task title is required"
  }
}
```
