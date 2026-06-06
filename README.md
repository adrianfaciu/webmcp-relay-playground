# WebMCP Relay Playground

An educational Node.js MCP server that relays tools exposed by an external
WebMCP-enabled web application running in a local browser.

## Architecture

This repository contains only the Node.js relay:

- `src/server.ts` exposes browser tools to MCP clients over stdio.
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

## Browser bridge example

The following example runs in the web application's page context after its
WebMCP tools have been registered. It uses the experimental imperative API
currently exposed by Chrome and used by the
[WebMCP Model Context Tool Inspector](https://github.com/beaufortfrancois/model-context-tool-inspector):
`getTools()`, `executeTool()`, and the `toolchange` event.

These inspection and execution methods are not part of the normative
[WebMCP draft published on June 5, 2026](https://webmachinelearning.github.io/webmcp/).
The example deliberately does not use `navigator.modelContextTesting`.

```js
const relayUrl = 'ws://127.0.0.1:8765';
const reconnectDelayMs = 1_000;
const modelContext = document.modelContext || navigator.modelContext;

if (
  !modelContext ||
  typeof modelContext.getTools !== 'function' ||
  typeof modelContext.executeTool !== 'function'
) {
  throw new Error('This browser does not expose the required WebMCP APIs');
}

let socket;
let reconnectTimer;

function connectToRelay() {
  clearTimeout(reconnectTimer);
  socket = new WebSocket(relayUrl);

  socket.addEventListener('open', publishTools);

  socket.addEventListener('message', async ({ data }) => {
    let message;

    try {
      message = JSON.parse(data);
      validateToolCall(message);

      const tools = await getPageTools();
      const tool = tools.find((candidate) => candidate.name === message.name);

      if (!tool) {
        throw new Error(`Unknown WebMCP tool: "${message.name}"`);
      }

      const value = await modelContext.executeTool(
        tool,
        JSON.stringify(message.arguments),
      );

      send({
        type: 'tool.result',
        id: message.id,
        result: {
          content: [
            {
              type: 'text',
              text: formatResult(value),
            },
          ],
        },
      });
    } catch (error) {
      const id = message?.id;
      const hasRequestId = typeof id === 'string' && id.length > 0;

      if (!hasRequestId) {
        console.error('Ignoring invalid relay message', error);
        return;
      }

      send({
        type: 'tool.error',
        id,
        error: {
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  });

  socket.addEventListener('close', scheduleReconnect);
  socket.addEventListener('error', () => socket.close());
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connectToRelay, reconnectDelayMs);
}

async function publishTools() {
  try {
    const tools = await getPageTools();

    send({
      type: 'tools.replace',
      tools: tools.map(toSerializableTool),
    });
  } catch (error) {
    console.error('Unable to publish WebMCP tools', error);
  }
}

async function getPageTools() {
  const tools = await modelContext.getTools();

  return tools.filter((tool) => tool.window === window);
}

function toSerializableTool(tool) {
  const serializedTool = {
    name: tool.name,
    description: tool.description,
    inputSchema: parseInputSchema(tool.inputSchema),
  };

  if (typeof tool.title === 'string') {
    serializedTool.title = tool.title;
  }

  if (tool.annotations?.readOnlyHint === true) {
    serializedTool.annotations = {
      readOnlyHint: true,
    };
  }

  return serializedTool;
}

function parseInputSchema(inputSchema) {
  if (typeof inputSchema !== 'string') {
    return inputSchema || { type: 'object' };
  }

  if (inputSchema.length === 0) {
    return { type: 'object' };
  }

  return JSON.parse(inputSchema);
}

function validateToolCall(message) {
  const isObject =
    typeof message === 'object' && message !== null && !Array.isArray(message);

  if (!isObject || message.type !== 'tool.call') {
    throw new Error('Expected a tool.call message');
  }

  const hasId = typeof message.id === 'string' && message.id.length > 0;
  const hasName = typeof message.name === 'string' && message.name.length > 0;
  const hasArguments =
    typeof message.arguments === 'object' &&
    message.arguments !== null &&
    !Array.isArray(message.arguments);

  if (!hasId || !hasName || !hasArguments) {
    throw new Error('tool.call requires an id, name, and arguments object');
  }
}

function formatResult(value) {
  if (typeof value === 'string') {
    return value;
  }

  try {
    const json = JSON.stringify(value, null, 2);
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
}

function send(message) {
  const isConnected = socket?.readyState === WebSocket.OPEN;

  if (isConnected) {
    socket.send(JSON.stringify(message));
  }
}

modelContext.addEventListener('toolchange', publishTools);
connectToRelay();
```

The bridge filters `getTools()` to tools owned by the current page, which keeps
cross-frame discovery outside this example. It republishes the full tool list
after reconnecting or receiving a `toolchange` event.
