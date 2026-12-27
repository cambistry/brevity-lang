// The board's data, read from the `kanban` branch on GitHub: no DOM here, so node can run it.
// Columns are arranged as the bv board arranges them (kanban/bv/model/board.bv `arrangement!`).

export const REPO = 'cambistry/brevity-lang';
export const BRANCH = 'kanban';

const API = `https://api.github.com/repos/${REPO}`;
const RAW = `https://raw.githubusercontent.com/${REPO}`;

async function text(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function json(url) {
  const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// The branch's head and its files. Two API calls a load (60 an hour unauthenticated); every
// other read is a raw file at that commit, which never changes, so the browser caches it.
export async function snapshot() {
  try {
    const head = await json(`${API}/commits/${BRANCH}`);
    const tree = await json(`${API}/git/trees/${head.sha}?recursive=1`);
    const paths = tree.tree.filter(e => e.type === 'blob').map(e => e.path);
    return { ref: head.sha, date: head.commit.committer.date, paths, limited: false };
  } catch (err) {
    // Rate-limited or offline API: read the branch by name, without the listing.
    return { ref: BRANCH, date: null, paths: null, limited: true, error: err.message };
  }
}

export const rawUrl = (ref, path) => `${RAW}/${ref}/${path}`;

const lines = t => t.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

// A list line may be written as a path (`kanban/tickets/<slug>.md`): it reads as its slug.
const slugOfLine = l => l.replace(/^.*\//, '').replace(/\.md$/, '');

export function parseColumns(t) {
  return lines(t).map(l => {
    const [first, ...rest] = l.split(/\s+/);
    const status = first === '*' ? 'inbox' : first;
    return { status, name: rest.join(' ') || status };
  });
}

export function parseTicket(t) {
  const meta = {};
  let body = t;
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(t);
  if (m) {
    for (const l of m[1].split('\n')) {
      const i = l.indexOf(':');
      if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim();
    }
    body = t.slice(m[0].length);
  }
  const h = /^# (.+)$/m.exec(body);
  const title = h ? h[1].trim() : null;
  if (h) body = body.slice(0, h.index) + body.slice(h.index + h[0].length);
  return { meta, title, body: body.replace(/^\s+/, '') };
}

const ticketCache = new Map();

export function loadTicket(ref, slug) {
  const key = `${ref}:${slug}`;
  if (!ticketCache.has(key)) {
    const p = text(rawUrl(ref, `tickets/${slug}.md`)).then(parseTicket, () => null);
    ticketCache.set(key, p);
  }
  return ticketCache.get(key);
}

// Reads at most `n` at once, so a long column doesn't open hundreds of requests.
export function limiter(n) {
  let active = 0;
  const waiting = [];
  const next = () => {
    if (active >= n || !waiting.length) return;
    active++;
    const { fn, resolve, reject } = waiting.shift();
    fn().then(resolve, reject).finally(() => { active--; next(); });
  };
  return fn => new Promise((resolve, reject) => { waiting.push({ fn, resolve, reject }); next(); });
}

// The columns, each with its slugs, in board order.
export async function board(snap) {
  const { ref, paths } = snap;
  const specs = parseColumns(await text(rawUrl(ref, 'columns')));
  const listNames = paths
    ? paths.filter(p => /^lists\/[^/]+$/.test(p)).map(p => p.slice(6))
    : [...new Set([...specs.map(s => s.status), 'inbox'])];
  const lists = new Map(await Promise.all(listNames.map(async s => {
    const t = await text(rawUrl(ref, `lists/${s}`)).catch(() => '');
    return [s, [...new Set(lines(t).map(slugOfLine))]];
  })));

  const named = specs.map(s => s.status);
  const known = [...specs];
  if (!named.includes('inbox')) known.push({ status: 'inbox', name: 'Inbox' });
  const slugs = [...named, 'inbox'];
  const others = [...lists.keys()].filter(s => !slugs.includes(s)).sort()
    .map(s => ({ status: s, name: `?${s}` }));
  // Others go before an Inbox the columns file doesn't name, as on the bv board.
  const all = named.includes('inbox') ? [...known, ...others] : [...specs, ...others, known.at(-1)];

  const seen = new Set();
  const columns = all.map(c => {
    const listed = c.status === 'inbox' ? [] : (lists.get(c.status) ?? []);
    const cards = listed.filter(s => !seen.has(s));
    cards.forEach(s => seen.add(s));
    return { ...c, cards };
  });

  const inbox = columns.find(c => c.status === 'inbox');
  const listedInbox = lists.get('inbox') ?? [];
  if (paths) {
    const files = paths.filter(p => /^tickets\/[^/]+\.md$/.test(p)).map(p => p.slice(8, -3));
    const unfiled = files.filter(s => !seen.has(s)).sort();
    const dated = await Promise.all(unfiled.map(async s => ({ s, created: (await loadTicket(ref, s))?.meta.created ?? '' })));
    dated.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0));
    const fileSet = new Set(files);
    const orphans = listedInbox.filter(s => !seen.has(s) && !fileSet.has(s));
    inbox.cards = [...dated.map(d => d.s), ...orphans];
  } else {
    // No listing: Inbox holds what its own list names.
    inbox.cards = listedInbox.filter(s => !seen.has(s));
  }

  return columns.filter(c => slugs.includes(c.status) && (c.status !== 'inbox' || named.includes('inbox')) || c.cards.length);
}

// Claims: who works each ticket in WIP.
export async function claims(snap) {
  if (!snap.paths) return new Map();
  const files = snap.paths.filter(p => /^claims\/[^/]+$/.test(p));
  return new Map(await Promise.all(files.map(async p => {
    const meta = {};
    for (const l of (await text(rawUrl(snap.ref, p)).catch(() => '')).split('\n')) {
      const i = l.indexOf(':');
      if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim();
    }
    return [p.slice(7), meta];
  })));
}
