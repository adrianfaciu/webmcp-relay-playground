import type { Tool } from '@modelcontextprotocol/sdk/types.js';

export type ToolsReplaceMessage = {
  type: 'tools.replace';
  tools: Tool[];
};

export function parseRelayMessage(json: string): ToolsReplaceMessage {
  let value: unknown;

  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('Message must be valid JSON');
  }

  if (!isRecord(value)) {
    throw new Error('Expected a tools.replace message');
  }

  const isToolsReplaceMessage = value.type === 'tools.replace';

  if (!isToolsReplaceMessage) {
    throw new Error('Expected a tools.replace message');
  }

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
