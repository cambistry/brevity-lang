#!/usr/bin/env node
// Terminal kanban board. Tickets and their order live on the kanban branch, checked
// out as a worktree at .kanban/: each ticket is tickets/<slug>.md, open or finished
// alike, and lists/<status> holds a column's tickets in order, one slug per line. A
// ticket's column comes only from the lists; a drop moves no file. A ticket in no list is
// unfiled: it shows in a column of its own at the far right, there only while one is, and the
// board never files it itself.
// Each change (a drop, a new, edited or deleted ticket) is applied to the lists as
// they are after rebasing onto origin and re-reading lists/, then committed and
// pushed; so a move made elsewhere since the last read survives.
// While open, the board redraws as soon as a ticket file, a list or the columns
// file changes on disk, and polls origin to rebase onto other stations' moves.
// `--watch` prints the board on each such change instead (no git, no writes).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stationName, handles, numbered, colourOf, parseClaim, ago, formatClaim } from './station.mjs';
import { openRejection, addRejection } from './rejections.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const WORKTREE = path.join(REPO, '.kanban');
const TICKETS = path.join(WORKTREE, 'tickets');
const ORDER_DIR = path.join(WORKTREE, 'lists');
// Who works which ticket: claims/<slug> (kanban/station.mjs, kanban/claim.mjs).
const CLAIMS = path.join(WORKTREE, 'claims');
// A claim with no activity for this long shows as stale.
const STALE_MS = (Number(process.env.KANBAN_STALE_HOURS) || 4) * 3600 * 1000;
// The column of tickets in no list. It has no list file: a ticket leaves it when it's put in a list.
const UNFILED = '(unfiled)';
const COLUMNS_FILE = path.join(WORKTREE, 'columns');
const BRANCH = 'kanban';
const POLL_MS = (Number(process.env.KANBAN_POLL) || 15) * 1000;
// Column width aims for MIN_COL..MAX_COL, GAP apart; the cursor scrolls hidden columns into view.
const MIN_COL = 40;
const MAX_COL = 50;
const GAP = '   ';
const ONE_COLUMN_BELOW = 45; // screen width under which a single column shows

// Fewest columns that keep each at MAX_COL or under, but never under MIN_COL;
// two columns hold, narrower, down to ONE_COLUMN_BELOW.
function columnsThatFit(W, total) {
  const g = GAP.length;
  const fitMin = Math.floor((W + g) / (MIN_COL + g));
  const fitMax = Math.ceil((W + g) / (MAX_COL + g));
  const floor = W < ONE_COLUMN_BELOW ? 1 : 2;
  return clamp(Math.max(floor, Math.min(fitMax, fitMin)), 1, Math.max(1, total));
}

// ---------- data ----------

function loadColumns() {
  const columns = [];
  for (const raw of fs.readFileSync(COLUMNS_FILE, 'utf8').split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const [slug, ...name] = line.split(/\s+/);
    // `*` is Inbox: the tickets no list holds.
    columns.push({ slug: slug === '*' ? 'inbox' : slug, name: name.join(' ') || slug });
  }
  return columns;
}

function parseTicket(slug, text) {
  const fields = {};
  let body = text;
  const fm = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    for (const line of fm[1].split('\n')) {
      const m = line.match(/^(\w[\w-]*):\s*(.*)$/);
      if (m) fields[m[1]] = m[2].trim();
    }
    body = text.slice(fm[0].length);
  }
  const heading = body.match(/^#\s+(.+)$/m);
  return {
    slug,
    file: path.join(TICKETS, `${slug}.md`),
    title: heading ? heading[1].trim() : slug,
    status: 'inbox',
    created: fields.created || '',
    // A rejection no fix has answered (notes/rejection-comments-2026-12-02.md).
    rejected: openRejection(body),
  };
}

function loadTickets() {
  const tickets = new Map();
  if (!fs.existsSync(TICKETS)) return tickets;
  for (const name of fs.readdirSync(TICKETS)) {
    if (!name.endsWith('.md')) continue;
    const slug = name.slice(0, -3);
    tickets.set(slug, parseTicket(slug, fs.readFileSync(path.join(TICKETS, name), 'utf8')));
  }
  return tickets;
}

// A list line is a ticket's slug. A line written as a path on main
// (`kanban/tickets/<slug>.md`, `kanban/finished/<slug>.md`) still reads as its slug, and is
// written back as one.
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const PATH_LINE = /^kanban\/(?:tickets|finished)\/([a-z0-9][a-z0-9-]*)\.md$/;
function slugOfLine(line) {
  if (SLUG.test(line)) return line;
  const m = PATH_LINE.exec(line);
  return m ? m[1] : null;
}

// A list line whose ticket this checkout doesn't have (one landed on another
// workstation's unpushed main, say): kept, in place, as a card that says so, so a write of
// the lists never drops it.
const NOT_HERE = 'not found here: no ticket file in this checkout';
function missingTicket(slug, status) {
  return { slug, title: `${slug}  (${NOT_HERE})`, file: path.join(TICKETS, `${slug}.md`), status, created: '', missing: true };
}

// One list per status. The list holding a ticket decides its column and
// position. A ticket in several lists stays in the first. Tickets in no list
// are unfiled, newest first. Sets each ticket's `status` to its column, and
// returns the lists with the unlisted slugs.
function loadLists(tickets) {
  const lists = new Map();
  const files = fs.existsSync(ORDER_DIR) ? fs.readdirSync(ORDER_DIR).filter(f => !f.startsWith('.')).sort() : [];
  const homes = new Map();
  for (const status of files) {
    const slugs = [];
    for (const line of fs.readFileSync(path.join(ORDER_DIR, status), 'utf8').split('\n').map(l => l.trim()).filter(Boolean)) {
      const s = slugOfLine(line);
      if (!s || slugs.includes(s)) continue;
      if (!tickets.has(s)) tickets.set(s, missingTicket(s, status));
      slugs.push(s);
    }
    lists.set(status, slugs);
    for (const s of slugs) if (!homes.has(s)) homes.set(s, status);
  }
  for (const [status, list] of lists) lists.set(status, list.filter(s => homes.get(s) === status));
  for (const [s, status] of homes) tickets.get(s).status = status;
  const unlisted = [...tickets.values()].filter(t => !homes.has(t.slug))
    .sort((a, b) => b.created.localeCompare(a.created) || a.slug.localeCompare(b.slug));
  for (const t of unlisted) t.status = UNFILED;
  if (unlisted.length) lists.set(UNFILED, unlisted.map(t => t.slug));
  return { lists, unlisted: unlisted.map(t => t.slug) };
}

function slugify(title) {
  let s = title.normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length > 60) s = s.slice(0, 60).replace(/-[^-]*$/, '');
  return s || 'untitled';
}

function today() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- board model ----------

const S = {
  claims: new Map(),
  columns: null,
  tickets: null,
  lists: null,
  col: 0,
  rows: {},
  scroll: {},
  left: 0,
  grab: null,
  moving: null,
  jumping: null,
  rejecting: null,
  prompt: null,
  filter: '',
  filtering: false,
  message: '',
  editing: false,
  peek: null,
  split: true,
  confirm: null,
  quitting: false,
};

// Returns the slugs of tickets no list holds (they sit at the top of their column).
// All or nothing: on a read that fails, the board keeps what it had.
// The claims on the kanban branch, by slug. A file that isn't a claim is skipped.
function loadClaims() {
  const claims = new Map();
  if (!fs.existsSync(CLAIMS)) return claims;
  for (const slug of fs.readdirSync(CLAIMS)) {
    if (slug.startsWith('.')) continue;
    const c = parseClaim(fs.readFileSync(path.join(CLAIMS, slug), 'utf8'));
    if (c) claims.set(slug, c);
  }
  return claims;
}

// This station's name, read once.
let me = null;
const myStation = () => (me ??= stationName({ cwd: REPO }));

// A claimant: a station, whether its claim came from its board or an agent's session there.
const claimant = (c) => c.station;

// How a claimed card shows: its claimant's handle, its station's colour, whether it's this
// station's, and its age once stale. Two stations whose handles read alike are numbered:
// `pro3`, `pro3(1)`. Null for a ticket no one claims.
function claimTag(slug) {
  const c = S.claims.get(slug);
  if (!c) return null;
  const all = [...S.claims.values()];
  const hs = handles(all.map(x => x.station));
  const keys = [...new Set(all.map(claimant))].sort();
  const names = numbered(keys, (k) => hs.get(k.split('\0')[0]));
  const quiet = Date.now() - Date.parse(c.last || c.since);
  const stale = Number.isFinite(quiet) && quiet > STALE_MS;
  const handle = names.get(claimant(c));
  return { ...c, handle, colour: colourOf(c.station), own: c.station === myStation(), stale, age: stale ? ago(quiet) : '', text: ` [${handle}]${stale ? ` ${ago(quiet)}` : ''}` };
}

// A claim said in full, for the split pane and the ticket view.
function claimLine(slug) {
  const t = claimTag(slug);
  if (!t) return null;
  const since = Date.parse(t.since);
  const last = Date.parse(t.last);
  return `claimed by ${t.station}${t.agent ? ' (agent)' : ''}${Number.isFinite(since) ? `, ${ago(Date.now() - since)} ago` : ''}${Number.isFinite(last) && t.last !== t.since ? ` (last activity ${ago(Date.now() - last)} ago)` : ''}${t.stale ? ', stale' : ''}`;
}

function reload() {
  const columns = loadColumns();
  const tickets = loadTickets();
  const { lists, unlisted } = loadLists(tickets);
  S.columns = columns;
  S.tickets = tickets;
  S.lists = lists;
  S.claims = loadClaims();
  return unlisted;
}

// Changes to the order the board has made but not yet written: each a function
// that applies one to S.lists. Every reload applies them again, so a reload
// while one waits behind a fetch never shows the lists without it.
const pending = [];

// The lists on disk, with the board's changes not yet written applied on top.
function rebuild() {
  const unlisted = reload();
  for (const apply of pending) apply();
  return unlisted;
}

// Runs `fn`, which replaces S's lists, and keeps the view: the cursor on its
// ticket, and a carried card where it is being carried.
function keepView(fn) {
  const sel = selected();
  let carried = null;
  if (S.grab) {
    const t = S.tickets.get(S.grab.slug);
    const list = members(t.status);
    const row = list.indexOf(t.slug);
    carried = { slug: t.slug, status: t.status, at: { prev: list[row - 1], next: list[row + 1], row } };
  }
  const result = fn();
  if (carried) {
    const t = S.tickets.get(carried.slug);
    if (t) { t.status = carried.status; placeNear(carried.slug, carried.status, carried.at); }
    else S.grab = null;
  }
  if (sel) focusSlug(sel.slug);
  // The unfiled column goes when its last ticket does.
  S.col = clamp(S.col, 0, Math.max(0, boardColumns().length - 1));
  return result;
}

function knownSlugs() {
  return new Set(S.columns.map(c => c.slug));
}

function unknownColumns() {
  const known = knownSlugs();
  const extra = [...new Set([...S.tickets.values()].map(t => t.status))].filter(s => !known.has(s) && s !== UNFILED).sort();
  return extra.map(slug => ({ slug, name: `?${slug}` }));
}

// Configured columns, then any status no column names, then the unfiled tickets, if any.
function boardColumns() {
  return [...S.columns, ...unknownColumns(), ...(members(UNFILED).length ? [{ slug: UNFILED, name: UNFILED }] : [])];
}

function members(colSlug) {
  return S.lists.get(colSlug) || [];
}

// A ticket matches the filter when its title or slug contains every word of it, ignoring case.
function matches(slug) {
  const words = S.filter.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const t = S.tickets.get(slug);
  const text = `${slug} ${t ? t.title : ''}`.toLowerCase();
  return words.every(w => text.includes(w));
}

// The members of a column the board shows: all of them, or those matching the filter.
function visible(colSlug) {
  return S.filter ? members(colSlug).filter(matches) : members(colSlug);
}

function currentColumn() {
  return boardColumns()[S.col];
}

function currentRow() {
  const c = currentColumn();
  return c ? Math.min(S.rows[c.slug] || 0, Math.max(0, visible(c.slug).length - 1)) : 0;
}

function selected() {
  const c = currentColumn();
  return c ? S.tickets.get(visible(c.slug)[currentRow()]) : undefined;
}

// Put `slug` in `colSlug` after `prev`, else before `next`, else at `row`: where it
// was dropped, among lists that may hold other moves since.
function placeNear(slug, colSlug, { prev, next, row }) {
  const list = members(colSlug).filter(s => s !== slug);
  const i = prev !== undefined && list.includes(prev) ? list.indexOf(prev) + 1
    : next !== undefined && list.includes(next) ? list.indexOf(next)
    : row;
  place(slug, colSlug, i);
}

// Put `slug` at position `row` among the members of column `colSlug`.
function place(slug, colSlug, row) {
  for (const [status, list] of S.lists) S.lists.set(status, list.filter(s => s !== slug));
  const list = members(colSlug);
  list.splice(clamp(row, 0, list.length), 0, slug);
  S.lists.set(colSlug, list);
}

function copyLists(lists) {
  return new Map([...lists].map(([k, v]) => [k, [...v]]));
}

// Each list is replaced whole (written aside, then renamed over it), and the
// lists a ticket joins are replaced before those it leaves: a reader between
// two of them may see a moved ticket twice, never in no list.
function writeOrder() {
  fs.mkdirSync(ORDER_DIR, { recursive: true });
  const writes = [];
  for (const [status, list] of S.lists) {
    if (status === UNFILED) continue;
    const file = path.join(ORDER_DIR, status);
    const exists = fs.existsSync(file);
    if (!list.length && !exists) continue;
    const text = list.map(s => `${s}\n`).join('');
    const before = exists ? fs.readFileSync(file, 'utf8') : '';
    if (text === before) continue;
    const had = new Set(before.split('\n'));
    writes.push({ file, text, joins: text.split('\n').some(l => l && !had.has(l)) });
  }
  writes.sort((a, b) => b.joins - a.joins);
  for (const { file, text } of writes) {
    const aside = path.join(path.dirname(ORDER_DIR), `.${path.basename(file)}.${process.pid}`);
    fs.writeFileSync(aside, text);
    fs.renameSync(aside, file);
  }
}

// A single up/down step wraps to the other end of the list; paging and jumps stop at the ends.
function stepRow(row, dr, length) {
  if (length <= 0) return 0;
  if (Math.abs(dr) === 1) return (row + dr + length) % length;
  return clamp(row + dr, 0, length - 1);
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

// Left/right lands on the card nearest the same screen line in the next
// column, wrapping from the last column to the first and back; `skipEmpty`
// passes over empty columns (the quick-view needs a ticket). `to` names the column
// to go to in place of the next one.
function moveCursor(dc, dr, { skipEmpty = false, to } = {}) {
  const cols = boardColumns();
  if (dc || to !== undefined) {
    const n = cols.length;
    let ni = to ?? S.col;
    for (let k = 0; to === undefined && k < n; k++) {
      ni = (ni + Math.sign(dc) + n) % n;
      if (!skipEmpty || visible(cols[ni].slug).length) break;
    }
    if (ni === S.col || (skipEmpty && !visible(cols[ni].slug).length)) return;
    const L = layout();
    const c = currentColumn();
    const y = c && visible(c.slug).length ? cardY(c.slug, currentRow(), L) : 0;
    S.col = ni;
    S.rows[cols[ni].slug] = rowAtY(cols[ni].slug, y, L);
  }
  const c = currentColumn();
  if (dr && c) S.rows[c.slug] = stepRow(currentRow(), dr, visible(c.slug).length);
}

// Under a filter a card is carried among the cards shown: up/down passes one
// shown card, and the card lands beside it among all of the column's cards.
function moveGrabbed(dc, dr, to) {
  const g = S.grab;
  const t = S.tickets.get(g.slug);
  const cols = boardColumns();
  if (dc || to !== undefined) {
    // Wrapping from the last column to the first and back. A card is filed by putting it in a
    // list; none is put back in no list, so the unfiled column is passed over.
    const n = cols.length;
    let nc = to ?? S.col;
    if (to === undefined) do nc = (nc + Math.sign(dc) + n) % n; while (cols[nc].slug === UNFILED && nc !== S.col);
    if (nc === S.col) return;
    const row = currentRow();
    t.status = cols[nc].slug;
    placeShown(g.slug, t.status, row);
    S.col = nc;
  } else if (dr) {
    const v = visible(t.status);
    const i = v.indexOf(g.slug);
    const ni = stepRow(i, dr, v.length);
    if (ni === i) return;
    placeShown(g.slug, t.status, ni);
  }
  S.rows[t.status] = visible(t.status).indexOf(g.slug);
}

// Put `slug` at position `row` among the cards column `colSlug` shows: before
// the card shown there, or after the last one shown.
function placeShown(slug, colSlug, row) {
  if (!S.filter) return place(slug, colSlug, row);
  const shownHere = visible(colSlug).filter(s => s !== slug);
  const all = members(colSlug).filter(s => s !== slug);
  const at = row < shownHere.length ? all.indexOf(shownHere[row])
    : shownHere.length ? all.indexOf(shownHere[shownHere.length - 1]) + 1
    : 0;
  place(slug, colSlug, at);
}

function grabOrDrop() {
  if (!S.grab) {
    const t = selected();
    if (!t) return;
    S.grab = { slug: t.slug, lists: copyLists(S.lists), status: t.status };
    return;
  }
  const t = S.tickets.get(S.grab.slug);
  const col = t.status;
  const list = members(col);
  const row = list.indexOf(t.slug);
  // Where it lands, by its neighbours: the lists it lands in may have changed by the time it's written.
  const at = { prev: list[row - 1], next: list[row + 1], row };
  const from = S.grab.status;
  S.grab = null;
  claimByMove(t.slug, from, col);
  change(() => {
    const moved = S.tickets.get(t.slug);
    if (!moved) return;
    moved.status = col;
    placeNear(t.slug, col, at);
  });
  // A ticket rejected from Review says why, if it's told (notes/rejection-comments-2026-12-02.md).
  if (from === 'review' && col === 'rejected') S.rejecting = { slug: t.slug, text: '' };
}

// Enter appends the reason to the ticket, as a dated `## Rejected` section, committed and pushed
// as an edit is; Esc, or nothing typed, leaves the ticket as it was. The move stands either way.
function onRejectKey(k) {
  const r = S.rejecting;
  if (k === '\r' || k === '\n') {
    S.rejecting = null;
    const t = S.tickets.get(r.slug);
    if (!r.text.trim() || !t || t.missing) return;
    fs.writeFileSync(t.file, addRejection(fs.readFileSync(t.file, 'utf8'), today(), r.text));
    keepView(tryRebuild);
    change(() => {});
    S.message = `rejected ${r.slug}: reason added`;
  } else if (k === '\x1b' || k === '\x03') S.rejecting = null;
  else if (k === '\x7f' || k === '\b') r.text = [...r.text].slice(0, -1).join('');
  else if (k.length === 1 && k >= ' ') r.text += k;
}

// A move into Active claims the ticket for this station (unless another holds it); a move out
// of Active drops its claim, whoever holds it. The claim goes with the lists' commit.
function claimByMove(slug, from, to) {
  if (from === to || (from !== 'active' && to !== 'active')) return;
  const file = path.join(CLAIMS, slug);
  if (to === 'active') {
    if (S.claims.has(slug)) return;
    const now = new Date().toISOString();
    const c = { station: myStation(), agent: false, since: now, last: now };
    fs.mkdirSync(CLAIMS, { recursive: true });
    fs.writeFileSync(file, formatClaim(c));
    S.claims.set(slug, c);
  } else {
    fs.rmSync(file, { force: true });
    S.claims.delete(slug);
  }
}

// `m`: the selected ticket is picked up, and a key names the column it goes to: it moves to
// the top of that column. Enter or space drops it, esc puts it back.
function startMove() {
  const t = selected();
  if (!t) return;
  S.grab = { slug: t.slug, lists: copyLists(S.lists), status: t.status };
  S.moving = '';
}

// A column's key: the first capital letter of its name (`J` in `reJected`), else its first
// letter. A key is typed in either case.
function columnKey(c) {
  const chars = [...c.name];
  return (chars.find(ch => /\p{Lu}/u.test(ch)) ?? chars.find(ch => /\p{L}/u.test(ch)) ?? '').toLowerCase();
}

// The column a key names: the first, left to right, with that key. The same key again (`last`)
// goes on from `at` to the next one, and from the last back to the first.
function columnFor(k, last, at) {
  const q = k.toLowerCase();
  const cols = boardColumns().filter(c => c.slug !== UNFILED && columnKey(c) === q);
  if (!cols.length) return null;
  if (last.toLowerCase() !== q) return cols[0];
  return cols[(cols.findIndex(c => c.slug === at) + 1) % cols.length];
}

function onMoveKey(k) {
  // The ticket went (deleted on disk) while it was being moved.
  if (!S.grab) { S.moving = null; return onKey(k); }
  const key = KEYS[k];
  if (k === '\r' || k === '\n' || (key === 'space' && k === ' ')) { S.moving = null; return grabOrDrop(); }
  if (k === '\x1b' || k === '\x03') { S.moving = null; return cancelGrab(); }
  const g = S.grab;
  const t = S.tickets.get(g.slug);
  if (k === '\x7f' || k === '\b') {
    // Back where it was picked up.
    S.moving = '';
    S.lists = copyLists(g.lists);
    t.status = g.status;
    return focusSlug(g.slug);
  }
  if (k.length !== 1 || k <= ' ') return;
  const col = columnFor(k, S.moving, t.status);
  if (!col) { S.message = `no column's key is "${k}"`; return; }
  S.moving = k;
  t.status = col.slug;
  placeShown(g.slug, col.slug, 0);
  focusSlug(g.slug);
}

// `j`: a key names a column, as for `m`, and the cursor goes to its first card. Enter or space
// stays there; esc or backspace goes back.
function startJump() {
  S.jumping = { typed: '', col: S.col, rows: { ...S.rows } };
}

function jumpBack() {
  S.col = S.jumping.col;
  S.rows = { ...S.jumping.rows };
}

function onJumpKey(k) {
  const j = S.jumping;
  if (k === '\r' || k === '\n' || k === ' ') { S.jumping = null; return; }
  if (k === '\x1b' || k === '\x03') { jumpBack(); S.jumping = null; return; }
  if (k === '\x7f' || k === '\b') { j.typed = ''; return jumpBack(); }
  if (k.length !== 1 || k <= ' ') return;
  const col = columnFor(k, j.typed, currentColumn().slug);
  if (!col) { S.message = `no column's key is "${k}"`; return; }
  j.typed = k;
  S.col = boardColumns().findIndex(c => c.slug === col.slug);
  S.rows[col.slug] = 0;
}

function cancelGrab() {
  if (!S.grab) return;
  const g = S.grab;
  S.grab = null;
  if (!tryRebuild()) {
    // The disk can't be read: back to the lists as they were when it was picked up.
    S.lists = g.lists;
    S.tickets.get(g.slug).status = g.status;
  }
  focusSlug(g.slug);
}

function focusSlug(slug) {
  const t = S.tickets.get(slug);
  if (!t) return;
  const i = boardColumns().findIndex(c => c.slug === t.status);
  if (i < 0) return;
  S.col = i;
  S.rows[t.status] = Math.max(0, visible(t.status).indexOf(slug));
}

function newTicket(title) {
  title = title.trim();
  if (!title) return;
  const c = currentColumn();
  const status = c && knownSlugs().has(c.slug) ? c.slug : 'inbox';
  const base = slugify(title);
  let slug = base;
  const taken = s => S.tickets.has(s) || fs.existsSync(path.join(TICKETS, `${s}.md`));
  for (let n = 2; taken(slug); n++) slug = `${base}-${n}`;
  fs.mkdirSync(TICKETS, { recursive: true });
  const text = `---\ncreated: ${today()}\n---\n# ${title}\n`;
  fs.writeFileSync(path.join(TICKETS, `${slug}.md`), text);
  // Only the new ticket: a full loadTickets() would reset every ticket's status to inbox.
  S.tickets.set(slug, { ...parseTicket(slug, text), status });
  place(slug, status, 0);
  focusSlug(slug);
  S.message = `created ${slug}.md`;
  change(() => {
    const t = S.tickets.get(slug);
    if (!t) return;
    t.status = status;
    place(slug, status, 0);
  });
}

// Removes the ticket file and its list entry; the quick-view moves to the
// card now at the same position, or the column's last, and closes on an empty column.
// The y/n question a confirm asks.
function confirmText() {
  return S.confirm.action === 'release' ? `Release the claim on ${S.confirm.slug}? (y/n)` : `Delete ${S.confirm.slug}.md? (y/n)`;
}

// Removes a ticket's claim, committed and pushed as any change is.
function releaseClaim(slug) {
  fs.rmSync(path.join(CLAIMS, slug), { force: true });
  S.claims.delete(slug);
  change(() => { S.claims.delete(slug); });
  S.message = `released ${slug}`;
}

function deleteTicket(slug) {
  const t = S.tickets.get(slug);
  if (!t) return;
  fs.rmSync(t.file, { force: true });
  fs.rmSync(path.join(CLAIMS, slug), { force: true });
  S.tickets.delete(slug);
  for (const [status, list] of S.lists) S.lists.set(status, list.filter(s => s !== slug));
  change(() => {
    S.tickets.delete(slug);
    for (const [status, list] of S.lists) S.lists.set(status, list.filter(s => s !== slug));
  });
  const next = selected();
  S.peek = S.peek && next ? { slug: next.slug, top: 0 } : null;
  S.message = `deleted ${slug}.md`;
}

// ---------- terminal ----------

const out = process.stdout;
const ESC = '\x1b[';

function fit(text, width) {
  const chars = [...text];
  if (chars.length > width) return chars.slice(0, Math.max(0, width - 1)).join('') + (width > 0 ? '…' : '');
  return text + ' '.repeat(width - chars.length);
}

function wrap(line, width) {
  const chars = [...line];
  if (chars.length <= width) return [line];
  const rows = [];
  let rest = chars;
  while (rest.length > width) {
    let cut = rest.lastIndexOf(' ', width);
    if (cut <= 0) cut = width;
    rows.push(rest.slice(0, cut).join(''));
    rest = rest.slice(rest[cut] === ' ' ? cut + 1 : cut);
  }
  rows.push(rest.join(''));
  return rows;
}

function peekLines(slug, width) {
  const t = S.tickets.get(slug);
  const raw = fs.existsSync(t.file) ? fs.readFileSync(t.file, 'utf8') : '';
  const text = raw.replace(/^---\n[\s\S]*?\n---\n?/, '');
  const body = text.replace(/^#\s+.+\n?/m, '').replace(/^\n+/, '').replace(/\s+$/, '');
  return { t, lines: body ? body.split('\n').flatMap(l => wrap(l, width)) : ['(no description)'] };
}

function columnName(slug) {
  const c = boardColumns().find(c => c.slug === slug);
  return c ? c.name : slug;
}

function renderPeek(W, H) {
  const { t, lines } = peekLines(S.peek.slug, W - 2);
  const bodyH = Math.max(1, H - 4);
  S.peek.top = clamp(S.peek.top, 0, Math.max(0, lines.length - bodyH));
  const out = [
    `${ESC}1m${fit(` ${t.title}`, W)}${ESC}0m`,
    `${ESC}2m${fit(` ${columnName(t.status)}${t.created ? `  ·  ${t.created}` : ''}  ·  ${t.slug}.md${claimLine(t.slug) ? `  ·  ${claimLine(t.slug)}` : ''}`, W)}${ESC}0m`,
    '─'.repeat(W),
  ];
  for (let y = 0; y < bodyH; y++) out.push(fit(` ${lines[S.peek.top + y] ?? ''}`, W));
  const more = lines.length > bodyH ? `${S.peek.top + 1}-${Math.min(lines.length, S.peek.top + bodyH)}/${lines.length}  ` : '';
  if (S.confirm) out.push(fit(confirmText(), W));
  else if (S.message) out.push(fit(S.message, W));
  else out.push(`${ESC}2m${fit(`${more}arrows ticket  pgup/pgdn scroll  e edit  d delete  enter/esc back  fn-click to select`, W)}${ESC}0m`);
  return out;
}

// A card is the title on up to two lines: "- " (or another bullet) then a two-space indent,
// cut with an ellipsis if it still doesn't fit. A tail (a claim's tag) ends the last line
// whole: the title is cut to make room for it, and on a column too narrow for both, the
// tail wins.
function cardLines(title, width, mark = '- ', tail = '') {
  const rows = wrap(`${title}${tail}`, width - 2);
  const lines = [fit(`${mark}${rows[0]}`, width)];
  if (rows.length > 1) lines.push(fit(`  ${rows.slice(1).join(' ')}`, width));
  if (!tail || lines.at(-1).trimEnd().endsWith(tail)) return lines;
  // The title's own rows, the last cut to leave room for the tail after it.
  const own = wrap(title, width - 2);
  const room = width - 2 - [...tail].length;
  const rest = [...own.slice(1).join(' ')];
  const cut = rest.length > room ? `${rest.slice(0, room - 1).join('').trimEnd()}…` : rest.join('');
  const last = own.length > 1 && room > 0 ? `${cut}${tail}` : tail.trimStart();
  return [fit(`${mark}${own[0]}`, width), fit(`  ${last}`, width)];
}

// Board geometry for the current terminal size. In split mode the board
// takes the top three quarters (header, rule, cards) and the ticket the rest.
function layout() {
  const W = out.columns || 80;
  const H = out.rows || 24;
  const total = boardColumns().length;
  const fits = columnsThatFit(W, total);
  const n = Math.max(1, Math.min(fits, total));
  const boardH = S.split ? Math.ceil(H * 3 / 4) : H - 2;
  return { W, H, fits, cw: Math.max(6, Math.floor((W - GAP.length * (n - 1)) / n)), bodyH: Math.max(1, boardH - 2) };
}

// Split mode's lower pane: a rule, the selected ticket's title, date and file
// name on one line, a blank line, and as much of its body as fits (no scrolling; enter opens
// the full view).
function splitPane(W, height) {
  const t = selected();
  const lines = ['─'.repeat(W)];
  if (!t) return lines;
  // The title, then its date and file name after ·s, on one line cut to fit: the title bold,
  // the rest dim.
  const head = [...` ${t.title}`].length;
  const line = [...fit(` ${t.title}${t.created ? ` · ${t.created}` : ''} · ${t.slug}.md`, W)];
  lines.push(`${ESC}1m${line.slice(0, head).join('')}${ESC}0m${ESC}2m${line.slice(head).join('')}${ESC}0m`);
  const claim = claimLine(t.slug);
  if (claim) lines.push(`${ESC}38;5;${claimTag(t.slug).colour}m${fit(` ${claim}`, W)}${ESC}0m`);
  lines.push(fit('', W));
  const body = peekLines(t.slug, W - 2).lines;
  const room = Math.max(0, height - lines.length);
  const shown = body.length > room ? [...body.slice(0, Math.max(0, room - 1)), '…'] : body;
  for (const l of shown.slice(0, room)) lines.push(fit(` ${l}`, W));
  return lines;
}

// A claimed card has its claimant's handle after its title; one this station claims has `* `
// for its bullet.
function cardsOf(colSlug, cw) {
  return visible(colSlug).map(slug => {
    const tag = claimTag(slug);
    return tag ? cardLines(S.tickets.get(slug).title, cw, tag.own ? '* ' : '- ', tag.text) : cardLines(S.tickets.get(slug).title, cw);
  });
}

function rememberedRow(colSlug) {
  return Math.min(S.rows[colSlug] || 0, Math.max(0, visible(colSlug).length - 1));
}

// First card shown in a column: keeps `row` whole on screen, and fills the
// column from the bottom when the rest would fit.
function scrollTop(colSlug, row, { cw, bodyH }) {
  const cards = cardsOf(colSlug, cw);
  const height = (a, b) => cards.slice(a, b + 1).reduce((h, k) => h + k.length, 0);
  let top = clamp(S.scroll[colSlug] || 0, 0, Math.max(0, cards.length - 1));
  if (row < top) top = row;
  while (top < row && height(top, row) > bodyH) top++;
  while (top > 0 && height(top - 1, cards.length - 1) <= bodyH) top--;
  return (S.scroll[colSlug] = top);
}

// Screen line (within the column body) where card `row` starts.
function cardY(colSlug, row, L) {
  const top = scrollTop(colSlug, row, L);
  return cardsOf(colSlug, L.cw).slice(top, row).reduce((h, k) => h + k.length, 0);
}

// The card covering screen line `y` of a column, or the nearest one above it.
function rowAtY(colSlug, y, L) {
  const cards = cardsOf(colSlug, L.cw);
  if (!cards.length) return 0;
  let line = 0;
  for (let k = scrollTop(colSlug, rememberedRow(colSlug), L); k < cards.length; k++) {
    if (y < line + cards[k].length) return k;
    line += cards[k].length;
  }
  return cards.length - 1;
}

// First visible column: scrolls just enough to keep the cursor's column on screen.
function leftColumn(n, v) {
  let l = S.left;
  if (S.col < l) l = S.col;
  if (S.col >= l + v) l = S.col - v + 1;
  return (S.left = clamp(l, 0, n - v));
}

function render() {
  if (S.quitting) return; // never paint over the restored screen
  const W = out.columns || 80;
  const H = out.rows || 24;
  if (S.peek) {
    out.write(`${ESC}H` + renderPeek(W, H).slice(0, H).map(l => `${l}${ESC}K`).join('\r\n') + `${ESC}J`);
    return;
  }
  const all = boardColumns();
  const L = layout();
  const { fits, cw, bodyH } = L;
  const left = leftColumn(all.length, fits);
  const cols = all.slice(left, left + fits);
  const lines = [];

  lines.push(cols.map((c, i) => {
    const n = visible(c.slug).length;
    const count = left + i === S.col && n ? `${currentRow() + 1} / ${n}` : `${n}`;
    let label = fit(` ${c.name} ${count}`, cw);
    if (i === 0 && left > 0) label = '‹' + label.slice(1);
    if (i === cols.length - 1 && left + cols.length < all.length) label = label.slice(0, -1) + '›';
    return left + i === S.col ? `${ESC}1;7m${label}${ESC}0m` : `${ESC}1m${label}${ESC}0m`;
  }).join(GAP));
  lines.push(cols.map(() => '─'.repeat(cw)).join(GAP));

  // Per column: display lines from the first card shown, keeping the selected card whole.
  const colLines = cols.map((c, i) => {
    const ci = left + i;
    const m = visible(c.slug);
    const cards = cardsOf(c.slug, cw);
    const row = ci === S.col ? currentRow() : rememberedRow(c.slug);
    const top = scrollTop(c.slug, row, L);
    const shown = [];
    for (let k = top; k < m.length && shown.length < bodyH; k++) {
      const style = S.grab && S.grab.slug === m[k] ? `${ESC}30;43m` : ci === S.col && k === row ? `${ESC}7m` : '';
      // A claim: the handle in its station's colour, in dim brackets; this station's card bold,
      // a stale one dim.
      const tag = claimTag(m[k]);
      const cs = tag ? `${tag.own ? `${ESC}1m` : ''}${tag.stale ? `${ESC}2m` : ''}` : '';
      const last = cards[k].length - 1;
      cards[k].forEach((l, j) => {
        let line = `${style}${cs}${l}`;
        // The handle, where it ends the card.
        const at = tag && j === last ? l.lastIndexOf(` [${tag.handle}]`) : -1;
        if (at >= 0) {
          const end = at + 3 + tag.handle.length;
          const dim = `${ESC}0m${style}${ESC}2m`;
          line = `${style}${cs}${l.slice(0, at + 1)}${dim}[${ESC}0m${style}${cs}${ESC}38;5;${tag.colour}m${tag.handle}${dim}]${ESC}0m${style}${cs}${l.slice(end)}`;
        }
        shown.push(style || cs || at >= 0 ? `${line}${ESC}0m` : l);
      });
    }
    return shown;
  });

  for (let y = 0; y < bodyH; y++) lines.push(colLines.map(cl => cl[y] ?? ' '.repeat(cw)).join(GAP));

  if (S.split) {
    const pane = splitPane(W, H - lines.length - 1);
    lines.push(...pane, ...Array(Math.max(0, H - lines.length - pane.length - 1)).fill(''));
  } else {
    const t = selected();
    lines.push(`${ESC}2m${fit(t ? `${t.title}  (${t.slug})` : '', W)}${ESC}0m`);
  }
  if (S.prompt !== null) lines.push(fit(`New ticket title: ${S.prompt}`, W));
  else if (S.rejecting) {
    const hint = '  enter add  esc skip';
    lines.push(`${fit(`Rejected because: ${S.rejecting.text}█`, Math.max(0, W - hint.length))}${ESC}2m${fit(hint, Math.min(W, hint.length))}${ESC}0m`);
  }
  else if (S.filtering) {
    const hint = '  enter or / done  esc clear';
    lines.push(`${fit(`Filter: ${S.filter}█`, Math.max(0, W - hint.length))}${ESC}2m${fit(hint, Math.min(W, hint.length))}${ESC}0m`);
  }
  else if (S.jumping) {
    const hint = '  enter/space stay  esc back';
    const to = S.jumping.typed ? `  → ${currentColumn().name}` : '';
    lines.push(`${fit(`Jump to: ${S.jumping.typed}█${to}${S.message ? `  (${S.message})` : ''}`, Math.max(0, W - hint.length))}${ESC}2m${fit(hint, Math.min(W, hint.length))}${ESC}0m`);
  }
  else if (S.moving !== null) {
    const hint = '  enter/space drop  esc cancel';
    const to = S.moving ? `  → ${columnName(S.tickets.get(S.grab.slug).status)}` : '';
    lines.push(`${fit(`Move to: ${S.moving}█${to}${S.message ? `  (${S.message})` : ''}`, Math.max(0, W - hint.length))}${ESC}2m${fit(hint, Math.min(W, hint.length))}${ESC}0m`);
  }
  else if (S.confirm) lines.push(fit(confirmText(), W));
  else if (S.message) lines.push(fit(S.message, W));
  else lines.push(`${ESC}2m${fit(S.grab
    ? 'arrows carry  enter/space drop  esc cancel'
    : S.filter
      ? `filter "${S.filter}"  / change  esc clear  arrows move  space grab  enter view  e edit  d delete  q quit`
      : `arrows move  space grab  m move to  j jump to  enter view  / filter  f ${S.split ? 'full' : 'split'}  e edit  d delete  u release  c copy  n new  r reload  q quit`, W)}${ESC}0m`);

  out.write(`${ESC}H` + lines.slice(0, H).map(l => `${l}${ESC}K`).join('\r\n') + `${ESC}J`);
}

function draw() {
  if (!S.editing && process.stdin.isRaw) render();
}

// Tab title. Apple Terminal ignores the title stack (CSI 22/23 t), so it is
// reset with an empty title on quit; elsewhere the previous title is popped.
const TITLE = `Kanban — ${path.basename(REPO)}`;
const APPLE = process.env.TERM_PROGRAM === 'Apple_Terminal';

// OSC 1 is the tab title in Apple Terminal, OSC 2 the window title; OSC 0 sets both elsewhere.
function setTitle() {
  out.write(`\x1b]0;${TITLE}\x07\x1b]1;${TITLE}\x07\x1b]2;${TITLE}\x07`);
}

function restoreTitle() {
  out.write(APPLE ? '\x1b]1;\x07\x1b]2;\x07' : `${ESC}23;0t`);
}

function enterScreen() {
  // Mouse reporting on (SGR) so wheel/trackpad scrolls arrive as mouse events, which are dropped,
  // instead of arrow keys or scrollback.
  out.write(`${ESC}?1049h${ESC}?25l${ESC}?1000h${ESC}?1006h`);
  setTitle();
  process.stdin.setRawMode(true);
  process.stdin.resume();
}

function leaveScreen() {
  out.write(`${ESC}?1006l${ESC}?1000l${ESC}?25h${ESC}?1049l`);
  process.stdin.setRawMode(false);
}

// The selected ticket's full title to the clipboard.
function copyTitle() {
  const t = selected();
  if (!t) return;
  const r = spawnSync('pbcopy', { input: t.title });
  S.message = r.status === 0 ? 'title copied' : `copy: ${r.error ? r.error.message : `pbcopy exited ${r.status}`}`;
}

function editSelected() {
  const t = selected();
  if (!t) return;
  if (t.missing) { S.message = `${t.slug}: ${NOT_HERE}`; return; }
  const editor = process.env.VISUAL || process.env.EDITOR || 'vi';
  const FM = /^---\n[\s\S]*?\n---\n?/;
  const body = fs.readFileSync(t.file, 'utf8').replace(FM, '');
  const tmp = path.join(os.tmpdir(), `kanban-${process.pid}-${t.slug}.md`);
  fs.writeFileSync(tmp, body);
  S.editing = true;
  leaveScreen();
  process.stdin.pause();
  spawnSync(`${editor} "${tmp}"`, { stdio: 'inherit', shell: true });
  const edited = fs.readFileSync(tmp, 'utf8');
  fs.rmSync(tmp, { force: true });
  if (edited !== body) {
    // Re-read: front-matter may have changed on disk while editing.
    let fm = (fs.readFileSync(t.file, 'utf8').match(FM) || [''])[0];
    if (fm && !fm.endsWith('\n')) fm += '\n';
    fs.writeFileSync(t.file, fm + edited);
  }
  enterScreen();
  S.editing = false;
  keepView(tryRebuild);
  // The edit is committed and pushed, as a drop is.
  if (edited !== body) change(() => {});
}

// ---------- sync ----------

function git(...args) {
  return new Promise((resolve, reject) => {
    execFile('git', ['-C', WORKTREE, ...args], { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).trim().split('\n')[0]));
      else resolve(stdout.trim());
    });
  });
}

// Git operations run one at a time, in order.
let queue = Promise.resolve();
function enqueue(fn) {
  queue = queue.then(fn).catch(e => { S.message = `sync: ${e.message}`; draw(); });
  return queue;
}

let hasOrigin = null;
async function origin() {
  if (hasOrigin === null) hasOrigin = (await git('remote')).split('\n').includes('origin');
  return hasOrigin;
}

// The lists and the tickets, committed: `order` when only the lists changed, else `tickets`.
async function commitLists() {
  await git('add', '-A', 'lists', 'tickets', ...(fs.existsSync(CLAIMS) ? ['claims'] : []));
  try {
    await git('diff', '--cached', '--quiet');
    return false;
  } catch {
    const ticketsChanged = (await git('diff', '--cached', '--name-only', '--', 'tickets')) !== '';
    await git('commit', '-q', '-m', ticketsChanged ? 'tickets' : 'order');
    return true;
  }
}

// Paths with a conflict not yet resolved; the stash on top ('' for none); a list's cards at a ref.
const unmerged = async () => (await git('diff', '--name-only', '--diff-filter=U')).split('\n').filter(Boolean);
const stashTop = () => git('rev-parse', '-q', '--verify', 'refs/stash').catch(() => '');
const cardsAt = (ref) => git('show', ref).then(o => o.split('\n').map(l => l.trim()).filter(Boolean), () => []);

// A list as origin has it (theirs), with this board's edit to it since it was committed
// (was → mine) made again over it: the cards it took out stay out, and each it put in goes
// after the card it followed there, else at the top.
function mergeCards(was, mine, theirs) {
  const result = theirs.filter(c => !(was.includes(c) && !mine.includes(c)));
  mine.forEach((c, i) => {
    if (was.includes(c) || result.includes(c)) return;
    result.splice(i > 0 ? result.indexOf(mine[i - 1]) + 1 : 0, 0, c);
  });
  return result;
}

// A rebase's stash that came back conflicting: git says the rebase worked, leaves the paths
// unmerged and keeps the stash. Each list is merged card by card (mergeCards): a list's order
// is no text to merge. Any other path is taken as origin has it, its edit left in the stash,
// which is dropped once nothing is left in it. The paths whose edits are in the stash.
async function settle(stash) {
  const kept = [];
  for (const p of await unmerged()) {
    if (p.startsWith('lists/')) {
      const [was, mine, theirs] = await Promise.all([`${stash}^1:${p}`, `${stash}:${p}`, `HEAD:${p}`].map(cardsAt));
      fs.writeFileSync(path.join(WORKTREE, p), mergeCards(was, mine, theirs).map(c => `${c}\n`).join(''));
      await git('reset', '-q', '--', p);
    } else {
      await git('checkout', '-q', 'HEAD', '--', p).catch(() => git('rm', '-q', '-f', '--', p));
      kept.push(p);
    }
  }
  if (kept.length === 0) {
    const at = (await git('stash', 'list', '--format=%H')).split('\n').indexOf(stash);
    if (at >= 0) await git('stash', 'drop', '-q', `stash@{${at}}`);
  }
  return kept;
}

// What the last integrate settled and couldn't, said in place of its own message.
let syncNote = null;

// Fetch origin's branch and rebase onto it. True when HEAD moved. Anything not committed is
// carried over the rebase in a stash, and one that comes back conflicting is settled (settle).
// A tree left with paths unmerged is said, never rebased over.
async function integrate() {
  if (!(await origin())) return false;
  const stuck = await unmerged();
  if (stuck.length) throw new Error(`unmerged in .kanban: ${stuck.join(', ')}; resolve them`);
  try {
    await git('fetch', '-q', 'origin', BRANCH);
  } catch {
    return false; // branch not on origin yet; the next push creates it
  }
  const before = await git('rev-parse', 'HEAD');
  // Nothing new on origin: no rebase, which would reset lists/ under anyone writing it.
  if (await git('merge-base', '--is-ancestor', `origin/${BRANCH}`, 'HEAD').then(() => true, () => false)) return false;
  const stashed = await stashTop();
  let failed = false;
  try {
    await git('rebase', '-q', '--autostash', `origin/${BRANCH}`);
  } catch {
    await git('rebase', '--abort').catch(() => {});
    failed = true;
  }
  const top = await stashTop();
  const kept = top !== stashed ? await settle(top) : [];
  if (failed) throw new Error('order conflicts with origin; resolve in .kanban');
  if (kept.length) syncNote = `sync: origin's kept, this edit in git stash ${top.slice(0, 7)}: ${kept.join(', ')}`;
  return (await git('rev-parse', 'HEAD')) !== before;
}

// Called after the board writes lists/: reload if the rebase brought in
// another station's moves.
function absorb(moved) {
  if (!moved || S.editing) return; // the editor reloads on return
  keepView(tryRebuild);
}

// A change to the order: rebase onto origin, re-read lists/ (which also holds
// moves other sessions committed here), apply `apply` to those lists, then write,
// commit and push. The board's own lists are never written over newer ones.
function change(apply) {
  pending.push(apply);
  return enqueue(async () => {
    await integrate();
    // Write this change and those before it, each applied once, in order; the
    // ones after it are still waiting, so they go on the view but not to disk.
    keepView(() => {
      reload();
      const upTo = pending.indexOf(apply) + 1;
      pending.slice(0, upTo).forEach(p => p());
      writeOrder();
      pending.splice(0, upTo);
      pending.forEach(p => p());
    });
    const committed = await commitLists();
    if (await origin()) {
      const ahead = await git('rev-list', '--count', `origin/${BRANCH}..HEAD`).catch(() => '1');
      if (ahead !== '0') await git('push', '-q', '-u', 'origin', BRANCH);
    }
    if (committed) S.message = 'order pushed';
    if (syncNote) { S.message = syncNote; syncNote = null; }
    draw();
  });
}

const RELOAD_FAILED = 'board: not reloaded: ';
// Reloads, or leaves the board as it was and says why. Returns the unlisted
// slugs, or null when the read failed.
function tryRebuild() {
  try {
    return rebuild();
  } catch (e) {
    S.message = `${RELOAD_FAILED}${e.message.replace(/^board: /, '')}`;
    return null;
  }
}

// Something the board shows changed on disk: reload, keeping the cursor
// (and the quick-view, when its ticket still exists).
function refreshBoard() {
  if (S.editing || S.quitting) return; // the editor reloads on return
  const unlisted = keepView(tryRebuild);
  if (unlisted) {
    if (S.message.startsWith(RELOAD_FAILED)) S.message = '';
    if (S.peek && !S.tickets.has(S.peek.slug)) {
      const next = selected();
      S.peek = next ? { slug: next.slug, top: 0 } : null;
    }
    if (S.confirm && !S.tickets.has(S.confirm.slug)) S.confirm = null;
  }
  draw();
}

// Calls `fn` soon after any change to what the board shows: ticket files,
// the lists (written by hand, by another session, or by a rebase in .kanban)
// and the columns file. Changes close together make one call.
const SETTLE_MS = 50;
function onDiskChange(fn) {
  let timer = null;
  const soon = () => { clearTimeout(timer); timer = setTimeout(fn, SETTLE_MS); };
  const watchers = [TICKETS, ORDER_DIR, CLAIMS].map(dir => {
    fs.mkdirSync(dir, { recursive: true });
    return fs.watch(dir, soon);
  });
  // The folder, not the file: an editor's save replaces the file, which ends a watch on it.
  watchers.push(fs.watch(WORKTREE, (_, name) => { if (name === path.basename(COLUMNS_FILE)) soon(); }));
  return () => { clearTimeout(timer); watchers.forEach(w => w.close()); };
}

// --watch: the board printed at start and again on each change on disk,
// each print ending with a line `.`. Reads only: no git, no writes.
// A print only when the board changed. A watch can miss a change made in its first moments
// (FSEvents starts late on macOS), so the board is read once more just after it starts.
const RECHECK_MS = 250;
function watchBoard(filter) {
  let last = null;
  const show = () => {
    const unlisted = tryRebuild();
    const text = unlisted ? boardText(filter) : `${S.message}\n`;
    if (text === last) return;
    last = text;
    process.stdout.write(`${text}.\n`);
  };
  onDiskChange(show); // before the first print, so nothing after it is missed
  show();
  setTimeout(show, RECHECK_MS);
}

function poll() {
  if (S.grab || S.editing || S.prompt !== null || S.rejecting) return;
  enqueue(async () => {
    const moved = await integrate();
    absorb(moved);
    if (moved && !S.grab) { S.message = 'order synced from origin'; draw(); }
    if (syncNote) { S.message = syncNote; syncNote = null; draw(); }
  });
}

// Leaves the terminal as it was: the status line is erased once the sync
// finishes, and only a sync failure is left on screen.
async function quit() {
  if (S.quitting) return;
  S.quitting = true;
  if (S.grab) cancelGrab();
  leaveScreen();
  restoreTitle();
  out.write('syncing order…');
  await queue; // the changes still being written and pushed
  out.write(`\r${ESC}K`);
  if (S.message.startsWith('sync:')) console.log(S.message);
  process.exit(0);
}

// Any other exit (kill, closed window, crash) restores the screen too.
let restored = false;
function restoreTerminal() {
  if (restored || !process.stdin.isRaw) return;
  restored = true;
  S.quitting = true;
  leaveScreen();
  restoreTitle();
}
function exitRestoring() {
  for (const sig of ['SIGTERM', 'SIGHUP']) process.on(sig, () => { restoreTerminal(); process.exit(1); });
  process.on('uncaughtException', err => { restoreTerminal(); console.error(err); process.exit(1); });
  process.on('unhandledRejection', err => { restoreTerminal(); console.error(err); process.exit(1); });
}

function tokens(data) {
  const out = [];
  let i = 0;
  while (i < data.length) {
    const rest = data.slice(i);
    const mouse = rest.match(/^\x1b\[<[0-9;]*[Mm]/);
    if (mouse) { i += mouse[0].length; continue; }
    const csi = rest.match(/^\x1b\[[0-9;]*[A-Za-z~]/);
    const ss3 = rest.match(/^\x1bO[A-Za-z]/);
    const m = csi || ss3;
    if (m) { out.push(m[0]); i += m[0].length; }
    else { out.push(rest[0]); i += 1; }
  }
  return out;
}

const KEYS = {
  '\x1b[A': 'up', '\x1bOA': 'up',
  '\x1b[B': 'down', '\x1bOB': 'down',
  '\x1b[C': 'right', '\x1bOC': 'right',
  '\x1b[D': 'left', '\x1bOD': 'left',
  '\x1b[5~': 'pgup', '\x1b[6~': 'pgdn',
  '\x1b[H': 'home', '\x1b[1~': 'home', '\x1bOH': 'home', '[': 'home',
  '\x1b[F': 'end', '\x1b[4~': 'end', '\x1bOF': 'end', ']': 'end', '{': 'first', '}': 'last',
  ' ': 'space', '\r': 'enter', '\n': 'enter', '\x1b': 'esc', '\x03': 'quit', 'q': 'quit',
  'n': 'new', 'r': 'reload', 'e': 'edit', 'd': 'delete', 'u': 'release', 'c': 'copy', 'f': 'split', '/': 'filter', 'm': 'move', 'j': 'jump',
};

function onPromptKey(k) {
  if (k === '\r' || k === '\n') { const title = S.prompt; S.prompt = null; newTicket(title); }
  else if (k === '\x1b' || k === '\x03') S.prompt = null;
  else if (k === '\x7f' || k === '\b') S.prompt = [...S.prompt].slice(0, -1).join('');
  else if (k.length === 1 && k >= ' ') S.prompt += k;
}

// Typing narrows the board as it goes, and arrows still move. Space separates
// words; grabbing waits until typing ends. Enter or `/` keeps the filter, Esc clears it. The cursor stays on its ticket while that still matches.
function onFilterKey(k) {
  const key = KEYS[k];
  if (k.length > 1 && ['up', 'down', 'left', 'right'].includes(key)) {
    return moveCursor(...{ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[key]);
  }
  const t = selected();
  if (k === '\r' || k === '\n' || k === '/') S.filtering = false;
  else if (k === '\x1b' || k === '\x03') { S.filtering = false; S.filter = ''; }
  else if (k === '\x7f' || k === '\b') S.filter = [...S.filter].slice(0, -1).join('');
  else if (k.length === 1 && k >= ' ') S.filter += k;
  if (t && matches(t.slug)) focusSlug(t.slug);
  else if (!selected()) {
    // The cursor's column has no match: go to the nearest column that has one.
    const cols = boardColumns();
    const order = cols.map((_, i) => i).sort((a, b) => Math.abs(a - S.col) - Math.abs(b - S.col));
    const i = order.find(i => visible(cols[i].slug).length);
    if (i !== undefined) S.col = i;
  }
}

// Clears the filter, keeping the cursor on its ticket.
function clearFilter() {
  if (!S.filter) return;
  const t = selected();
  S.filter = '';
  if (t) focusSlug(t.slug);
}

function onPeekKey(key, page) {
  const walk = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[key];
  const step = { pgup: -page, pgdn: page, home: -1e9, end: 1e9 }[key];
  if (walk) {
    moveCursor(...walk, { skipEmpty: true });
    const t = selected();
    if (t && t.slug !== S.peek.slug) S.peek = { slug: t.slug, top: 0 };
  } else if (step) S.peek.top = Math.max(0, S.peek.top + step);
  else if (key === 'enter' || key === 'esc') S.peek = null;
  else if (key === 'edit') { S.peek = null; editSelected(); }
  else if (key === 'delete') S.confirm = { slug: S.peek.slug };
  else if (key === 'quit') quit();
}

function onKey(k) {
  if (S.prompt !== null) return onPromptKey(k);
  if (S.rejecting) return onRejectKey(k);
  if (S.filtering) return onFilterKey(k);
  S.message = '';
  if (S.moving !== null) return onMoveKey(k);
  if (S.jumping) return onJumpKey(k);
  if (S.confirm) {
    const { slug, action } = S.confirm;
    S.confirm = null;
    if (k === 'y' || k === 'Y') (action === 'release' ? releaseClaim : deleteTicket)(slug);
    return;
  }
  const key = KEYS[k];
  if (S.peek) return onPeekKey(key, Math.max(1, (out.rows || 24) - 5));
  const page = Math.max(1, layout().bodyH - 1);
  const step = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], pgup: [0, -page], pgdn: [0, page], home: [0, -1e9], end: [0, 1e9] }[key];
  if (step) return S.grab ? moveGrabbed(...step) : moveCursor(...step);
  // `{`/`}`: the leftmost and rightmost columns; a carried card, the rightmost it can be filed in.
  if (key === 'first' || key === 'last') {
    const cols = boardColumns();
    const filed = S.grab ? cols.filter(c => c.slug !== UNFILED) : cols;
    const to = key === 'first' ? 0 : filed.length - 1;
    if (to === S.col || to < 0) return;
    return S.grab ? moveGrabbed(0, 0, to) : moveCursor(0, 0, { to });
  }
  switch (key) {
    case 'space': return grabOrDrop();
    case 'esc': if (S.grab) cancelGrab(); else if (S.filter) clearFilter(); return;
    case 'filter': if (!S.grab) S.filtering = true; return;
    case 'move': if (!S.grab) startMove(); return;
    // A carried card goes with it, as `m` takes it: the drop is in the column typed.
    case 'jump': if (S.grab) S.moving = ''; else startJump(); return;
    case 'enter': if (S.grab) return grabOrDrop(); if (selected()) S.peek = { slug: selected().slug, top: 0 }; return;
    case 'edit': if (!S.grab) editSelected(); return;
    // After a y/n confirm, as in the ticket view.
    case 'delete': if (!S.grab && selected()) S.confirm = { slug: selected().slug }; return;
    // Release a claim: after a y/n confirm.
    case 'release': if (!S.grab && selected() && S.claims.has(selected().slug)) S.confirm = { slug: selected().slug, action: 'release' }; return;
    case 'copy': if (!S.grab) copyTitle(); return;
    case 'split': S.split = !S.split; return;
    case 'new': if (!S.grab) { clearFilter(); S.prompt = ''; } return;
    case 'reload': if (!S.grab) refreshBoard(); return;
    case 'quit': return quit();
  }
}

// ---------- print mode ----------

function boardText(filter) {
  const cols = boardColumns()
    .filter(c => !filter.length || filter.includes(c.slug));
  let out = '';
  for (const c of cols) {
    const m = members(c.slug);
    out += `## ${c.name} (${c.slug === UNFILED ? '' : `${c.slug}, `}${m.length})\n`;
    for (const s of m) out += `${claimTag(s)?.own ? '*' : '-'} ${S.tickets.get(s).title}  [${s}]${claimTag(s) ? ` [${claimTag(s).handle}]` : ''}${S.tickets.get(s).rejected ? ' !rejected' : ''}\n`;
    out += '\n';
  }
  return out;
}

function printBoard(filter) {
  process.stdout.write(boardText(filter));
}

// ---------- main ----------

// Imported (by the tests), the board is its model: keys in, lists out, no screen.
export { S, reload, onKey, enqueue, integrate, poll, onDiskChange, refreshBoard, selected, members, splitPane, boardColumns, claimTag, cardsOf, render, boardText };

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
const args = MAIN ? process.argv.slice(2) : [];
if (!MAIN) {
  // imported: nothing runs
} else if (args[0] === '--print') {
  if (!tryRebuild()) { console.error(S.message); process.exit(1); }
  printBoard(args.slice(1));
} else if (args[0] === '--watch') {
  watchBoard(args.slice(1));
} else {
  if (!tryRebuild()) { console.error(S.message); process.exit(1); }
  if (!fs.existsSync(path.join(WORKTREE, '.git'))) {
    console.error('board: no .kanban worktree. Set up with:\n  git fetch origin kanban\n  git worktree add .kanban kanban');
    process.exit(1);
  }
  if (!process.stdin.isTTY) {
    console.error('board: needs a terminal (or use --print [status...])');
    process.exit(1);
  }
  exitRestoring();
  if (!APPLE) out.write(`${ESC}22;0t`); // push the current title
  enterScreen();
  onDiskChange(refreshBoard);
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', data => {
    for (const k of tokens(data)) onKey(k);
    render();
  });
  out.on('resize', draw);
  setInterval(poll, POLL_MS);
  render();
  poll();
}
