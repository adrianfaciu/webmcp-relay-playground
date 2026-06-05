import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ToolRegistry } from '../src/relay/tool-registry.ts';

describe('ToolRegistry', () => {
  it('replaces and clears the complete tool list', () => {
    const registry = new ToolRegistry();
    const tools = [
      {
        name: 'list_tasks',
        description: 'List tasks',
        inputSchema: { type: 'object' as const },
      },
    ];

    registry.replace(tools);

    assert.deepEqual(registry.list(), tools);
    assert.equal(registry.clear(), true);
    assert.deepEqual(registry.list(), []);
    assert.equal(registry.clear(), false);
  });

  it('does not expose mutable registry state', () => {
    const registry = new ToolRegistry();
    registry.replace([
      {
        name: 'list_tasks',
        inputSchema: { type: 'object' },
      },
    ]);

    const listedTools = registry.list();
    listedTools[0]!.name = 'changed';

    assert.equal(registry.list()[0]?.name, 'list_tasks');
  });
});
