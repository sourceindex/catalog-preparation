import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { catalogs, feedName, rowName, rowSize } from './prepare.mjs';

const base = 'https://raw.githubusercontent.com/sourceindex/view-index/main';
const root = resolve(process.argv[2]);
let rows = 0;
const seen = new Set();
const seenRows = new Set();
for (const { rows: entries } of await catalogs(root)) {
  for (const row of entries) {
    if (!['traktMovie', 'traktTv', 'traktMixed'].includes(row.catalogType) || !row.url) continue;
    rows++;
    // A row file, when linked: one row's first titles for each day it covers.
    if (row.rowUrl) {
      const file = rowName(row);
      assert.equal(row.rowUrl, `${base}/prepared/rows/${file}`);
      if (!seenRows.has(file)) {
        seenRows.add(file);
        const path = join(root, 'prepared', 'rows', file);
        assert.ok((await stat(path)).size <= 1024 * 1024);
        const data = JSON.parse(await readFile(path, 'utf8'));
        assert.equal(data.version, 2);
        assert.equal(data.language, 'en');
        assert.equal(data.rowId, row.id);
        assert.equal(data.source, row.url);
        const days = Object.entries(data.days ?? {});
        assert.ok(days.length >= 1);
        for (const [day, items] of days) {
          assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
          assert.ok(Array.isArray(items) && items.length <= rowSize);
          for (const item of items) {
            assert.ok(Number.isInteger(item.tmdbId));
            assert.ok(item.type === 'movie' || item.type === 'show');
            assert.equal(typeof item.title, 'string');
            assert.ok(typeof item.posterUrl === 'string' && item.posterUrl.trim());
          }
        }
      }
    }
    const name = feedName(row);
    assert.equal(row.preparedUrl, `${base}/prepared/lists/${name}`);
    if (seen.has(name)) continue;
    seen.add(name);
    const path = join(root, 'prepared', 'lists', name);
    assert.ok((await stat(path)).size <= 8 * 1024 * 1024);
    const feed = JSON.parse(await readFile(path, 'utf8'));
    assert.equal(feed.source, row.url);
    assert.equal(feed.version, 1);
    assert.equal(feed.language, 'en');
    assert.ok(Array.isArray(feed.items) && feed.items.length <= 20000);
    for (const item of feed.items) {
      assert.equal(typeof item.title, 'string');
      if (!item.unavailable) assert.equal(typeof item.adult, 'boolean');
    }
  }
}
console.log(JSON.stringify({ validatedRows: rows, validatedFeeds: seen.size, validatedRowFiles: seenRows.size }));
