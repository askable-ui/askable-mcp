import http from 'node:http';
import { URL } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { AskableMcpServer } from './server.js';
import { createAskableMcpSdkServer } from './sdk.js';
import type { AskableMcpCommand } from './types.js';

export interface AskableMcpCliOptions {
  bridgePort: number;
  host: string;
}

export interface AskableMcpCommandQueue {
  enqueue(command: AskableMcpCommand): void;
  drain(sessionId: string): AskableMcpCommand[];
}

export function parseAskableMcpCliArgs(argv: string[]): AskableMcpCliOptions {
  const options: AskableMcpCliOptions = {
    bridgePort: 4318,
    host: '127.0.0.1',
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    const next = argv[index + 1];

    if (token === '--bridge-port' && next) {
      options.bridgePort = Number.parseInt(next, 10);
      index += 1;
      continue;
    }

    if (token === '--host' && next) {
      options.host = next;
      index += 1;
    }
  }

  if (!Number.isInteger(options.bridgePort) || options.bridgePort <= 0) {
    throw new Error(`Invalid --bridge-port value: ${options.bridgePort}`);
  }

  return options;
}

export function createInMemoryAskableMcpCommandQueue(): AskableMcpCommandQueue {
  const commandsBySession = new Map<string, AskableMcpCommand[]>();

  return {
    enqueue(command) {
      const queue = commandsBySession.get(command.sessionId) ?? [];
      queue.push(command);
      commandsBySession.set(command.sessionId, queue);
    },
    drain(sessionId) {
      const queue = commandsBySession.get(sessionId) ?? [];
      commandsBySession.delete(sessionId);
      return queue;
    },
  };
}

export function createAskableMcpBridgeHttpHandler(options: {
  serverState: AskableMcpServer;
  commandQueue: AskableMcpCommandQueue;
  logger?: Pick<Console, 'error' | 'info'>;
}): http.RequestListener {
  const { commandQueue, logger = console, serverState } = options;

  return async (request, response) => {
    const requestUrl = new URL(request.url ?? '/', 'http://127.0.0.1');

    const sendJson = (statusCode: number, payload: unknown) => {
      response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(payload));
    };

    const readBody = async (): Promise<string> => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(chunks).toString('utf8');
    };

    try {
      if (request.method === 'GET' && requestUrl.pathname === '/health') {
        sendJson(200, { ok: true });
        return;
      }

      if (request.method === 'GET' && requestUrl.pathname === '/sessions') {
        sendJson(200, { sessions: serverState.listSessions() });
        return;
      }

      if (request.method === 'GET' && requestUrl.pathname === '/commands') {
        const sessionId = requestUrl.searchParams.get('sessionId');
        if (!sessionId) {
          sendJson(400, { error: 'Missing required query parameter: sessionId' });
          return;
        }

        sendJson(200, { commands: commandQueue.drain(sessionId) });
        return;
      }

      if (request.method === 'POST' && requestUrl.pathname === '/bridge') {
        const body = await readBody();
        serverState.ingestBridgeMessage(body);
        sendJson(202, { ok: true });
        return;
      }

      sendJson(404, { error: `Unknown route: ${request.method} ${requestUrl.pathname}` });
    } catch (error) {
      logger.error('askable-mcp bridge error', error);
      const message = error instanceof Error ? error.message : 'Unknown bridge error';
      sendJson(500, { error: message });
    }
  };
}

export async function startAskableMcpStdioServer(options: AskableMcpCliOptions): Promise<{
  close(): Promise<void>;
  commandQueue: AskableMcpCommandQueue;
  serverState: AskableMcpServer;
}> {
  const commandQueue = createInMemoryAskableMcpCommandQueue();
  const serverState = new AskableMcpServer({
    onCommand(command) {
      commandQueue.enqueue(command);
    },
  });

  const httpServer = http.createServer(
    createAskableMcpBridgeHttpHandler({
      serverState,
      commandQueue,
      logger: console,
    })
  );

  await new Promise<void>((resolve, reject) => {
    httpServer.listen(options.bridgePort, options.host, () => resolve());
    httpServer.once('error', reject);
  });

  console.error(
    `[askable-mcp] bridge listening on http://${options.host}:${options.bridgePort} ` +
      '(POST /bridge, GET /sessions, GET /commands?sessionId=...)'
  );

  const mcpServer = createAskableMcpSdkServer(serverState, {
    name: '@askable-ui/mcp',
    version: '0.1.0',
  });

  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);

  return {
    commandQueue,
    serverState,
    async close() {
      await Promise.all([
        mcpServer.close(),
        new Promise<void>((resolve, reject) => {
          httpServer.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        }),
      ]);
    },
  };
}
