import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseRelayMessage } from '../src/relay/protocol.ts';

describe('parseRelayMessage', () => {
  it('parses a tools.replace message', () => {
    const message = parseRelayMessage(
      JSON.stringify({
        type: 'tools.replace',
        tools: [
          {
            name: 'add_task',
            description: 'Add a task',
            annotations: {
              destructiveHint: false,
            },
            inputSchema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
              },
              required: ['title'],
            },
          },
        ],
      }),
    );

    assert.equal(message.type, 'tools.replace');
    assert.equal(message.tools[0]?.name, 'add_task');
    assert.deepEqual(message.tools[0]?.annotations, {
      destructiveHint: false,
    });
  });

  it('rejects duplicate tool names', () => {
    const message = JSON.stringify({
      type: 'tools.replace',
      tools: [
        { name: 'task', inputSchema: { type: 'object' } },
        { name: 'task', inputSchema: { type: 'object' } },
      ],
    });

    assert.throws(() => parseRelayMessage(message), Error);
  });

  it('rejects unsupported messages', () => {
    assert.throws(() => parseRelayMessage('{"type":"tool.call"}'), Error);
  });
});
