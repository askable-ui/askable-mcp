import type { AskableEventHandler } from '@askable-ui/core';
import { createAskableMcpSnapshot } from './snapshot.js';
import type { AskableMcpBridgeMessage, CreateAskableMcpBridgeOptions } from './types.js';

export function createAskableMcpBridge(options: CreateAskableMcpBridgeOptions) {
  const { ctx, transport } = options;

  const sendSnapshot = () => {
    const message: AskableMcpBridgeMessage = {
      type: 'snapshot',
      snapshot: createAskableMcpSnapshot(options),
    };
    transport.send(JSON.stringify(message));
  };

  const handleFocus: AskableEventHandler<'focus'> = () => sendSnapshot();
  const handleClear: AskableEventHandler<'clear'> = () => sendSnapshot();

  ctx.on('focus', handleFocus);
  ctx.on('clear', handleClear);
  sendSnapshot();

  return {
    sendSnapshot,
    destroy() {
      ctx.off('focus', handleFocus);
      ctx.off('clear', handleClear);
      transport.close?.();
    },
  };
}
