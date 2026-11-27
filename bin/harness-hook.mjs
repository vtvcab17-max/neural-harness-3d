#!/usr/bin/env node
/**
 * Claude Code Local Hook Consumer (Zero-API).
 * Reads hook JSON from stdin and forwards a sanitized NeuralEvent to the local Agent Harness.
 */

const HARNESS_URL = process.env.HARNESS_URL || 'http://127.0.0.1:8787/ingest';

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) {
    raw += chunk;
  }

  let payload = {};
  try {
    payload = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    payload = { message: raw.trim() };
  }

  const hookName = String(payload.hook_event_name || process.argv[2] || 'Hook');
  const toolName = payload.tool_name || payload.tool || '';

  let eventType = 'hook';
  let source = 'claude';
  let summary = `${hookName}`;

  if (hookName === 'PreToolUse') {
    eventType = 'tool';
    summary = `Chuẩn bị gọi công cụ: ${toolName || 'unknown'}`;
  } else if (hookName === 'PostToolUse') {
    source = 'harness';
    eventType = 'verify';
    summary = `Hoàn tất công cụ: ${toolName || 'unknown'}`;
  } else if (hookName === 'Stop') {
    eventType = 'stop';
    summary = 'Claude hoàn tất chu kỳ suy luận';
  } else if (hookName === 'Notification') {
    eventType = 'think';
    summary = payload.message || 'Thông báo từ Claude Code';
  }

  try {
    await fetch(HARNESS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source,
        eventType,
        tag: `${source.toUpperCase()}:${hookName.toUpperCase()}`,
        summary,
        channel: 'claude-hook'
      }),
      signal: AbortSignal.timeout(1500)
    });
  } catch {
    // Fail-open: never block Claude Code if the Harness server is not running
  }
}

main();
