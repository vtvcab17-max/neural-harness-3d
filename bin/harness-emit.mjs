#!/usr/bin/env node
/**
 * CLI emitter to push live events into Neural Harness 3D without API keys.
 * Usage:
 *   node bin/harness-emit.mjs --source claude --type think "Phân tích kiến trúc"
 *   node bin/harness-emit.mjs --source chatgpt --type tool "Chạy kiểm thử unit"
 */

const HARNESS_URL = process.env.HARNESS_URL || 'http://127.0.0.1:8787/ingest';

const args = process.argv.slice(2);
let source = 'harness';
let eventType = 'think';
const msgParts = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--source' && args[i + 1]) {
    source = args[++i];
  } else if ((args[i] === '--type' || args[i] === '-t') && args[i + 1]) {
    eventType = args[++i];
  } else {
    msgParts.push(args[i]);
  }
}

const summary = msgParts.join(' ').trim() || `${source} ${eventType} signal`;

const res = await fetch(HARNESS_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    source,
    eventType,
    summary,
    channel: 'cli'
  })
});

const data = await res.json();
console.log(JSON.stringify(data, null, 2));
