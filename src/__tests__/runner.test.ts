import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import { AskableMcpServer } from '../server.js';
import {
  createAskableMcpBridgeHttpHandler,
  createInMemoryAskableMcpCommandQueue,
  parseAskableMcpCliArgs,
} from '../runner.js';

const servers = new Set<http.Server>();

afterEach(async () => {
  await Promise.all(
    Array.from(servers).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        })
    )
  );
  servers.clear();
});

describe('askable-mcp runner helpers', () => {
  it('parses CLI args for the stdio runner bridge server', () => {
    expect(parseAskableMcpCliArgs(['--bridge-port', '4100', '--host', '0.0.0.0'])).toEqual({
      bridgePort: 4100,
      host: '0.0.0.0',
    });
  });

  it('queues and drains select_element commands by session', () => {
    const queue = createInMemoryAskableMcpCommandQueue();

    queue.enqueue({
      type: 'select_element',
      sessionId: 'session-a',
      elementId: 'card:revenue',
      requestedAt: 1,
    });
    queue.enqueue({
      type: 'select_element',
      sessionId: 'session-b',
      elementId: 'chart:users',
      requestedAt: 2,
    });

    expect(queue.drain('session-a')).toMatchObject([{ elementId: 'card:revenue' }]);
    expect(queue.drain('session-a')).toEqual([]);
    expect(queue.drain('session-b')).toMatchObject([{ elementId: 'chart:users' }]);
  });

  it('ingests bridge snapshots and exposes queued commands over HTTP', async () => {
    const queue = createInMemoryAskableMcpCommandQueue();
    const serverState = new AskableMcpServer({
      onCommand(command) {
        queue.enqueue(command);
      },
    });

    const server = http.createServer(
      createAskableMcpBridgeHttpHandler({
        serverState,
        commandQueue: queue,
      })
    );
    servers.add(server);

    await new Promise<void>((resolve, reject) => {
      server.listen(0, '127.0.0.1', () => resolve());
      server.once('error', reject);
    });

    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Expected TCP address from test server');
    }

    const baseUrl = `http://127.0.0.1:${address.port}`;

    const bridgeResponse = await fetch(`${baseUrl}/bridge`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'snapshot',
        snapshot: {
          sessionId: 'session-1',
          updatedAt: 1,
          pageTitle: 'Revenue dashboard',
          currentFocus: null,
          history: [],
          viewport: [],
        },
      }),
    });

    expect(bridgeResponse.status).toBe(202);

    const sessionsResponse = await fetch(`${baseUrl}/sessions`);
    expect(sessionsResponse.status).toBe(200);
    await expect(sessionsResponse.json()).resolves.toMatchObject({
      sessions: [{ sessionId: 'session-1', pageTitle: 'Revenue dashboard' }],
    });

    await serverState.callTool('select_element', {
      sessionId: 'session-1',
      elementId: 'card:revenue',
    });

    const commandsResponse = await fetch(`${baseUrl}/commands?sessionId=session-1`);
    expect(commandsResponse.status).toBe(200);
    await expect(commandsResponse.json()).resolves.toMatchObject({
      commands: [{ type: 'select_element', elementId: 'card:revenue' }],
    });

    const drainedResponse = await fetch(`${baseUrl}/commands?sessionId=session-1`);
    await expect(drainedResponse.json()).resolves.toMatchObject({ commands: [] });
  });
});
