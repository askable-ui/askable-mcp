import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';
import { AskableMcpServer, buildResourceUri } from './server.js';

export function createAskableMcpSdkServer(
  serverState: AskableMcpServer,
  info: { name: string; version: string }
): McpServer {
  const server = new McpServer(info);

  const registerJsonResource = (
    name: 'ui_context' | 'ui_history' | 'ui_viewport',
    title: string,
    description: string
  ) => {
    server.registerResource(
      name,
      new ResourceTemplate(`askable://session/{sessionId}/${name}`, {
        list: async () => ({
          resources: serverState.listSessions().map((session) => ({
            uri: buildResourceUri(session.sessionId, name),
            name: `${session.sessionId}/${name}`,
          })),
        }),
      }),
      {
        title,
        description,
        mimeType: 'application/json',
      },
      async (uri) => {
        const resource = serverState.readResource(uri.href);
        return {
          contents: [resource],
        };
      }
    );
  };

  registerJsonResource('ui_context', 'Current UI context', 'Current focus and page metadata for askable sessions.');
  registerJsonResource('ui_history', 'Recent UI history', 'Recent focus history for askable sessions.');
  registerJsonResource('ui_viewport', 'Visible viewport context', 'Currently visible annotated UI elements for askable sessions.');

  server.registerTool(
    'select_element',
    {
      title: 'Select element',
      description: 'Request that the askable browser bridge focuses a known element in the active UI session.',
      inputSchema: {
        sessionId: z.string().describe('Askable session identifier'),
        elementId: z.string().describe('Stable askable element identifier to focus'),
      },
    },
    async ({ sessionId, elementId }) => {
      const result = await serverState.callTool('select_element', { sessionId, elementId });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result),
          },
        ],
        structuredContent: { ...result },
      };
    }
  );

  return server;
}
