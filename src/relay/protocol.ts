import type { Tool } from '@modelcontextprotocol/sdk/types.js';

const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;

export type ToolsReplaceMessage = {
  type: 'tools.replace';
  tools: Tool[];
};

export class RelayProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RelayProtocolError';
  }
}

export function parseRelayMessage(json: string): ToolsReplaceMessage {
  let value: unknown;

  try {
    value = JSON.parse(json);
  } catch {
    throw new RelayProtocolError('Message must be valid JSON');
  }

  if (!isRecord(value) || value.type !== 'tools.replace') {
    throw new RelayProtocolError('Unsupported relay message type');
  }

  if (!Array.isArray(value.tools)) {
    throw new RelayProtocolError('tools.replace must include a tools array');
  }

  const tools = value.tools.map(parseTool);
  const names = new Set(tools.map((tool) => tool.name));

  if (names.size !== tools.length) {
    throw new RelayProtocolError('Tool names must be unique');
  }

  return {
    type: 'tools.replace',
    tools,
  };
}

function parseTool(value: unknown): Tool {
  if (!isRecord(value)) {
    throw new RelayProtocolError('Each tool must be an object');
  }

  if (typeof value.name !== 'string' || !TOOL_NAME_PATTERN.test(value.name)) {
    throw new RelayProtocolError(`Invalid tool name: ${String(value.name)}`);
  }

  if (
    value.description !== undefined &&
    typeof value.description !== 'string'
  ) {
    throw new RelayProtocolError(
      `Tool "${value.name}" has an invalid description`,
    );
  }

  if (value.title !== undefined && typeof value.title !== 'string') {
    throw new RelayProtocolError(`Tool "${value.name}" has an invalid title`);
  }

  const inputSchema = parseInputSchema(value.name, value.inputSchema);

  return {
    name: value.name,
    inputSchema,
    ...(value.title === undefined ? {} : { title: value.title }),
    ...(value.description === undefined
      ? {}
      : { description: value.description }),
  };
}

function parseInputSchema(
  toolName: string,
  value: unknown,
): Tool['inputSchema'] {
  if (!isRecord(value) || value.type !== 'object') {
    throw new RelayProtocolError(
      `Tool "${toolName}" must have an object inputSchema`,
    );
  }

  if (value.properties !== undefined && !isRecord(value.properties)) {
    throw new RelayProtocolError(
      `Tool "${toolName}" has invalid inputSchema properties`,
    );
  }

  if (
    value.required !== undefined &&
    (!Array.isArray(value.required) ||
      !value.required.every((item) => typeof item === 'string'))
  ) {
    throw new RelayProtocolError(
      `Tool "${toolName}" has an invalid required list`,
    );
  }

  return value as Tool['inputSchema'];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
