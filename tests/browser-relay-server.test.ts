import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { WebSocket } from 'ws';

import { BrowserRelayServer } from '../src/relay/browser-relay-server.ts';
import { ToolRegistry } from '../src/relay/tool-registry.ts';

describe('BrowserRelayServer', () => {
  let server: BrowserRelayServer | undefined;

  afterEach(async () => {
    await server?.close();
  });

  it('replaces tools and clears them when the browser disconnects', async () => {
    const registry = new ToolRegistry();
    let changeCount = 0;
    server = new BrowserRelayServer({
      host: '127.0.0.1',
      port: 0,
      registry,
      onToolsChanged: () => {
        changeCount += 1;
      },
    });
    await server.start();

    const browser = new WebSocket(`ws://127.0.0.1:${server.port}`);
    await waitForEvent(browser, 'open');

    browser.send(
      JSON.stringify({
        type: 'tools.replace',
        tools: [
          {
            name: 'list_tasks',
            description: 'List tasks',
            inputSchema: { type: 'object' },
          },
        ],
      }),
    );

    await waitForCondition(() => registry.list().length === 1);
    assert.equal(changeCount, 1);

    browser.close();
    await waitForEvent(browser, 'close');
    await waitForCondition(() => registry.list().length === 0);
    assert.equal(changeCount, 2);
  });

  it('rejects a second browser connection', async () => {
    server = new BrowserRelayServer({
      host: '127.0.0.1',
      port: 0,
      registry: new ToolRegistry(),
      onToolsChanged: () => {},
    });
    await server.start();

    const firstBrowser = new WebSocket(`ws://127.0.0.1:${server.port}`);
    await waitForEvent(firstBrowser, 'open');

    const secondBrowser = new WebSocket(`ws://127.0.0.1:${server.port}`);
    const [code] = await waitForEvent(secondBrowser, 'close');

    assert.equal(code, 1013);
    firstBrowser.close();
    await waitForEvent(firstBrowser, 'close');
  });
});

function waitForEvent(
  socket: WebSocket,
  event: 'open' | 'close',
): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const handleError = (error: Error) => {
      socket.off(event, handleEvent);
      reject(error);
    };
    const handleEvent = (...args: unknown[]) => {
      socket.off('error', handleError);
      resolve(args);
    };

    socket.once('error', handleError);
    socket.once(event, handleEvent);
  });
}

async function waitForCondition(condition: () => boolean): Promise<void> {
  const timeoutAt = Date.now() + 1_000;

  while (!condition()) {
    if (Date.now() >= timeoutAt) {
      throw new Error('Timed out waiting for condition');
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
