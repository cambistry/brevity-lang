#!/usr/bin/env node
// Claims on the kanban branch (.kanban/claims/<slug>, kanban/station.mjs): which station works
// which ticket, so stations working the queue together never take the same one.
//
//   node kanban/claim.mjs next             claim the top Queued ticket no one claims; prints its slug
//   node kanban/claim.mjs claim <slug>     claim a ticket, moving it to the bottom of WIP (active)
//   node kanban/claim.mjs land <slug>      claim an Accepted ticket to land it: the one landing slot
//   node kanban/claim.mjs refresh <slug>   claim a ticket in Review to refresh it
//   node kanban/claim.mjs work             say what this station does next, in the work order
//   node kanban/claim.mjs touch <slug>     record activity on this station's claim
//   node kanban/claim.mjs release <slug>   remove this station's claim; a ticket in WIP to the top
//                                          of Queued, its assignment kept
//   node kanban/claim.mjs block <slug> [design|paused] [--drop]
//                                          a ticket blocked (`blocked:` in its front matter):
//                                          on the user's input (design, the default), or set
//                                          aside on purpose (paused); one in WIP set aside
//                                          (`setAside`)
//   node kanban/claim.mjs unblock <slug>   its `blocked:` cleared
//   node kanban/claim.mjs after <slug> <dep>… [--drop]
//                                          the tickets it comes after, added to its
//                                          `after:`; each landing clears its own slug;
//                                          one in WIP set aside (`setAside`)
//   node kanban/claim.mjs assign <slug> <station>|-
//                                          a ticket, in any column, assigned to a station
//                                          (`assigned:` in its front matter), by its name or
//                                          its handle; `-` clears it
//   node kanban/claim.mjs review <slug> [--commit <c>] [--answers <slug>…]
//                                          move a ticket to Review, its claim removed, and
//                                          each ticket it answers with it (kanban/review.mjs)
//   node kanban/claim.mjs landed <slug> --commit <c> [--answers <slug>…]
//                                          note an Accepted ticket's landing: <c>'s link in it,
//                                          its open rejection and each it answers' answered,
//                                          and each moved to Done
//   node kanban/claim.mjs dropped <slug>…
//                                          each ticket's branch deleted, its worktree, here
//                                          and on origin, and its `branch:` taken out
//   node kanban/claim.mjs accepted         move the Accepted tickets already on main to Done,
//                                          and print those to land
//   node kanban/claim.mjs children <slug> <child>…
//                                          the tickets that are its steps, added to its
//                                          `children:`
//   node kanban/claim.mjs list             print the claims
//
// WIP holds only the tickets being worked: a claim to work one is a process claim, and holds
// only in WIP. A ticket blocked or coming after others is set aside: to the top of Queued, its
// claim released, and it isn't claimed again (`claim` refuses it; `next` and `work` pass it
// by) until it waits on nothing. A ticket assigned to a station (`assigned:`) keeps it in every
// column until it's Accepted, and is that station's to claim: `claim` refuses it
// to any other, and `next` and `work` pass it by. Each station names itself in `stations`, one
// name a line, when it claims: the stations a ticket can be assigned to.
//
// A parent (`children: a, b`, its steps) is never claimed: its work is its children's. It follows
// them (settleChildren), in the commit of whatever moved one: into WIP when one is there, into
// Done when all are.
//
// A claim holds while its ticket is in Active (WIP), blocked or not; one to land it, in
// Accepted too; one to refresh it, in Review too. One left on a ticket anywhere else (moved there by hand or by a
// board) is void. A claim takes the place of a void one, and releases the rest in its commit.
// Landing and refresh claims left quiet TAKEOVER_MINUTES are taken over.
//
// Each pulls first and pushes after. A push refused because another station pushed first is
// undone, pulled and tried again; if by then another station holds the claim, it wins, and
// `claim` exits 2 (`next` goes on to the next ticket). The push decides every race.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stationName, isAgent, parseClaim, formatClaim, handles } from './station.mjs';
import { answerRejections } from './rejections.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const WORKTREE = process.env.KANBAN_WORKTREE || path.join(REPO, '.kanban');
// The checkout whose `.worktrees/<slug>` hold the tickets' branches (a test's stand-in).
const CHECKOUT = process.env.KANBAN_REPO || REPO;
const CLAIMS = path.join(WORKTREE, 'claims');
const LISTS = path.join(WORKTREE, 'lists');
const TICKETS = path.join(WORKTREE, 'tickets');
const STATIONS = path.join(WORKTREE, 'stations');
// Why a ticket isn't moving, in its front matter, beside its column: `blocked: design` (it needs
// the user's input) or `blocked: paused` (set aside on purpose), and `after: a, b` (the
// tickets it waits on landing). Its body says what it waits for.
const BLOCK_REASONS = ['design', 'paused'];
const ticketFile = (slug) => path.join(TICKETS, `${slug}.md`);
// A ticket's front matter, key by key; {} when it has none.
function frontOf(text) {
  if (!text.startsWith('---\n') || !text.includes('\n---\n', 3)) return {};
  const end = text.indexOf('\n---\n', 3);
  const front = {};
  for (const l of text.slice(4, end).split('\n')) {
    const at = l.indexOf(': ');
    if (at > 0) front[l.slice(0, at)] = l.slice(at + 2).trim();
  }
  return front;
}
const frontOfSlug = (slug) => (fs.existsSync(ticketFile(slug)) ? frontOf(fs.readFileSync(ticketFile(slug), 'utf8')) : {});
// A ticket's text with `key: value` in its front matter, in place of any it held; with no value,
// the key gone, and the front matter with it when nothing is left; but `children` emptied stays, as
// `children:`, a parent with none.
function withFront(text, key, value) {
  const fenced = text.startsWith('---\n') && text.includes('\n---\n', 3);
  const end = fenced ? text.indexOf('\n---\n', 3) : -1;
  const held = fenced ? text.slice(4, end).split('\n').filter(l => l !== '' && !l.startsWith(`${key}:`)) : [];
  const lines = key === 'children' && value === '' ? [...held, 'children:'] : value == null || value === '' ? held : [...held, `${key}: ${value}`];
  const body = fenced ? text.slice(end + 5) : text;
  return lines.length ? `---\n${lines.join('\n')}\n---\n${body}` : body;
}
const afterOf = (front) => (front.after ?? '').split(',').map(d => d.trim()).filter(Boolean);
const childrenOf = (front) => (front.children ?? '').split(',').map(d => d.trim()).filter(Boolean);
// The station a ticket is assigned to, or null.
const assignedOf = (slug) => frontOfSlug(slug).assigned || null;
// Whether a ticket is assigned to a station other than `station`.
const assignedElsewhere = (slug, station) => { const a = assignedOf(slug); return !!a && a !== station; };
// The stations named in `stations`.
const namedStations = () => (fs.existsSync(STATIONS) ? fs.readFileSync(STATIONS, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : []);
// `station` named in `stations`, if it isn't: the path to commit, or none.
function register(station) {
  const named = namedStations();
  if (named.includes(station)) return [];
  fs.writeFileSync(STATIONS, [...named, station].map(n => `${n}\n`).join(''));
  return ['stations'];
}
// Whether a ticket waits: blocked, or on a ticket not yet landed.
const waits = (slug) => !!whyWaits(slug);
// Why a ticket waits, as a refusal says it; null when it doesn't.
const whyWaits = (slug) => {
  const f = frontOfSlug(slug);
  const after = afterOf(f);
  if (f.blocked) return `is blocked (${f.blocked})`;
  if (after.length) return `comes after ${after.join(', ')}`;
  return childrenOf(f).length ? `has children (${childrenOf(f).join(', ')}): its work is theirs` : null;
};
// `key` set to `value` (cleared with none) in each of `slugs`' tickets; each file it changes is
// added to `touched`.
function setFront(slugs, key, value, touched) {
  for (const s of slugs) {
    const file = ticketFile(s);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const next = withFront(text, key, value);
    if (next !== text) { fs.writeFileSync(file, next); touched.add(`tickets/${s}.md`); }
  }
}
// `landed` cleared from every ticket's `after`, the rest of each kept; each file it
// changes is added to `touched`.
function clearAfter(landed, touched) {
  if (!fs.existsSync(TICKETS)) return;
  for (const f of fs.readdirSync(TICKETS).filter(n => n.endsWith('.md'))) {
    const s = f.slice(0, -3);
    const after = afterOf(frontOfSlug(s));
    if (after.some(d => landed.includes(d))) setFront([s], 'after', after.filter(d => !landed.includes(d)).join(', '), touched);
  }
}
// The list Won't Do is.
const WONT_DO = 'nope';
// The board's parents following their children, as the bv board's (kanban/bv/model/board.bv,
// `settle_parents!`), over a board's worktree: one function of its state, run until nothing
// changes. A child in Won't Do is out of its parent's `children`. A parent with a child in WIP
// goes to the bottom of WIP, from any list but Won't Do (or none), unclaimed; one whose children
// are all in Done (a slug with no ticket never is) goes to the top of Done, done as a landed ticket
// is: its `blocked` and `assigned` cleared, its slug out of every `after`. A parent already in WIP
// keeps its place. Returns the paths it changed, relative to the worktree.
export function settleChildren(wt = WORKTREE) {
  const lists = path.join(wt, 'lists');
  const tickets = path.join(wt, 'tickets');
  const touched = new Set();
  if (!fs.existsSync(tickets) || !fs.existsSync(lists)) return [];
  const statuses = () => fs.readdirSync(lists).filter(f => !f.startsWith('.'));
  const read = (status) => fs.readFileSync(path.join(lists, status), 'utf8').split('\n').map(l => l.trim()).filter(Boolean);
  const write = (status, slugs) => { fs.writeFileSync(path.join(lists, status), slugs.map(x => `${x}\n`).join('')); touched.add(`lists/${status}`); };
  const file = (slug) => path.join(tickets, `${slug}.md`);
  const edit = (slug, key, value) => {
    const text = fs.readFileSync(file(slug), 'utf8');
    const next = withFront(text, key, value);
    if (next !== text) { fs.writeFileSync(file(slug), next); touched.add(`tickets/${slug}.md`); }
  };
  const move = (slug, to, top) => {
    for (const status of statuses()) { const l = read(status); if (l.includes(slug)) write(status, l.filter(x => x !== slug)); }
    const l = fs.existsSync(path.join(lists, to)) ? read(to) : [];
    write(to, top ? [slug, ...l] : [...l, slug]);
  };
  for (let pass = 0; pass < 1000; pass++) {
    const st = new Map();
    for (const status of statuses()) for (const x of read(status)) if (!st.has(x)) st.set(x, status);
    const fronts = fs.readdirSync(tickets).filter(n => n.endsWith('.md')).map(n => [n.slice(0, -3), frontOf(fs.readFileSync(path.join(tickets, n), 'utf8'))]);
    let moved = false;
    for (const [p, front] of fronts) {
      const all = childrenOf(front);
      if (!all.length || st.get(p) === WONT_DO) continue;
      const kids = all.filter(k => st.get(k) !== WONT_DO);
      if (kids.length < all.length) edit(p, 'children', kids.join(', '));
      if (!kids.length) continue;
      if (kids.some(k => st.get(k) === 'active') && st.get(p) !== 'active') move(p, 'active', false);
      else if (kids.every(k => st.get(k) === 'done') && st.get(p) !== 'done') {
        move(p, 'done', true);
        edit(p, 'blocked', null);
        edit(p, 'assigned', null);
        for (const [o, of] of fronts) if (afterOf(of).includes(p)) edit(o, 'after', afterOf(of).filter(d => d !== p).join(', '));
      } else continue;
      moved = true;
      break;
    }
    if (!moved) return [...touched];
  }
  throw new Error('kanban: the parents never settled; is a ticket its own descendant?');
}

const BRANCH = 'kanban';
const TRIES = 5;
// What another writer holding the worktree for a moment looks like, and the waits before
// each try again.
const TRANSIENT = /index\.lock|cannot lock ref|Cannot rebase onto multiple branches|unable to update local ref/i;
const RETRY_WAITS_MS = [250, 500, 1000, 2000];

// The git a board's worktree takes: this repository's \`.kanban\`, or another's (\`land()\` is
// given its repository).
function on(wt) {
  // A git step that meets another writer for a moment (git's index lock, a ref being
  // updated, a board fetching at the same time) is tried again, a little later each time.
  const git = (...args) => {
    for (let i = 0; ; i++) {
      try {
        return execFileSync('git', ['-C', wt, ...args], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).toString().trim();
      } catch (e) {
        if (i >= RETRY_WAITS_MS.length || !TRANSIENT.test(`${e.stderr ?? ''}${e.message}`)) throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RETRY_WAITS_MS[i]);
      }
    }
  };
  const tryGit = (...args) => { try { git(...args); return true; } catch { return false; } };
  const hasOrigin = () => git('remote').split('\n').includes('origin');
  const pull = () => {
    if (!hasOrigin()) return;
    if (!tryGit('pull', '-q', '--rebase', 'origin', BRANCH)) {
      tryGit('rebase', '--abort');
      throw new Error('kanban: pull failed; resolve in .kanban');
    }
  };
  // Commits \`paths\` with \`message\` and pushes. A push refused is undone (the commit dropped,
  // its files back as committed) and false is returned, to try again after a pull.
  const commitAndPush = (message, paths) => {
    git('add', '-A', '--', ...paths);
    if (tryGit('diff', '--cached', '--quiet')) return true;
    git('commit', '-q', '-m', message);
    if (!hasOrigin() || tryGit('push', '-q', 'origin', BRANCH)) return true;
    git('reset', '-q', '--keep', 'HEAD~1');
    git('checkout', '-q', 'HEAD', '--', ...paths.filter(p => tryGit('cat-file', '-e', `HEAD:${p}`)));
    for (const p of paths) if (!tryGit('cat-file', '-e', `HEAD:${p}`)) fs.rmSync(path.join(wt, p), { recursive: true, force: true });
    return false;
  };
  return { git, tryGit, hasOrigin, pull, commitAndPush };
}
const { git, tryGit, hasOrigin, pull, commitAndPush } = on(WORKTREE);

const me = () => stationName({ cwd: REPO });
const claimOf = (slug) => {
  const file = path.join(CLAIMS, slug);
  return fs.existsSync(file) ? parseClaim(fs.readFileSync(file, 'utf8')) : null;
};
const readList = (status) => {
  const file = path.join(LISTS, status);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : [];
};
const writeList = (status, slugs) => fs.writeFileSync(path.join(LISTS, status), slugs.map(s => `${s}\n`).join(''));
// Where a claim holds: any, while its ticket is in Active, flagged blocked or not; one to land it
// (`work: land`), in Accepted too; one to refresh it (`work: refresh`), in Review too. Anywhere
// else it is void.
const HOLDING = ['active'];
const WORK_IN = { land: 'accepted', refresh: 'review' };
const holdsIn = (c, status) => HOLDING.includes(status) || (!!c.work && WORK_IN[c.work] === status);
// A landing or refresh claim with no activity for this long may be taken over by another station.
export const TAKEOVER_MINUTES = 30;
const quiet = (c) => !(Date.now() - Date.parse(c.last) < TAKEOVER_MINUTES * 60000);

// The claims and lists of a board's worktree (\`.kanban\`, or another repository's for \`land()\`).
function board(wt) {
  const claims = path.join(wt, 'claims');
  const lists = path.join(wt, 'lists');
  const readList = (status) => {
    const file = path.join(lists, status);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : [];
  };
  const claimOf = (slug) => {
    const file = path.join(claims, slug);
    return fs.existsSync(file) ? parseClaim(fs.readFileSync(file, 'utf8')) : null;
  };
  // Each ticket's list.
  const statuses = () => {
    const m = new Map();
    for (const status of fs.existsSync(lists) ? fs.readdirSync(lists).filter(f => !f.startsWith('.')) : []) for (const s of readList(status)) m.set(s, status);
    return m;
  };
  // `slug`'s claim, when it holds.
  const heldOf = (slug, st = statuses()) => {
    const c = claimOf(slug);
    return c && holdsIn(c, st.get(slug)) ? c : null;
  };
  // The claims that don't hold.
  const voidClaims = (st = statuses()) => fs.existsSync(claims) ? fs.readdirSync(claims).filter(f => !f.startsWith('.') && !heldOf(f, st)) : [];
  const writeList = (status, slugs) => fs.writeFileSync(path.join(lists, status), slugs.map(s => `${s}\n`).join(''));
  return { ...on(wt), claims, readList, writeList, claimOf, statuses, heldOf, voidClaims };
}
const { heldOf, voidClaims } = board(WORKTREE);

// Claims `slug` for this station: { ok: true }, or { ok: false, by } when another holds it.
export function claim(slug) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    if (!fs.existsSync(path.join(WORKTREE, 'tickets', `${slug}.md`))) throw new Error(`kanban: no ticket ${slug}`);
    const held = heldOf(slug);
    if (held && held.station !== me()) return { ok: false, by: held.station };
    if (assignedElsewhere(slug, me())) return { ok: false, assigned: assignedOf(slug) };
    if (waits(slug)) return { ok: false, waits: whyWaits(slug) };
    const now = new Date().toISOString();
    const voided = voidClaims().filter(s => s !== slug);
    for (const s of voided) fs.rmSync(path.join(CLAIMS, s));
    fs.mkdirSync(CLAIMS, { recursive: true });
    fs.writeFileSync(path.join(CLAIMS, slug), formatClaim({ station: me(), agent: isAgent(), since: held?.since || now, last: now }));
    // To the bottom of Active, out of whichever list held it.
    const touched = [];
    for (const status of fs.readdirSync(LISTS).filter(f => !f.startsWith('.'))) {
      const list = readList(status);
      if (list.includes(slug) && status !== 'active') { writeList(status, list.filter(s => s !== slug)); touched.push(`lists/${status}`); }
    }
    const active = readList('active');
    if (!active.includes(slug)) writeList('active', [...active, slug]);
    const named = register(me());
    const followed = settleChildren();
    const message = voided.length ? `claim: ${slug}; release ${voided.join(' ')}` : `claim: ${slug}`;
    if (commitAndPush(message, [`claims/${slug}`, 'lists/active', ...touched, ...voided.map(s => `claims/${s}`), ...named, ...followed])) return { ok: true };
  }
  throw new Error(`kanban: could not push the claim on ${slug} after ${TRIES} tries`);
}

// Claims the top Queued ticket no station claims nor is assigned to another, and returns its
// slug (null when none).
export function next() {
  pull();
  for (const slug of readList('queued')) {
    if (heldOf(slug) || assignedElsewhere(slug, me()) || waits(slug)) continue;
    if (claim(slug).ok) return slug;
  }
  return null;
}

// Records activity on this station's claim of `slug`.
export function touch(slug, { board: wt = WORKTREE } = {}) {
  if (!fs.existsSync(wt)) return;
  const b = board(wt);
  const mine = stationName({ cwd: wt });
  for (let i = 0; i < TRIES; i++) {
    b.pull();
    const held = b.claimOf(slug);
    if (!held || held.station !== mine) throw new Error(`kanban: ${slug} isn't claimed by ${mine}`);
    fs.writeFileSync(path.join(b.claims, slug), formatClaim({ ...held, last: new Date().toISOString() }));
    if (b.commitAndPush(`claim: touch ${slug}`, [`claims/${slug}`])) return;
  }
  throw new Error(`kanban: could not push activity on ${slug} after ${TRIES} tries`);
}

// Removes this station's claim on `slug`. A claim is its ticket's being in WIP: one there goes
// back to the top of Queued (as `setAside` puts one), its assignment kept. One elsewhere (a
// refresh's, in Review) stays where it is.
export function release(slug, { board: wt = WORKTREE } = {}) {
  if (!fs.existsSync(wt)) return;
  const b = board(wt);
  const mine = stationName({ cwd: wt });
  for (let i = 0; i < TRIES; i++) {
    b.pull();
    const held = b.claimOf(slug);
    const inWip = b.readList('active').includes(slug);
    if (!held && !inWip) return;
    if (held && held.station !== mine) throw new Error(`kanban: ${slug} is claimed by ${held.station}, not ${mine}`);
    const touched = [];
    if (held) { fs.rmSync(path.join(b.claims, slug)); touched.push(`claims/${slug}`); }
    if (inWip) {
      b.writeList('active', b.readList('active').filter(s => s !== slug));
      b.writeList('queued', [slug, ...b.readList('queued').filter(s => s !== slug)]);
      touched.push('lists/active', 'lists/queued');
    }
    if (b.commitAndPush(`claim: release ${slug}`, [...touched, ...settleChildren(wt)])) return;
  }
  throw new Error(`kanban: could not push the release of ${slug} after ${TRIES} tries`);
}

// Claims `slug` for this station to land it (`work` 'land', an Accepted ticket, kanban/land.mjs)
// or refresh it ('refresh', one in Review, kanban/refresh.mjs), its list unchanged: { ok: true,
// resumed } (resumed: this station held it already), or { ok: false, by, ticket } when another
// station holds it (landing: true when it holds the landing slot and the claim is to refresh).
// One station lands at a time: a landing claim on any Accepted ticket holds the one landing
// slot. A landing moves main, so every ticket in Review is behind it again: a landing claim drops
// every refresh claim, any station's, and none is taken while one holds. A refresh claim is
// otherwise the ticket's alone. A rival claim quiet TAKEOVER_MINUTES is taken over, removed in the
// same commit, as are void claims. No board (a repository without .kanban), no claim.
//
// A push that went isn't trusted: origin's board is fetched and read back (verified), and the
// claim holds only as it is there. Not there as pushed (a board app wrote older claims over it),
// it's tried again from a pull. Two stations' landing claims pushed at once both stand there: the
// one claimed first (its `since`, then its station's name) lands, and the other gives way, its own
// claim removed.
export function take(slug, work, { board: wt = WORKTREE, log = () => {} } = {}) {
  if (!fs.existsSync(wt)) return { ok: true, resumed: false };
  const b = board(wt);
  const mine = stationName({ cwd: wt });
  let pushed = false;
  for (let i = 0; i < TRIES; i++) {
    b.pull();
    const st = b.statuses();
    if (st.get(slug) !== WORK_IN[work]) throw new Error(`kanban: ${slug} is in ${st.get(slug) ?? 'no list'}, not ${WORK_IN[work]}`);
    const landing = b.readList('accepted').map(s => [s, b.heldOf(s, st)]).filter(([, c]) => c?.work === 'land');
    const rivals = (work === 'land' ? landing : [[slug, b.heldOf(slug, st)]]).filter(([, c]) => c && c.work === work && c.station !== mine);
    const own = b.heldOf(slug, st);
    const ahead = own?.station === mine && own.work === work && !quiet(own) ? own : null;
    const live = rivals.find(([, c]) => !quiet(c) && (!ahead || before(c, ahead)));
    if (live) {
      if (pushed && ahead) {
        fs.rmSync(path.join(b.claims, slug));
        b.commitAndPush(`${work}: ${slug}; give way to ${live[1].station}`, [`claims/${slug}`]);
      }
      return { ok: false, by: live[1].station, ticket: live[0] };
    }
    const lands = work === 'refresh' && landing.find(([, c]) => !quiet(c));
    if (lands) return { ok: false, by: lands[1].station, ticket: lands[0], landing: true };
    const out = rivals.map(([s, c]) => { log(`taking over ${s} from ${c.station}, quiet since ${c.last}`); return s; });
    const voided = b.voidClaims(st).filter(s => s !== slug);
    const dropped = work === 'land' ? b.readList('review').filter(s => b.heldOf(s, st)?.work === 'refresh') : [];
    for (const s of dropped) log(`dropping ${b.claimOf(s).station}'s refresh of ${s}`);
    for (const s of [...out, ...voided, ...dropped]) fs.rmSync(path.join(b.claims, s));
    const held = b.claimOf(slug);
    const now = new Date().toISOString();
    fs.mkdirSync(b.claims, { recursive: true });
    fs.writeFileSync(path.join(b.claims, slug), formatClaim({ station: mine, agent: isAgent(), work, since: held?.station === mine && held.work === work ? held.since : now, last: now }));
    const message = `${work}: ${slug}${out.length ? `; take over ${out.join(' ')}` : ''}${voided.length ? `; release ${voided.join(' ')}` : ''}${dropped.length ? `; drop the refresh of ${dropped.join(' ')}` : ''}`;
    const resumed = held?.station === mine && held.work === work;
    if (!b.commitAndPush(message, [`claims/${slug}`, ...[...out, ...voided, ...dropped].map(s => `claims/${s}`)])) continue;
    pushed = true;
    if (verified(b, slug, work, mine)) return { ok: true, resumed };
    log(`${slug}: the ${work} claim isn't on origin as pushed; trying again`);
  }
  throw new Error(`kanban: could not push the ${work} claim on ${slug} after ${TRIES} tries`);
}

// A claim claimed before another: its `since` first, then its station's name.
const before = (a, c) => a.since < c.since || (a.since === c.since && a.station < c.station);

// Whether origin's board, fetched, holds this station's `work` claim on `slug`, in the list
// that work holds in; and, to land, no other live landing claim there claimed before it.
function verified(b, slug, work, mine) {
  if (!b.hasOrigin()) return true;
  if (!b.tryGit('fetch', '-q', 'origin', BRANCH)) return false;
  const at = (p) => { try { return b.git('show', `refs/remotes/origin/${BRANCH}:${p}`); } catch { return null; } };
  const claimAt = (s) => { const t = at(`claims/${s}`); return t === null ? null : parseClaim(t); };
  const listAt = (status) => (at(`lists/${status}`) ?? '').split('\n').map(l => l.trim()).filter(Boolean);
  const c = claimAt(slug);
  if (!c || c.station !== mine || c.work !== work || !listAt(WORK_IN[work]).includes(slug)) return false;
  if (work !== 'land') return true;
  return !listAt('accepted').some(s => {
    const o = s === slug ? null : claimAt(s);
    return o && o.work === 'land' && o.station !== mine && !quiet(o) && before(o, c);
  });
}

// Whether this station still holds its `work` claim on `slug`, as origin has the board: a
// refresh checks it between its steps, since a landing claim drops it.
export function holds(slug, work, { board: wt = WORKTREE } = {}) {
  if (!fs.existsSync(wt)) return true;
  const b = board(wt);
  b.pull();
  const c = b.heldOf(slug);
  return !!c && c.station === stationName({ cwd: wt }) && c.work === work;
}

// The tickets in Review whose branch on origin doesn't hold origin's main: those to refresh.
function behindMain() {
  if (!hasOrigin()) return [];
  tryGit('fetch', '-q', '--prune', 'origin');
  if (!tryGit('rev-parse', '--verify', '-q', 'refs/remotes/origin/main')) return [];
  return readList('review').filter(s => tryGit('rev-parse', '--verify', '-q', `refs/remotes/origin/t/${s}`)
    && !tryGit('merge-base', '--is-ancestor', 'refs/remotes/origin/main', `refs/remotes/origin/t/${s}`));
}

// What this station does next, in the work order (.claude/commands/work.md), one line each:
//   land <slug>      the top Accepted ticket, the landing slot free or this station's
//   resume <slug>    this station's ticket in Active neither blocked nor coming after another
//   unblock <slug>   this station's tickets in Active blocked or coming after others: each to check for
//                    its blocker resolved
//   queued <slug>    the top Queued ticket no station claims that waits on nothing
//   refresh <slug>   the first ticket in Review behind main that no other station refreshes
// Land or resume alone; otherwise the unblock lines, then queued; refresh only when there's none
// of those. No refresh while a ticket is Accepted: its landing moves main, and every ticket in
// Review is behind it again. Nothing at all: no work.
export function work() {
  const landable = accepted();
  const b = board(WORKTREE);
  const st = b.statuses();
  const mine = me();
  const slot = landable.map(s => [s, b.heldOf(s, st)]).find(([, c]) => c?.work === 'land' && !quiet(c));
  if (slot ? slot[1].station === mine : landable.length) return [`land ${slot ? slot[0] : landable[0]}`];
  const own = (status) => readList(status).filter(s => b.heldOf(s, st)?.station === mine);
  const active = own('active');
  const working = active.find(s => !waits(s));
  if (working) return [`resume ${working}`];
  const lines = active.filter(waits).map(s => `unblock ${s}`);
  const queued = readList('queued').find(s => !b.heldOf(s, st) && !assignedElsewhere(s, mine) && !waits(s));
  if (queued) lines.push(`queued ${queued}`);
  if (lines.length) return lines;
  const behind = !landable.length && behindMain().find(s => {
    const c = b.heldOf(s, st);
    return !c || c.station === mine || quiet(c);
  });
  return behind ? [`refresh ${behind}`] : [];
}

// The repository's page on github.com, its owner and repository those of `origin` as configured
// (not as \`insteadOf\` rewrites it); null when origin isn't on github.com.
const repoUrl = () => {
  const url = tryGit('config', '--get', 'remote.origin.url') ? git('config', '--get', 'remote.origin.url') : '';
  const m = url.match(/github\.com[:/]([^/]+)\/([^/]+?)(\.git)?\/?$/);
  return m ? `https://github.com/${m[1]}/${m[2]}` : null;
};

// A commit's page on github.com; null when origin isn't on github.com.
const commitUrl = (commit) => {
  const repo = repoUrl();
  if (!repo) return null;
  const sha = tryGit('rev-parse', '--verify', '-q', `${commit}^{commit}`) ? git('rev-parse', `${commit}^{commit}`) : commit;
  return `${repo}/commit/${sha}`;
};

// A ticket's text with \`commit: <url>\` in its front matter, in place of any it held.
const withCommit = (text, url) => withFront(text, 'commit', url);

// A ticket's text with \`branch: t/<slug>\` in its front matter, its branch on origin, in place
// of any it held; a \`commit:\` comparing a branch with main goes with it.
const withBranch = (text, slug) => {
  const commit = frontOf(text).commit ?? '';
  const held = commit.includes('/compare/') ? withFront(text, 'commit', null) : text;
  return withFront(held, 'branch', `t/${slug}`);
};

// The landing's `commit` noted in each of `slugs`' tickets: its link in the front matter, the
// newest landing's, and the open rejection answered by it, as `<commit> (<slug>)`
// (notes/rejection-comments-2026-12-02.md). Each file it changes is added to `touched`.
function noteCommit(slugs, slug, commit, touched) {
  const url = commitUrl(commit);
  for (const s of slugs) {
    const file = path.join(TICKETS, `${s}.md`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const landed = withFront(url ? withCommit(text, url) : text, 'branch', null);
    const answered = answerRejections(landed, `${commit} (${slug})`);
    if (answered !== text) { fs.writeFileSync(file, answered); touched.add(`tickets/${s}.md`); }
  }
}

// `slug`'s branch, `branch: t/<slug>`, in the front matter of each of `slugs`' tickets, in place
// of any it held, when origin has it: until a landing replaces it (noteCommit) or the branch
// goes. A ticket with no branch of its own (a child, its work on its parent's) gets none. Each
// file it changes is added to `touched`.
function noteBranch(slugs, slug, touched) {
  if (!hasOrigin() || !git('ls-remote', '--heads', 'origin', `refs/heads/t/${slug}`)) return;
  for (const s of slugs) {
    const file = path.join(TICKETS, `${s}.md`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const linked = withBranch(text, slug);
    if (linked !== text) { fs.writeFileSync(file, linked); touched.add(`tickets/${s}.md`); }
  }
}

// A ticket ready for review (kanban/review.mjs): to the bottom of Review, out of whichever list
// held it, its claim removed, and each rejected ticket it `answers` moved back to Review with it.
// Each links the ticket's branch (noteBranch); with a `commit` (one landed already), that commit
// instead (noteCommit).
// A ticket blocked for `reason` (BLOCK_REASONS), or unblocked with none: `blocked:` in its
// front matter. A claimed one stays in WIP, claimed.
export function setBlocked(slug, reason, { drop = false } = {}) {
  if (reason != null && !BLOCK_REASONS.includes(reason)) throw new Error(`kanban: a ticket is blocked for ${BLOCK_REASONS.join(' or ')}, not '${reason}'`);
  pull();
  if (!fs.existsSync(ticketFile(slug))) throw new Error(`kanban: ${slug} has no ticket`);
  const parked = reason ? park(slug, { drop }) : null;
  for (let i = 0; i < TRIES; i++) {
    pull();
    const touched = new Set();
    setFront([slug], 'blocked', reason, touched);
    noteParked(parked, slug, touched);
    if (reason) setAside(slug, touched);
    for (const p of settleChildren()) touched.add(p);
    if (!touched.size) return;
    if (commitAndPush(`${reason ? `blocked (${reason})` : 'unblocked'}: ${slug}`, [...touched])) return;
  }
  throw new Error(`kanban: could not push ${slug}'s blocked field after ${TRIES} tries`);
}

// A ticket in WIP set aside, as one that waits is: to the top of Queued, its claim released.
// Each path it changes is added to `touched`.
function setAside(slug, touched) {
  if (!readList('active').includes(slug)) return;
  writeList('active', readList('active').filter(s => s !== slug));
  writeList('queued', [slug, ...readList('queued').filter(s => s !== slug)]);
  touched.add('lists/active').add('lists/queued');
  if (fs.existsSync(path.join(CLAIMS, slug))) { fs.rmSync(path.join(CLAIMS, slug)); touched.add(`claims/${slug}`); }
}

// A ticket in WIP's branch, set aside with it, when this station works it in
// `.worktrees/<slug>`: with commits on it beyond `main`, pushed to origin and the worktree
// kept ('kept': its \`branch:\` goes in the ticket); with none, or `drop`, the worktree and
// branch removed, here and on origin ('dropped': its \`branch:\` goes). Uncommitted work in the
// worktree stops it.
function park(slug, { drop = false } = {}) {
  if (!readList('active').includes(slug)) return false;
  const wt = path.join(CHECKOUT, '.worktrees', slug);
  const branch = `t/${slug}`;
  const local = (...args) => execFileSync('git', ['-C', CHECKOUT, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  const has = (...args) => { try { local(...args); return true; } catch { return false; } };
  if (!has('rev-parse', '--verify', '-q', `refs/heads/${branch}`)) return false;
  if (fs.existsSync(wt)) {
    const dirty = execFileSync('git', ['-C', wt, 'status', '--porcelain'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
    if (dirty) throw new Error(`kanban: ${slug}'s worktree has work not committed; commit it (WIP: ${slug}) or discard it first`);
  }
  const ahead = Number(local('rev-list', '--count', `main..${branch}`));
  const origin = local('remote').split('\n').includes('origin');
  if (ahead > 0 && !drop) {
    // A branch resumed from origin and rebased onto main (work.md) doesn't fast-forward origin's:
    // the push replaces it, but only what this station last saw there (as kanban/branch.mjs's).
    if (origin) local('push', '-q', '-u', '--force-with-lease', 'origin', branch);
    return 'kept';
  }
  removeBranch(slug);
  return 'dropped';
}

// A ticket's branch, t/<slug>, gone: its worktree, the branch here and on origin, as each is.
// Uncommitted work in the worktree stops it.
function removeBranch(slug) {
  const wt = path.join(CHECKOUT, '.worktrees', slug);
  const branch = `t/${slug}`;
  const local = (...args) => execFileSync('git', ['-C', CHECKOUT, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  const has = (...args) => { try { local(...args); return true; } catch { return false; } };
  if (fs.existsSync(wt)) {
    const dirty = execFileSync('git', ['-C', wt, 'status', '--porcelain'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
    if (dirty) throw new Error(`kanban: ${slug}'s worktree has work not committed; commit it or discard it first`);
    local('worktree', 'remove', '--force', wt);
  }
  if (has('rev-parse', '--verify', '-q', `refs/heads/${branch}`)) local('branch', '-q', '-D', branch);
  has('config', '--remove-section', `branch.${branch}`);
  const origin = local('remote').split('\n').includes('origin');
  if (origin && local('ls-remote', '--heads', 'origin', `refs/heads/${branch}`)) local('push', '-q', 'origin', '--delete', branch);
}

// Each of \`slugs\`' branches deleted (removeBranch), and its \`branch:\` taken out of its front matter
// in the same push: a ticket set to Won't Do; a branch drawn on by a ticket that has landed
// (.claude/commands/work.md).
export function dropped(slugs) {
  for (const s of slugs) removeBranch(s);
  for (let i = 0; i < TRIES; i++) {
    pull();
    const touched = new Set();
    setFront(slugs, 'branch', null, touched);
    if (!touched.size || commitAndPush(`dropped: ${slugs.join(' ')}`, [...touched])) return;
  }
  throw new Error(`kanban: could not push ${slugs.join(' ')}'s dropped branches after ${TRIES} tries`);
}

// The ticket's branch as \`park\` left it, in its front matter: kept, \`branch:\`; dropped, none.
function noteParked(parked, slug, touched) {
  if (parked === 'kept') noteBranch([slug], slug, touched);
  if (parked === 'dropped') setFront([slug], 'branch', null, touched);
}

// Work on \`slug\` begun on this station: its branch, t/<slug>, in \`.worktrees/<slug>\` of the
// checkout (as it is; else made from origin's, another station's; else from \`main\`), its
// \`node_modules\` linked, pushed to origin, and \`branch: t/<slug>\` in its front matter. The
// worktree's path is returned.
export function begin(slug) {
  pull();
  if (!fs.existsSync(ticketFile(slug))) throw new Error(`kanban: no ticket ${slug}`);
  const wt = path.join(CHECKOUT, '.worktrees', slug);
  const branch = `t/${slug}`;
  const local = (...args) => execFileSync('git', ['-C', CHECKOUT, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  const has = (...args) => { try { local(...args); return true; } catch { return false; } };
  const origin = local('remote').split('\n').includes('origin');
  if (!fs.existsSync(wt)) {
    const pushed = origin && has('fetch', '-q', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`);
    if (has('rev-parse', '--verify', '-q', `refs/heads/${branch}`)) local('worktree', 'add', '-q', wt, branch);
    else local('worktree', 'add', '-q', '-b', branch, wt, pushed ? `origin/${branch}` : 'main');
    if (fs.existsSync(path.join(CHECKOUT, 'node_modules'))) fs.symlinkSync('../../node_modules', path.join(wt, 'node_modules'));
  }
  if (origin) local('push', '-q', '-u', 'origin', branch);
  for (let i = 0; i < TRIES; i++) {
    pull();
    const touched = new Set();
    noteBranch([slug], slug, touched);
    if (!touched.size) return wt;
    if (commitAndPush(`begin: ${slug}`, [...touched])) return wt;
  }
  throw new Error(`kanban: could not push ${slug}'s branch after ${TRIES} tries`);
}

// A ticket assigned to a station, named in full or by its handle among the stations known (those
// in `stations` and those claiming), or its assignment cleared with none (or `-`).
export function setAssigned(slug, who) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    if (!fs.existsSync(ticketFile(slug))) throw new Error(`kanban: ${slug} has no ticket`);
    let station = null;
    if (who != null && who !== '-') {
      const known = [...new Set([...namedStations(), ...Object.values(claimsByStation()), me()])];
      const hs = handles(known);
      station = known.find(n => n === who) ?? known.find(n => hs.get(n) === who);
      if (!station) throw new Error(`kanban: no station '${who}'; known: ${known.map(n => `${n} (${hs.get(n)})`).join(', ')}`);
    }
    const touched = new Set();
    setFront([slug], 'assigned', station, touched);
    if (!touched.size) return;
    if (commitAndPush(station ? `assign: ${slug} to ${station}` : `unassign: ${slug}`, [...touched])) return;
  }
  throw new Error(`kanban: could not push ${slug}'s assignment after ${TRIES} tries`);
}
// The stations holding claims, by the slug claimed.
function claimsByStation() {
  if (!fs.existsSync(CLAIMS)) return {};
  const out = {};
  for (const s of fs.readdirSync(CLAIMS).filter(n => !n.startsWith('.'))) {
    const c = parseClaim(fs.readFileSync(path.join(CLAIMS, s), 'utf8'));
    if (c) out[s] = c.station;
  }
  return out;
}

// The tickets `slug` comes after, added to its `after`.
export function setAfter(slug, deps, { drop = false } = {}) {
  pull();
  if (!fs.existsSync(ticketFile(slug))) throw new Error(`kanban: ${slug} has no ticket`);
  const parked = park(slug, { drop });
  for (let i = 0; i < TRIES; i++) {
    pull();
    const held = afterOf(frontOfSlug(slug));
    const touched = new Set();
    setFront([slug], 'after', [...held, ...deps.filter(d => !held.includes(d))].join(', '), touched);
    noteParked(parked, slug, touched);
    setAside(slug, touched);
    for (const p of settleChildren()) touched.add(p);
    if (!touched.size) return;
    if (commitAndPush(`after: ${slug} comes after ${deps.join(' ')}`, [...touched])) return;
  }
  throw new Error(`kanban: could not push the tickets ${slug} comes after, in ${TRIES} tries`);
}

// The tickets that are `slug`'s steps, added to its `children`; it follows them at once.
export function setChildren(slug, kids) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    if (!fs.existsSync(ticketFile(slug))) throw new Error(`kanban: ${slug} has no ticket`);
    if (kids.includes(slug)) throw new Error(`kanban: ${slug} can't be its own child`);
    const held = childrenOf(frontOfSlug(slug));
    const touched = new Set();
    setFront([slug], 'children', [...held, ...kids.filter(k => !held.includes(k))].join(', '), touched);
    for (const p of settleChildren()) touched.add(p);
    if (!touched.size) return;
    if (commitAndPush(`children: ${slug} has ${kids.join(' ')}`, [...touched])) return;
  }
  throw new Error(`kanban: could not push ${slug}'s children after ${TRIES} tries`);
}

export function review(slug, { commit = null, answers = [] } = {}) {
  const slugs = [slug, ...answers];
  for (let i = 0; i < TRIES; i++) {
    pull();
    const touched = new Set();
    for (const status of fs.readdirSync(LISTS).filter(f => !f.startsWith('.'))) {
      const list = readList(status);
      if (status !== 'review' && list.some(s => slugs.includes(s))) { writeList(status, list.filter(s => !slugs.includes(s))); touched.add(`lists/${status}`); }
    }
    const list = readList('review');
    writeList('review', [...list, ...slugs.filter(s => !list.includes(s))]);
    if (commit) noteCommit(slugs, slug, commit, touched);
    else noteBranch(slugs, slug, touched);
    const held = fs.existsSync(path.join(CLAIMS, slug));
    if (held) fs.rmSync(path.join(CLAIMS, slug));
    setFront(slugs, 'blocked', null, touched);
    for (const p of settleChildren()) touched.add(p);
    if (commitAndPush(`review: ${slugs.join(' ')}`, ['lists/review', ...touched, ...(held ? [`claims/${slug}`] : [])])) return;
  }
  throw new Error(`kanban: could not push ${slug} to Review after ${TRIES} tries`);
}

// An Accepted ticket landed (kanban/land.mjs): its landing `commit` noted in it, and in each
// rejected ticket it `answers` (noteCommit), and each moved to the top of Done.
export function landed(slug, { commit, answers = [] }) {
  const slugs = [slug, ...answers];
  for (let i = 0; i < TRIES; i++) {
    pull();
    const touched = new Set(['lists/done']);
    for (const status of fs.readdirSync(LISTS).filter(f => !f.startsWith('.'))) {
      const list = readList(status);
      if (status !== 'done' && list.some(s => slugs.includes(s))) { writeList(status, list.filter(s => !slugs.includes(s))); touched.add(`lists/${status}`); }
    }
    const done = readList('done');
    writeList('done', [...slugs, ...done.filter(s => !slugs.includes(s))]);
    noteCommit(slugs, slug, commit, touched);
    const held = fs.existsSync(path.join(CLAIMS, slug));
    if (held) fs.rmSync(path.join(CLAIMS, slug));
    setFront(slugs, 'blocked', null, touched);
    setFront(slugs, 'assigned', null, touched);
    clearAfter(slugs, touched);
    for (const p of settleChildren()) touched.add(p);
    if (commitAndPush(`landed: ${slugs.join(' ')}`, [...touched, ...(held ? [`claims/${slug}`] : [])])) return;
  }
  throw new Error(`kanban: could not push ${slug}'s landing after ${TRIES} tries`);
}

// The list that holds `slug`, or null when none does (a ticket in Inbox, filed in no list).
export function statusOf(slug) {
  pull();
  for (const status of fs.readdirSync(LISTS).filter(f => !f.startsWith('.'))) if (readList(status).includes(slug)) return status;
  return null;
}

// The Accepted tickets to land, in order: what kanban/land.mjs takes next. One already on main
// (landed before review stayed on the branch: a landing commit in its front matter, and no
// t/<slug> on origin) has nothing to land, and moves to the top of Done.
export function accepted() {
  for (let i = 0; i < TRIES; i++) {
    pull();
    const branches = hasOrigin() ? git('ls-remote', '--heads', 'origin', 'refs/heads/t/*').split('\n').filter(Boolean).map(l => l.split('\t')[1].replace('refs/heads/t/', '')) : [];
    const list = readList('accepted');
    const onMain = list.filter(s => hasCommit(s) && !branches.includes(s));
    if (onMain.length === 0) return list;
    writeList('accepted', list.filter(s => !onMain.includes(s)));
    const done = readList('done');
    writeList('done', [...onMain, ...done.filter(s => !onMain.includes(s))]);
    if (commitAndPush(`done: ${onMain.join(' ')}`, ['lists/accepted', 'lists/done', ...settleChildren()])) return list.filter(s => !onMain.includes(s));
  }
  throw new Error(`kanban: could not move the landed Accepted tickets to Done after ${TRIES} tries`);
}

const hasCommit = (slug) => {
  const file = path.join(TICKETS, `${slug}.md`);
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const front = text.startsWith('---\n') && text.includes('\n---\n', 3) ? text.slice(4, text.indexOf('\n---\n', 3)) : '';
  return front.split('\n').some(l => l.startsWith('commit:') && l.includes('/commit/'));
};

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (MAIN) {
  const [cmd, slug, ...rest] = process.argv.slice(2);
  // A flag's values, after the slug: the words up to the next flag.
  const flag = (name) => {
    const i = rest.indexOf(name);
    if (i < 0) return [];
    const end = rest.findIndex((a, j) => j > i && a.startsWith('--'));
    return rest.slice(i + 1, end < 0 ? undefined : end);
  };
  const commitArg = flag('--commit')[0] ?? null;
  const answersArg = flag('--answers');
  try {
    if (cmd === 'next') {
      const s = next();
      if (!s) { console.error('kanban: nothing in Queued to claim'); process.exit(1); }
      console.log(s);
    } else if (cmd === 'claim' && slug) {
      const r = claim(slug);
      if (!r.ok) { console.error(r.waits ? `kanban: ${slug} ${r.waits}` : r.assigned ? `kanban: ${slug} is assigned to ${r.assigned}` : `kanban: ${slug} is claimed by ${r.by}`); process.exit(2); }
    } else if (cmd === 'begin' && slug) console.log(begin(slug));
    else if (cmd === 'touch' && slug) touch(slug);
    else if (cmd === 'release' && slug) release(slug);
    else if (cmd === 'block' && slug) setBlocked(slug, rest.find(a => !a.startsWith('--')) ?? 'design', { drop: rest.includes('--drop') });
    else if (cmd === 'unblock' && slug) setBlocked(slug, null);
    else if (cmd === 'after' && slug && rest.some(a => !a.startsWith('--'))) setAfter(slug, rest.filter(a => !a.startsWith('--')), { drop: rest.includes('--drop') });
    else if (cmd === 'assign' && slug && rest.length) setAssigned(slug, rest[0]);
    else if (cmd === 'review' && slug) review(slug, { commit: commitArg, answers: answersArg });
    else if (cmd === 'landed' && slug && commitArg) landed(slug, { commit: commitArg, answers: answersArg });
    else if (cmd === 'dropped' && slug) dropped([slug, ...rest.filter(a => !a.startsWith('--'))]);
    else if (cmd === 'children' && slug && rest.some(a => !a.startsWith('--'))) setChildren(slug, rest.filter(a => !a.startsWith('--')));
    else if (cmd === 'accepted') for (const s of accepted()) console.log(s);
    else if ((cmd === 'land' || cmd === 'refresh') && slug) {
      const r = take(slug, cmd, { log: (m) => console.error(`kanban: ${m}`) });
      if (!r.ok) { console.error(`kanban: ${r.ticket} is claimed by ${r.by} to ${r.landing ? 'land' : cmd}`); process.exit(2); }
    } else if (cmd === 'work') for (const l of work()) console.log(l);
    else if (cmd === 'list') {
      pull();
      for (const s of fs.existsSync(CLAIMS) ? fs.readdirSync(CLAIMS).filter(f => !f.startsWith('.')).sort() : []) {
        const c = claimOf(s);
        if (c) console.log(`${s}  ${c.station}${c.agent ? ' (agent)' : ''}${c.work ? ` to ${c.work}` : ''}  since ${c.since}  last ${c.last}`);
      }
    } else {
      console.error('usage: claim.mjs next | claim <slug> | begin <slug> | land <slug> | refresh <slug> | work | touch <slug> | release <slug> | dropped <slug>… | block <slug> [design|paused] [--drop] | unblock <slug> | after <slug> <dep>… [--drop] | assign <slug> <station>|- | review <slug> [--commit <c>] [--answers <slug>…] | landed <slug> --commit <c> [--answers <slug>…] | children <slug> <child>… | accepted | list');
      process.exit(64);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
