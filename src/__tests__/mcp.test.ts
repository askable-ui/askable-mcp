import { describe, expect, it, vi } from 'vitest';
import { createAskableContext } from '@askable-ui/core';
import {
  AskableMcpServer,
  createAskableMcpBridge,
  createAskableMcpSdkServer,
  createAskableMcpSnapshot,
} from '../index.js';

describe('@askable-ui/mcp', () => {
  it('creates serializable snapshots from an AskableContext', () => {
    const ctx = createAskableContext({ viewport: true });
    ctx.push({ widget: 'revenue' }, 'Revenue card');

    const snapshot = createAskableMcpSnapshot({
      ctx,
      sessionId: 'session-1',
      pageUrl: 'https://app.askable.dev/revenue',
      pageTitle: 'Revenue dashboard',
      historyLimit: 5,
    });

    expect(snapshot).toMatchObject({
      sessionId: 'session-1',
      pageUrl: 'https://app.askable.dev/revenue',
      pageTitle: 'Revenue dashboard',
      currentFocus: {
        meta: { widget: 'revenue' },
        text: 'Revenue card',
        source: 'push',
      },
      history: [
        {
          meta: { widget: 'revenue' },
          text: 'Revenue card',
          source: 'push',
        },
      ],
      viewport: [],
    });

    ctx.destroy();
  });

  it('lists and reads MCP resources from stored session snapshots', async () => {
    const server = new AskableMcpServer();
    server.upsertSnapshot({
      sessionId: 'session-1',
      updatedAt: 1,
      pageUrl: 'https://app.askable.dev/revenue',
      pageTitle: 'Revenue dashboard',
      currentFocus: {
        meta: { widget: 'revenue' },
        text: 'Revenue card',
        source: 'push',
        timestamp: 1,
      },
      history: [
        {
          meta: { widget: 'revenue' },
          text: 'Revenue card',
          source: 'push',
          timestamp: 1,
        },
      ],
      viewport: [
        {
          meta: { widget: 'revenue' },
          text: 'Revenue card',
          source: 'push',
          timestamp: 1,
        },
      ],
    });

    expect(server.listSessions()).toHaveLength(1);
    expect(server.listResources('session-1').map((resource) => resource.name)).toEqual([
      'ui_context',
      'ui_history',
      'ui_viewport',
    ]);

    const resource = server.readResource('askable://session/session-1/ui_context');
    expect(resource.mimeType).toBe('application/json');
    expect(JSON.parse(resource.text)).toMatchObject({
      sessionId: 'session-1',
      pageTitle: 'Revenue dashboard',
      currentFocus: {
        meta: { widget: 'revenue' },
      },
    });
  });

  it('emits select_element commands through the command sink', async () => {
    const onCommand = vi.fn();
    const server = new AskableMcpServer({ onCommand });

    const result = await server.callTool('select_element', {
      sessionId: 'session-1',
      elementId: 'chart:revenue',
    });

    expect(result).toMatchObject({
      ok: true,
      command: {
        type: 'select_element',
        sessionId: 'session-1',
        elementId: 'chart:revenue',
      },
    });
    expect(onCommand).toHaveBeenCalledOnce();
  });

  it('sends snapshot messages through the bridge transport on focus changes', () => {
    const ctx = createAskableContext();
    const send = vi.fn();

    const bridge = createAskableMcpBridge({
      ctx,
      sessionId: 'session-1',
      transport: { send },
      pageUrl: 'https://app.askable.dev/revenue',
      pageTitle: 'Revenue dashboard',
    });

    expect(send).toHaveBeenCalledTimes(1);

    ctx.push({ widget: 'revenue' }, 'Revenue card');

    expect(send).toHaveBeenCalledTimes(2);
    expect(JSON.parse(send.mock.calls.at(-1)![0])).toMatchObject({
      type: 'snapshot',
      snapshot: {
        sessionId: 'session-1',
        currentFocus: {
          meta: { widget: 'revenue' },
        },
      },
    });

    bridge.destroy();
    ctx.destroy();
  });

  it('can ingest serialized bridge messages into the MCP session store', () => {
    const server = new AskableMcpServer();

    server.ingestBridgeMessage(
      JSON.stringify({
        type: 'snapshot',
        snapshot: {
          sessionId: 'session-1',
          updatedAt: 1,
          currentFocus: null,
          history: [],
          viewport: [],
        },
      })
    );

    expect(server.getSnapshot('session-1')).toMatchObject({
      sessionId: 'session-1',
      currentFocus: null,
    });
  });

  it('creates an MCP SDK server that exposes askable resources and tools', async () => {
    const server = new AskableMcpServer();
    server.upsertSnapshot({
      sessionId: 'session-1',
      updatedAt: 1,
      currentFocus: null,
      history: [],
      viewport: [],
    });

    const sdkServer = createAskableMcpSdkServer(server, {
      name: 'askable-mcp',
      version: '0.1.0',
    });

    expect(sdkServer).toBeTruthy();
  });
});
