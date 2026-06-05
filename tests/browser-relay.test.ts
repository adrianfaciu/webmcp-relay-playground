import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { WebSocket, WebSocketServer } from 'ws';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

import { startBrowserRelay } from '../src/relay/browser-relay.ts';

describe('browser relay', () => {
  let server: WebSocketServer | undefined;

  afterEach(async () => {
    if (!server) {
      return;
    }

    server.clients.forEach((browser) => {
      browser.terminate();
    });
    await closeServer(server);
  });

  it('replaces tools and clears them when the browser disconnects', async () => {
    let browserTools: Tool[] = [];
    let changeCount = 0;
    server = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: (tools) => {
        browserTools = tools;
        changeCount += 1;
      },
    });
    await waitForServer(server);

    const browser = new WebSocket(`ws://127.0.0.1:${getServerPort(server)}`);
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

    await waitForCondition(() => browserTools.length === 1);
    assert.equal(browserTools[0]?.name, 'list_tasks');
    assert.equal(changeCount, 1);

    browser.close();
    await waitForEvent(browser, 'close');
    await waitForCondition(() => browserTools.length === 0);
    assert.equal(changeCount, 2);
  });

  it('rejects a second browser connection', async () => {
    server = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: () => {},
    });
    await waitForServer(server);

    const serverUrl = `ws://127.0.0.1:${getServerPort(server)}`;
    const firstBrowser = new WebSocket(serverUrl);
    await waitForEvent(firstBrowser, 'open');

    const secondBrowser = new WebSocket(serverUrl);
    const [code] = await waitForEvent(secondBrowser, 'close');

    assert.equal(code, 1013);
    firstBrowser.close();
    await waitForEvent(firstBrowser, 'close');
  });
});

function waitForServer(server: WebSocketServer): Promise<void> {
  const isAlreadyListening = server.address() !== null;

  if (isAlreadyListening) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
}

function getServerPort(server: WebSocketServer): number {
  const address = server.address();
  const isNetworkAddress = address !== null && typeof address !== 'string';

  if (!isNetworkAddress) {
    throw new Error('Test server is not listening');
  }

  return address.port;
}

function closeServer(server: WebSocketServer): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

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
