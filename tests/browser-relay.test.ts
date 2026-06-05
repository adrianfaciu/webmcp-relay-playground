import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { WebSocket, WebSocketServer } from 'ws';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

import {
  startBrowserRelay,
  type BrowserRelay,
} from '../src/relay/browser-relay.ts';

describe('browser relay', () => {
  let relay: BrowserRelay | undefined;

  afterEach(async () => {
    if (!relay) {
      return;
    }

    relay.server.clients.forEach((browser) => {
      browser.terminate();
    });
    await closeServer(relay.server);
  });

  it('replaces tools and clears them when the browser disconnects', async () => {
    let browserTools: Tool[] = [];
    let changeCount = 0;
    relay = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: (tools) => {
        browserTools = tools;
        changeCount += 1;
      },
    });
    await waitForServer(relay.server);

    const browser = await connectBrowser(relay.server);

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
    relay = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: () => {},
    });
    await waitForServer(relay.server);

    const serverUrl = `ws://127.0.0.1:${getServerPort(relay.server)}`;
    const firstBrowser = await connectBrowser(relay.server);

    const secondBrowser = new WebSocket(serverUrl);
    const [code] = await waitForEvent(secondBrowser, 'close');

    assert.equal(code, 1013);
    firstBrowser.close();
    await waitForEvent(firstBrowser, 'close');
  });

  it('forwards a successful tool call to the browser', async () => {
    relay = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: () => {},
    });
    await waitForServer(relay.server);

    const browser = await connectBrowser(relay.server);
    browser.once('message', (data) => {
      const call = JSON.parse(data.toString()) as {
        id: string;
        name: string;
        arguments: Record<string, unknown>;
      };

      assert.equal(call.name, 'add_task');
      assert.deepEqual(call.arguments, { title: 'Write article' });

      browser.send(
        JSON.stringify({
          type: 'tool.result',
          id: call.id,
          result: {
            content: [{ type: 'text', text: 'Task added' }],
          },
        }),
      );
    });

    const result = await relay.callTool('add_task', {
      title: 'Write article',
    });

    assert.deepEqual(result, {
      content: [{ type: 'text', text: 'Task added' }],
    });
  });

  it('rejects a tool call when the browser reports an error', async () => {
    relay = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: () => {},
    });
    await waitForServer(relay.server);

    const browser = await connectBrowser(relay.server);
    browser.once('message', (data) => {
      const call = JSON.parse(data.toString()) as { id: string };

      browser.send(
        JSON.stringify({
          type: 'tool.error',
          id: call.id,
          error: {
            message: 'Task title is required',
          },
        }),
      );
    });

    await assert.rejects(
      relay.callTool('add_task', {}),
      /Task title is required/,
    );
  });

  it('rejects pending calls when the browser disconnects', async () => {
    relay = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: () => {},
    });
    await waitForServer(relay.server);

    const browser = await connectBrowser(relay.server);
    browser.once('message', () => {
      browser.close();
    });

    await assert.rejects(
      relay.callTool('add_task', {}),
      /Browser disconnected during tool call/,
    );
  });

  it('times out when the browser does not respond', async () => {
    relay = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      callTimeoutMs: 10,
      onToolsChanged: () => {},
    });
    await waitForServer(relay.server);
    await connectBrowser(relay.server);

    await assert.rejects(relay.callTool('add_task', {}), /Tool call timed out/);
  });

  it('rejects a tool call when no browser is connected', async () => {
    relay = startBrowserRelay({
      host: '127.0.0.1',
      port: 0,
      onToolsChanged: () => {},
    });
    await waitForServer(relay.server);

    await assert.rejects(
      relay.callTool('add_task', {}),
      /Browser is not connected/,
    );
  });
});

async function connectBrowser(server: WebSocketServer): Promise<WebSocket> {
  const browser = new WebSocket(`ws://127.0.0.1:${getServerPort(server)}`);
  await waitForEvent(browser, 'open');
  return browser;
}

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
