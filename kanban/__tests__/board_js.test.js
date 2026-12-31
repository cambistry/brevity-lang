/* global document, location */
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// The JS board (site/board-js/) on a reload: the column it showed, scrolled where it was, and a
// ticket open at the reload open again. The page is served from a stub origin, GitHub's API and
// raw files stubbed with a board of three columns, the second long enough to scroll.
const site = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site', 'board-js');
const ORIGIN = 'https://board.test';
const slugs = Array.from({ length: 40 }, (_, i) => `t${i}`);
const files = {
  columns: 'inbox   Inbox\nqueued  Queued\nactive  WIP\n',
  'lists/queued': `${slugs.join('\n')}\n`,
  'lists/active': 'w\n',
  ...Object.fromEntries([...slugs, 'w'].map(s => [`tickets/${s}.md`, `---\ncreated: 2026-12-01\n---\n# Ticket ${s}\n\nBody of ${s}.\n`])),
};

let browser;
beforeAll(async () => {
  const { chromium } = await import('playwright');
  browser = await chromium.launch({ headless: true });
});
afterAll(async () => { await browser?.close(); });

const open = async (hash) => {
  const page = await browser.newPage({ viewport: { width: 400, height: 600 } });
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) {
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html';
      return route.fulfill({ body: readFileSync(join(site, name)), contentType: type });
    }
    if (url.hostname === 'api.github.com') {
      if (url.pathname.includes('/commits/')) return route.fulfill({ json: { sha: 'abc', commit: { committer: { date: '2026-12-31T00:00:00Z' } } } });
      return route.fulfill({ json: { tree: Object.keys(files).map(path => ({ type: 'blob', path })) } });
    }
    if (url.hostname === 'raw.githubusercontent.com') {
      const path = url.pathname.split('/').slice(4).join('/');
      return files[path] === undefined ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ body: files[path] });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto(`${ORIGIN}/${hash}`);
  await page.waitForSelector('#columns .column');
  return page;
};
// The column shown (by its index in the row) and its scroll, as the page has them.
const where = (page) => page.evaluate(() => {
  const panes = document.getElementById('columns');
  const i = Math.round(panes.scrollLeft / panes.clientWidth);
  return { i, hash: location.hash, top: panes.children[i].scrollTop };
});
const settle = (page) => page.waitForTimeout(400);

describe('the JS board on a reload', () => {
  it('keeps the column it showed and its scroll, through the browser\'s reload and the page\'s ↻', async () => {
    const page = await open('#queued');
    await settle(page);
    await page.evaluate(() => { document.querySelectorAll('#columns .column')[1].scrollTop = 500; });
    await settle(page);
    expect(await where(page)).toEqual({ i: 1, hash: '#queued', top: 500 });
    await page.reload();
    await page.waitForSelector('#columns .column');
    await settle(page);
    expect(await where(page)).toEqual({ i: 1, hash: '#queued', top: 500 });
    await page.click('#reload');
    await page.waitForSelector('#columns .column');
    await settle(page);
    expect(await where(page)).toEqual({ i: 1, hash: '#queued', top: 500 });
    await page.close();
  });

  it('opens a ticket open at the reload again, over its column', async () => {
    const page = await open('#queued/t3');
    await page.waitForSelector('#ticket:not([hidden]) h1');
    await page.reload();
    await page.waitForSelector('#ticket:not([hidden]) h1');
    expect([await page.textContent('#ticket h1'), (await where(page)).i, await page.evaluate(() => location.hash)]).toEqual(['Ticket t3', 1, '#queued/t3']);
    await page.close();
  });

  it('opens on WIP on a first visit', async () => {
    const page = await open('');
    await settle(page);
    expect((await where(page)).i).toBe(2);
    await page.close();
  });
});
