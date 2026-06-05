import { WebSocket, WebSocketServer } from 'ws';

import { parseRelayMessage, RelayProtocolError } from './protocol.ts';
import type { ToolRegistry } from './tool-registry.ts';

const INVALID_MESSAGE_CLOSE_CODE = 1008;
const CONNECTION_REJECTED_CLOSE_CODE = 1013;
const DEFAULT_MAX_PAYLOAD_BYTES = 1024 * 1024;

type BrowserRelayServerOptions = {
  host: string;
  port: number;
  registry: ToolRegistry;
  onToolsChanged: () => void;
};

export class BrowserRelayServer {
  readonly #server: WebSocketServer;
  readonly #registry: ToolRegistry;
  readonly #onToolsChanged: () => void;
  #activeSocket: WebSocket | undefined;

  constructor({
    host,
    port,
    registry,
    onToolsChanged,
  }: BrowserRelayServerOptions) {
    this.#registry = registry;
    this.#onToolsChanged = onToolsChanged;
    this.#server = new WebSocketServer({
      host,
      port,
      maxPayload: DEFAULT_MAX_PAYLOAD_BYTES,
      perMessageDeflate: false,
    });

    this.#server.on('connection', (socket) => {
      this.#handleConnection(socket);
    });
  }

  start(): Promise<void> {
    if (this.#server.address() !== null) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const handleListening = () => {
        this.#server.off('error', handleError);
        resolve();
      };
      const handleError = (error: Error) => {
        this.#server.off('listening', handleListening);
        reject(error);
      };

      this.#server.once('listening', handleListening);
      this.#server.once('error', handleError);
    });
  }

  close(): Promise<void> {
    this.#activeSocket?.close();

    return new Promise((resolve, reject) => {
      this.#server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });
  }

  get port(): number {
    const address = this.#server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Browser relay server is not listening');
    }

    return address.port;
  }

  #handleConnection(socket: WebSocket): void {
    if (this.#activeSocket) {
      socket.close(
        CONNECTION_REJECTED_CLOSE_CODE,
        'Only one browser connection is supported',
      );
      return;
    }

    this.#activeSocket = socket;

    socket.on('message', (data, isBinary) => {
      if (isBinary) {
        socket.close(
          INVALID_MESSAGE_CLOSE_CODE,
          'Binary messages are not supported',
        );
        return;
      }

      try {
        const message = parseRelayMessage(data.toString());
        this.#registry.replace(message.tools);
        this.#onToolsChanged();
      } catch (error) {
        const reason =
          error instanceof RelayProtocolError
            ? error.message
            : 'Invalid relay message';
        socket.close(INVALID_MESSAGE_CLOSE_CODE, reason);
      }
    });

    socket.once('close', () => {
      if (this.#activeSocket !== socket) {
        return;
      }

      this.#activeSocket = undefined;

      if (this.#registry.clear()) {
        this.#onToolsChanged();
      }
    });
  }
}
