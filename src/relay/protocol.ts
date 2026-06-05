import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';

export type ToolsReplaceMessage = {
  type: 'tools.replace';
  tools: Tool[];
};

export type ToolResultMessage = {
  type: 'tool.result';
  id: string;
  result: CallToolResult;
};

export type ToolErrorMessage = {
  type: 'tool.error';
  id: string;
  error: {
    message: string;
  };
};

export type BrowserMessage =
  | ToolsReplaceMessage
  | ToolResultMessage
  | ToolErrorMessage;

export type ToolCallMessage = {
  type: 'tool.call';
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export function parseBrowserMessage(json: string): BrowserMessage {
  let value: unknown;

  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('Message must be valid JSON');
  }

  if (!isRecord(value)) {
    throw new Error('Relay message must be an object');
  }

  if (value.type === 'tools.replace') {
    return parseToolsReplaceMessage(value);
  }

  if (value.type === 'tool.result') {
    return parseToolResultMessage(value);
  }

  if (value.type === 'tool.error') {
    return parseToolErrorMessage(value);
  }

  throw new Error(`Unsupported relay message type: ${String(value.type)}`);
}

function parseToolsReplaceMessage(
  value: Record<string, unknown>,
): ToolsReplaceMessage {
  if (!Array.isArray(value.tools)) {
    throw new Error('tools.replace must include a tools array');
  }

  const tools = value.tools;
  const toolNames = new Set<string>();

  tools.forEach((tool, index) => {
    validateTool(tool, index);

    const isDuplicateName = toolNames.has(tool.name);

    if (isDuplicateName) {
      throw new Error(`Duplicate tool name: "${tool.name}"`);
    }

    toolNames.add(tool.name);
  });

  return {
    type: 'tools.replace',
    tools,
  };
}

function parseToolResultMessage(
  value: Record<string, unknown>,
): ToolResultMessage {
  if (typeof value.id !== 'string' || value.id.length === 0) {
    throw new Error('tool.result must include an id');
  }

  const id = value.id;
  const result = value.result;

  if (!isRecord(result) || !Array.isArray(result.content)) {
    throw new Error('tool.result must include a result with content');
  }

  return {
    type: 'tool.result',
    id,
    result: result as CallToolResult,
  };
}

function parseToolErrorMessage(
  value: Record<string, unknown>,
): ToolErrorMessage {
  if (typeof value.id !== 'string' || value.id.length === 0) {
    throw new Error('tool.error must include an id');
  }

  const id = value.id;
  const error = value.error;

  if (!isRecord(error) || typeof error.message !== 'string') {
    throw new Error('tool.error must include an error message');
  }

  const errorMessage = error.message;

  return {
    type: 'tool.error',
    id,
    error: {
      message: errorMessage,
    },
  };
}

function validateTool(value: unknown, index: number): asserts value is Tool {
  const isToolObject = isRecord(value);

  if (!isToolObject) {
    throw new Error(`Tool at index ${index} must be an object`);
  }

  const hasName = typeof value.name === 'string' && value.name.length > 0;

  if (!hasName) {
    throw new Error(`Tool at index ${index} must have a non-empty name`);
  }

  const inputSchema = value.inputSchema;
  const hasInputSchema = isRecord(inputSchema);

  if (!hasInputSchema) {
    throw new Error(`Tool "${value.name}" must have an object inputSchema`);
  }

  const hasObjectInputSchema = inputSchema.type === 'object';

  if (!hasObjectInputSchema) {
    throw new Error(`Tool "${value.name}" must have an object inputSchema`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
