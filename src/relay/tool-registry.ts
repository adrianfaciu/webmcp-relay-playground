import type { Tool } from '@modelcontextprotocol/sdk/types.js';

export class ToolRegistry {
  #tools: Tool[] = [];

  replace(tools: Tool[]): void {
    this.#tools = structuredClone(tools);
  }

  clear(): boolean {
    if (this.#tools.length === 0) {
      return false;
    }

    this.#tools = [];
    return true;
  }

  list(): Tool[] {
    return structuredClone(this.#tools);
  }
}
