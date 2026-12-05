import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

async function worker() {
  const handlers = {};
  const cache = { match: async path => path === '/index.html' ? 'cached shell' : 'cached asset' };
  const source = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8');
  runInNewContext(source, {
    self: { addEventListener: (type, handler) => { handlers[type] = handler; }, location: { origin: 'https://example.com' } },
    URL,
    CACHE_NAME: 'clearpath-static-test',
    PRECACHE_URLS: ['/index.html', '/assets/app.js'],
    caches: { open: async () => cache },
    fetch: async () => { throw new Error('offline'); },
  });
  return handlers;
}

test('serves the public shell and bundled assets when offline', async () => {
  const handlers = await worker();
  let response;
  handlers.fetch({ request: { url: 'https://example.com/', method: 'GET', mode: 'navigate' }, respondWith: promise => { response = promise; } });
  assert.equal(await response, 'cached shell');
  handlers.fetch({ request: { url: 'https://example.com/assets/app.js', method: 'GET', mode: 'cors' }, respondWith: promise => { response = promise; } });
  assert.equal(await response, 'cached asset');
});

test('never intercepts account data, mutations, or external requests', async () => {
  const handlers = await worker();
  for (const request of [
    { url: 'https://example.com/api/debts', method: 'GET', mode: 'navigate' },
    { url: 'https://example.com/api/debts', method: 'POST', mode: 'cors' },
    { url: 'https://other.example/assets/app.js', method: 'GET', mode: 'cors' },
    { url: 'https://example.com/assets/app.js?private=1', method: 'GET', mode: 'cors' },
  ]) {
    let intercepted = false;
    handlers.fetch({ request, respondWith: () => { intercepted = true; } });
    assert.equal(intercepted, false);
  }
});
