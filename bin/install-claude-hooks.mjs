#!/usr/bin/env node
/**
 * Safely installs global Claude Code hooks into ~/.claude/settings.json
 * so ANY Claude Code session on your computer streams live events to Neural Harness 3D.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const hookScript = path.resolve(__dirname, 'harness-hook.mjs').replace(/\\/g, '/');

const claudeDir = path.join(os.homedir(), '.claude');
const settingsPath = path.join(claudeDir, 'settings.json');

fs.mkdirSync(claudeDir, { recursive: true });

let settings = {};
if (fs.existsSync(settingsPath)) {
  try {
    settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  } catch {
    console.error(`[Error] Không đọc được ${settingsPath}. Hãy kiểm tra định dạng JSON.`);
    process.exit(1);
  }
}

settings.hooks = settings.hooks || {};

const events = [
  { name: 'PreToolUse', hasMatcher: true },
  { name: 'PostToolUse', hasMatcher: true },
  { name: 'Notification', hasMatcher: false },
  { name: 'Stop', hasMatcher: false }
];

for (const ev of events) {
  const cmd = `node "${hookScript}" ${ev.name}`;
  const list = Array.isArray(settings.hooks[ev.name]) ? settings.hooks[ev.name] : [];

  const alreadyInstalled = list.some(entry =>
    Array.isArray(entry.hooks) && entry.hooks.some(h => String(h.command || '').includes('harness-hook.mjs'))
  );

  if (!alreadyInstalled) {
    const rule = ev.hasMatcher
      ? { matcher: '*', hooks: [{ type: 'command', command: cmd }] }
      : { hooks: [{ type: 'command', command: cmd }] };
    list.push(rule);
  }

  settings.hooks[ev.name] = list;
}

fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
console.log(`[OK] Đã cài đặt Claude Code hooks vào: ${settingsPath}`);
console.log(`[OK] Hook script: ${hookScript}`);
console.log(`[NEXT] Chạy "npm start" rồi mở http://127.0.0.1:8787 trên trình duyệt của bạn!`);
