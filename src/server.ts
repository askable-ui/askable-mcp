import type {
  AskableMcpBridgeMessage,
  AskableMcpCommand,
  AskableMcpResourceContent,
  AskableMcpResourceDescriptor,
  AskableMcpServerOptions,
  AskableMcpSessionSnapshot,
  AskableMcpToolResult,
} from './types.js';

const RESOURCE_META: Record<AskableMcpResourceDescriptor['name'], Omit<AskableMcpResourceDescriptor, 'uri' | 'mimeType'>> = {
  ui_context: {
    name: 'ui_context',
    title: 'Current UI context',
    description: 'Current focus and page metadata for an askable session.',
  },
  ui_history: {
    name: 'ui_history',
    title: 'Recent UI history',
    description: 'Recent focus history for an askable session.',
  },
  ui_viewport: {
    name: 'ui_viewport',
    title: 'Visible viewport context',
    description: 'Currently visible annotated UI elements for an askable session.',
  },
};

function buildResourceUri(sessionId: string, resourceName: AskableMcpResourceDescriptor['name']): string {
  return `askable://session/${sessionId}/${resourceName}`;
}

function parseResourceUri(uri: string): { sessionId: string; resourceName: AskableMcpResourceDescriptor['name'] } {
  const match = /^askable:\/\/session\/([^/]+)\/(ui_context|ui_history|ui_viewport)$/.exec(uri);
  if (!match) {
    throw new Error(`Unsupported askable MCP resource URI: ${uri}`);
  }

  return {
    sessionId: match[1],
    resourceName: match[2] as AskableMcpResourceDescriptor['name'],
  };
}

export class AskableMcpServer {
  private sessions = new Map<string, AskableMcpSessionSnapshot>();
  private onCommand?: AskableMcpServerOptions['onCommand'];

  constructor(options: AskableMcpServerOptions = {}) {
    this.onCommand = options.onCommand;
  }

  upsertSnapshot(snapshot: AskableMcpSessionSnapshot): void {
    this.sessions.set(snapshot.sessionId, snapshot);
  }

  ingestBridgeMessage(rawMessage: string): void {
    const message = JSON.parse(rawMessage) as AskableMcpBridgeMessage;
    if (message.type !== 'snapshot') {
      throw new Error(`Unsupported askable MCP bridge message: ${rawMessage}`);
    }
    this.upsertSnapshot(message.snapshot);
  }

  listSessions(): AskableMcpSessionSnapshot[] {
    return Array.from(this.sessions.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getSnapshot(sessionId: string): AskableMcpSessionSnapshot | undefined {
    return this.sessions.get(sessionId);
  }

  listResources(sessionId: string): AskableMcpResourceDescriptor[] {
    if (!this.sessions.has(sessionId)) return [];

    return (Object.keys(RESOURCE_META) as AskableMcpResourceDescriptor['name'][]).map((name) => ({
      ...RESOURCE_META[name],
      uri: buildResourceUri(sessionId, name),
      mimeType: 'application/json',
    }));
  }

  readResource(uri: string): AskableMcpResourceContent {
    const { sessionId, resourceName } = parseResourceUri(uri);
    const snapshot = this.sessions.get(sessionId);

    if (!snapshot) {
      throw new Error(`Unknown askable MCP session: ${sessionId}`);
    }

    let payload: unknown;
    if (resourceName === 'ui_context') {
      payload = {
        sessionId: snapshot.sessionId,
        updatedAt: snapshot.updatedAt,
        appName: snapshot.appName,
        pageUrl: snapshot.pageUrl,
        pageTitle: snapshot.pageTitle,
        currentFocus: snapshot.currentFocus,
      };
    } else if (resourceName === 'ui_history') {
      payload = {
        sessionId: snapshot.sessionId,
        updatedAt: snapshot.updatedAt,
        history: snapshot.history,
      };
    } else {
      payload = {
        sessionId: snapshot.sessionId,
        updatedAt: snapshot.updatedAt,
        viewport: snapshot.viewport,
      };
    }

    return {
      uri,
      mimeType: 'application/json',
      text: JSON.stringify(payload, null, 2),
    };
  }

  async callTool(
    name: 'select_element',
    args: { sessionId: string; elementId: string }
  ): Promise<AskableMcpToolResult> {
    if (name !== 'select_element') {
      throw new Error(`Unsupported askable MCP tool: ${name}`);
    }

    const command: AskableMcpCommand = {
      type: 'select_element',
      sessionId: args.sessionId,
      elementId: args.elementId,
      requestedAt: Date.now(),
    };

    await this.onCommand?.(command);

    return {
      ok: true,
      command,
    };
  }
}

export { buildResourceUri };
