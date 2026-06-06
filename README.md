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
const annotationNames = [
  'readOnlyHint',
  'destructiveHint',
  'idempotentHint',
  'openWorldHint',
];

if (
  !modelContext ||
  typeof modelContext.getTools !== 'function' ||
  typeof modelContext.executeTool !== 'function'
) {
  throw new Error('This browser does not expose the required WebMCP APIs');
}

let activeConnection;
let reconnectTimer;

function connectToRelay() {
  clearTimeout(reconnectTimer);
  const connection = new WebSocket(relayUrl);
  activeConnection = connection;

  connection.addEventListener('open', () => publishTools(connection));
  connection.addEventListener('message', ({ data }) =>
    handleToolCall(connection, data),
  );
  connection.addEventListener('error', () => connection.close());
  connection.addEventListener('close', () => {
    const isCurrentConnection = activeConnection === connection;

    if (isCurrentConnection) {
      reconnectTimer = setTimeout(connectToRelay, reconnectDelayMs);
    }
  });
}

async function handleToolCall(connection, data) {
  let call;

  try {
    call = parseToolCall(data);
    const tools = await getPageTools();
    const tool = tools.find((candidate) => candidate.name === call.name);

    if (!tool) {
      throw new Error(`Unknown WebMCP tool: "${call.name}"`);
    }

    const value = await modelContext.executeTool(
      tool,
      JSON.stringify(call.arguments),
    );

    send(connection, {
      type: 'tool.result',
      id: call.id,
      result: {
        content: [{ type: 'text', text: formatResult(value) }],
      },
    });
  } catch (error) {
    if (!call) {
      console.error('Ignoring invalid relay message', error);
      return;
    }

    send(connection, {
      type: 'tool.error',
      id: call.id,
      error: {
        message: error instanceof Error ? error.message : String(error),
      },
    });
  }
}

async function publishTools(connection = activeConnection) {
  try {
    const tools = await getPageTools();

    send(connection, {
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
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: parseInputSchema(tool.inputSchema),
    annotations: getSupportedAnnotations(tool.annotations),
  };
}

function getSupportedAnnotations(annotations = {}) {
  const supportedAnnotations = {};

  for (const name of annotationNames) {
    if (typeof annotations[name] === 'boolean') {
      supportedAnnotations[name] = annotations[name];
    }
  }

  return supportedAnnotations;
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

function parseToolCall(data) {
  const message = JSON.parse(data);
  const isMessageObject =
    typeof message === 'object' && message !== null && !Array.isArray(message);

  if (!isMessageObject || message.type !== 'tool.call') {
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

  return message;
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

function send(connection, message) {
  const isConnected = connection?.readyState === WebSocket.OPEN;

  if (isConnected) {
    connection.send(JSON.stringify(message));
  }
}

modelContext.addEventListener('toolchange', () => publishTools());
connectToRelay();
```

The bridge filters `getTools()` to tools owned by the current page, which keeps
cross-frame discovery outside this example. It republishes the full tool list
after reconnecting or receiving a `toolchange` event.
