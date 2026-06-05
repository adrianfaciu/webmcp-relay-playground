import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseBrowserMessage } from '../src/relay/protocol.ts';

describe('parseBrowserMessage', () => {
  it('parses a tools.replace message', () => {
    const message = parseBrowserMessage(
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
    assert.equal(message.type, 'tools.replace');
    assert.equal(message.tools[0]?.name, 'add_task');
    assert.deepEqual(message.tools[0]?.annotations, {
      destructiveHint: false,
    });
  });

  it('parses a tool result', () => {
    const message = parseBrowserMessage(
      JSON.stringify({
        type: 'tool.result',
        id: 'call-1',
        result: {
          content: [{ type: 'text', text: 'Task added' }],
        },
      }),
    );

    assert.equal(message.type, 'tool.result');
    assert.equal(message.id, 'call-1');
  });

  it('parses a tool error', () => {
    const message = parseBrowserMessage(
      JSON.stringify({
        type: 'tool.error',
        id: 'call-1',
        error: {
          message: 'Task title is required',
        },
      }),
    );

    assert.equal(message.type, 'tool.error');
    assert.equal(message.error.message, 'Task title is required');
  });

  it('rejects duplicate tool names', () => {
    const message = JSON.stringify({
      type: 'tools.replace',
      tools: [
        { name: 'task', inputSchema: { type: 'object' } },
        { name: 'task', inputSchema: { type: 'object' } },
      ],
    });

    assert.throws(() => parseBrowserMessage(message), Error);
  });

  it('rejects unsupported messages', () => {
    assert.throws(() => parseBrowserMessage('{"type":"unknown"}'), Error);
  });
});
