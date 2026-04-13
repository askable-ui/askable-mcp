import type { AskableContext, AskableFocus } from '@askable-ui/core';

export interface AskableMcpFocus {
  source: AskableFocus['source'];
  meta: AskableFocus['meta'];
  text: string;
  timestamp: number;
  elementId?: string;
}

export interface AskableMcpSessionSnapshot {
  sessionId: string;
  updatedAt: number;
  appName?: string;
  pageUrl?: string;
  pageTitle?: string;
  currentFocus: AskableMcpFocus | null;
  history: AskableMcpFocus[];
  viewport: AskableMcpFocus[];
}

export interface CreateAskableMcpSnapshotOptions {
  ctx: AskableContext;
  sessionId: string;
  appName?: string;
  pageUrl?: string;
  pageTitle?: string;
  historyLimit?: number;
  includeViewport?: boolean;
  resolveElementId?: (focus: AskableFocus) => string | undefined;
}

export interface AskableMcpResourceDescriptor {
  name: 'ui_context' | 'ui_history' | 'ui_viewport';
  uri: string;
  title: string;
  description: string;
  mimeType: 'application/json';
}

export interface AskableMcpResourceContent {
  uri: string;
  mimeType: 'application/json';
  text: string;
}

export interface AskableMcpCommand {
  type: 'select_element';
  sessionId: string;
  elementId: string;
  requestedAt: number;
}

export interface AskableMcpToolResult {
  ok: boolean;
  command: AskableMcpCommand;
}

export interface AskableMcpServerOptions {
  onCommand?: (command: AskableMcpCommand) => void | Promise<void>;
}

export interface AskableMcpBridgeTransport {
  send(message: string): void;
  close?(): void;
}

export interface CreateAskableMcpBridgeOptions extends CreateAskableMcpSnapshotOptions {
  transport: AskableMcpBridgeTransport;
}

export interface AskableMcpBridgeMessage {
  type: 'snapshot';
  snapshot: AskableMcpSessionSnapshot;
}
