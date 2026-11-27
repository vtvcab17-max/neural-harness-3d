// ==UserScript==
// @name         Neural Harness 3D — Zero-API Web AI Observer
// @namespace    http://127.0.0.1:8787/
// @version      1.0.0
// @description  Passively observes Claude.ai and ChatGPT.com DOM activity in your own browser tab and streams binary neural pulses to local Neural Harness 3D (no API keys).
// @match        https://claude.ai/*
// @match        https://chatgpt.com/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const WS_URL = 'ws://127.0.0.1:8787/ws?role=producer';
  const host = location.hostname;
  const source = host.includes('claude') ? 'claude' : 'chatgpt';

  let ws = null;
  let lastSentAt = 0;

  function connect() {
    try {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => {
        sendEvent('hook', `${source.toUpperCase()} tab đã kết nối tới Neural Harness 3D`);
      };
      ws.onclose = () => setTimeout(connect, 3000);
      ws.onerror = () => ws && ws.close();
    } catch {
      setTimeout(connect, 3000);
    }
  }

  function sendEvent(eventType, summary) {
    const now = Date.now();
    if (now - lastSentAt < 450) return; // throttle bursts
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    lastSentAt = now;

    ws.send(JSON.stringify({
      source,
      eventType,
      summary: String(summary || '').slice(0, 140),
      channel: 'browser-dom'
    }));
  }

  const observer = new MutationObserver(mutations => {
    for (const m of mutations) {
      const target = m.target;
      const el = target.nodeType === 1 ? target : target.parentElement;
      if (!el) continue;

      const text = (el.textContent || '').trim();
      if (!text || text.length < 4) continue;

      const lower = text.toLowerCase();
      if (lower.includes('thinking') || lower.includes('thought for') || lower.includes('reasoning') || lower.includes('đang suy nghĩ')) {
        sendEvent('think', `${source}: ${text.slice(0, 90)}`);
        return;
      }

      if (el.closest('pre, code')) {
        sendEvent('code', `${source} đang sinh khối mã`);
        return;
      }

      if (m.type === 'characterData' || m.addedNodes.length > 0) {
        if (el.closest('[data-message-author-role="assistant"], .font-claude-message, article')) {
          sendEvent('response', `${source}: ${text.slice(-90)}`);
          return;
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
  });

  connect();
})();
