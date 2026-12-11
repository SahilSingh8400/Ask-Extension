import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AI_PROVIDERS,
  getAllAllowedOrigins,
  getProvider,
  getProviderByUrl,
  getProviderIconPaths,
  normalizeProviderSessionUrl,
  PROVIDER_LIST,
  serializeProviderForInjector,
} from '../shared/providers.js';

test('PROVIDER_LIST includes requested agents with valid configs and vector icons', () => {
  const ids = PROVIDER_LIST.map((p) => p.id);
  for (const expected of ['chatgpt', 'gemini', 'claude', 'kimi', 'perplexity', 'grok']) {
    assert.ok(ids.includes(expected), `Missing provider: ${expected}`);
    const p = AI_PROVIDERS[expected];
    assert.ok(p.homeUrl.startsWith('https://'));
    assert.ok(p.composers.length > 0);
    assert.ok(p.sendButtons.length > 0);
    assert.ok(p.iconSvg && Array.isArray(p.iconSvg.paths) && p.iconSvg.paths.length > 0);
    const paths = getProviderIconPaths(expected);
    assert.equal(paths[32], `icons/${expected}/icon32.png`);
  }
  assert.equal(AI_PROVIDERS.kimi.homeUrl, 'https://www.kimi.ai/');
});

test('getProvider falls back to chatgpt for unknown ids', () => {
  assert.equal(getProvider('gemini').id, 'gemini');
  assert.equal(getProvider('kimi').id, 'kimi');
  assert.equal(getProvider('unknown-id').id, 'chatgpt');
  assert.equal(getProvider(null).id, 'chatgpt');
});

test('getProviderByUrl resolves provider from URL origin including kimi.ai', () => {
  assert.equal(getProviderByUrl('https://gemini.google.com/app/abc').id, 'gemini');
  assert.equal(getProviderByUrl('https://claude.ai/chat/123').id, 'claude');
  assert.equal(getProviderByUrl('https://www.kimi.ai/chat/xyz').id, 'kimi');
  assert.equal(getProviderByUrl('https://kimi.ai/chat/xyz').id, 'kimi');
  assert.equal(getProviderByUrl('https://example.com'), null);
});

test('normalizeProviderSessionUrl preserves active chats per provider', () => {
  assert.equal(
    normalizeProviderSessionUrl('chatgpt', 'https://chatgpt.com/c/674f-abc?m=1'),
    'https://chatgpt.com/c/674f-abc?m=1'
  );
  assert.equal(
    normalizeProviderSessionUrl('gemini', 'https://gemini.google.com/app/conv999'),
    'https://gemini.google.com/app/conv999'
  );
  assert.equal(
    normalizeProviderSessionUrl('claude', 'https://claude.ai/chat/uuid-1234'),
    'https://claude.ai/chat/uuid-1234'
  );
  assert.equal(
    normalizeProviderSessionUrl('claude', 'https://claude.ai/login'),
    'https://claude.ai/new'
  );
  assert.equal(
    normalizeProviderSessionUrl('kimi', 'https://www.kimi.ai/chat/abc123'),
    'https://www.kimi.ai/chat/abc123'
  );
});

test('getAllAllowedOrigins and serializeProviderForInjector return clean structures', () => {
  const origins = getAllAllowedOrigins();
  assert.ok(origins.has('https://chatgpt.com'));
  assert.ok(origins.has('https://gemini.google.com'));
  assert.ok(origins.has('https://claude.ai'));
  assert.ok(origins.has('https://www.kimi.ai'));
  assert.ok(origins.has('https://kimi.ai'));

  const serialized = serializeProviderForInjector('claude');
  assert.equal(serialized.id, 'claude');
  assert.equal(typeof serialized.authPathPatternSource, 'string');
  assert.ok(Array.isArray(serialized.composers));
});
