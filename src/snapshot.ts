import type { AskableFocus } from '@askable-ui/core';
import type { AskableMcpFocus, AskableMcpSessionSnapshot, CreateAskableMcpSnapshotOptions } from './types.js';

function toMcpFocus(
  focus: AskableFocus | null,
  resolveElementId?: (focus: AskableFocus) => string | undefined
): AskableMcpFocus | null {
  if (!focus) return null;

  return {
    source: focus.source,
    meta: focus.meta,
    text: focus.text,
    timestamp: focus.timestamp,
    elementId: resolveElementId?.(focus),
  };
}

export function createAskableMcpSnapshot(
  options: CreateAskableMcpSnapshotOptions
): AskableMcpSessionSnapshot {
  const {
    ctx,
    sessionId,
    appName,
    pageUrl,
    pageTitle,
    historyLimit = 10,
    includeViewport = false,
    resolveElementId,
  } = options;

  return {
    sessionId,
    updatedAt: Date.now(),
    appName,
    pageUrl,
    pageTitle,
    currentFocus: toMcpFocus(ctx.getFocus(), resolveElementId),
    history: ctx.getHistory(historyLimit).map((focus) => toMcpFocus(focus, resolveElementId)!).filter(Boolean),
    viewport: includeViewport
      ? ctx.getVisibleElements().map((focus) => toMcpFocus(focus, resolveElementId)!).filter(Boolean)
      : [],
  };
}
