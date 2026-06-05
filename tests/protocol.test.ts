import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  parseRelayMessage,
  RelayProtocolError,
} from '../src/relay/protocol.ts';

describe('parseRelayMessage', () => {
  it('parses a tools.replace message', () => {
    const message = parseRelayMessage(
      JSON.stringify({
        type: 'tools.replace',
        tools: [
          {
            name: 'add_task',
            description: 'Add a task',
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
  });

  it('rejects duplicate tool names', () => {
    const message = JSON.stringify({
      type: 'tools.replace',
      tools: [
        { name: 'task', inputSchema: { type: 'object' } },
        { name: 'task', inputSchema: { type: 'object' } },
      ],
    });

    assert.throws(() => parseRelayMessage(message), RelayProtocolError);
  });

  it('rejects unsupported messages', () => {
    assert.throws(
      () => parseRelayMessage('{"type":"tool.call"}'),
      RelayProtocolError,
    );
  });
});
