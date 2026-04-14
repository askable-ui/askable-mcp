#!/usr/bin/env node
import { parseAskableMcpCliArgs, startAskableMcpStdioServer } from './runner.js';

try {
  await startAskableMcpStdioServer(parseAskableMcpCliArgs(process.argv.slice(2)));
} catch (error) {
  console.error('[askable-mcp] failed to start', error);
  process.exitCode = 1;
}
