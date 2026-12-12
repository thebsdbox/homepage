import assert from 'node:assert/strict';
import test from 'node:test';
import { collect, parseBBC } from './feeds.js';

test('BBC preserves headline text and limits the feed to ten links', () => {
  const items = Array.from({ length: 12 }, (_, i) =>
    `<item><title><![CDATA[News & sport]]></title><link>https://www.bbc.com/${i}</link></item>`);
  const news = parseBBC(`<rss><channel>${items.join('')}</channel></rss>`);
  assert.equal(news.length, 10);
  assert.equal(news[9].title, 'News & sport');
  assert.equal(news[9].url, 'https://www.bbc.com/9');
});

test('independent refreshes preserve timestamps on failure and clear stale state on success', async () => {
  const previous = { items: [{ title: 'Previous' }], updated: '2026-01-01T00:00:00Z' };
  const feeds = await collect({ bbc: previous, github: { ...previous, stale: true } }, {
    bbc: () => parseBBC('<html>offline</html>'),
    hn: () => { throw new Error('offline'); },
    github: () => []
  });
  assert.deepEqual(feeds.bbc, { ...previous, stale: true });
  assert.deepEqual(feeds.hn, { stale: true });
  assert.deepEqual(feeds.github.items, []);
  assert.ok(!feeds.github.stale);
  assert.notEqual(feeds.github.updated, previous.updated);
});

test('Hacker News retains ranking and links text posts to their discussions', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('topstories.json')) return Response.json(Array.from({ length: 11 }, (_, i) => i + 1));
    if (url.includes('/item/')) return Response.json({ title: 'Ask HN', score: 10 });
    return Response.json([]);
  });
  const { hn } = await collect({});
  assert.equal(hn.items.length, 10);
  assert.equal(hn.items[0].url, 'https://news.ycombinator.com/item?id=1');
  assert.equal(hn.items[9].url, 'https://news.ycombinator.com/item?id=10');
});
