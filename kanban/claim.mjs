#!/usr/bin/env node
// Claims on the kanban branch (.kanban/claims/<slug>, kanban/station.mjs): which station works
// which ticket, so stations working the queue together never take the same one.
//
//   node kanban/claim.mjs next             claim the top Queued ticket no one claims; prints its slug
//   node kanban/claim.mjs claim <slug>     claim a ticket, moving it to the bottom of Active
//   node kanban/claim.mjs touch <slug>     record activity on this station's claim
//   node kanban/claim.mjs release <slug>   remove this station's claim
//   node kanban/claim.mjs review <slug>    move a landed ticket to Review, its claim removed
//   node kanban/claim.mjs list             print the claims
//
// Each pulls first and pushes after. A push refused because another station pushed first is
// undone, pulled and tried again; if by then another station holds the claim, it wins, and
// `claim` exits 2 (`next` goes on to the next ticket). The push decides every race.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stationName, isAgent, parseClaim, formatClaim } from './station.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const WORKTREE = process.env.KANBAN_WORKTREE || path.join(REPO, '.kanban');
const CLAIMS = path.join(WORKTREE, 'claims');
const LISTS = path.join(WORKTREE, 'lists');
const BRANCH = 'kanban';
const TRIES = 5;

const git = (...args) => execFileSync('git', ['-C', WORKTREE, ...args], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).toString().trim();
const tryGit = (...args) => { try { git(...args); return true; } catch { return false; } };
const hasOrigin = () => git('remote').split('\n').includes('origin');

function pull() {
  if (!hasOrigin()) return;
  if (!tryGit('pull', '-q', '--rebase', 'origin', BRANCH)) {
    tryGit('rebase', '--abort');
    throw new Error('kanban: pull failed; resolve in .kanban');
  }
}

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

// Commits `paths` with `message` and pushes. A push refused is undone (the commit dropped,
// its files back as committed) and false is returned, to try again after a pull.
function commitAndPush(message, paths) {
  git('add', '-A', '--', ...paths);
  if (tryGit('diff', '--cached', '--quiet')) return true;
  git('commit', '-q', '-m', message);
  if (!hasOrigin() || tryGit('push', '-q', 'origin', BRANCH)) return true;
  git('reset', '-q', '--keep', 'HEAD~1');
  git('checkout', '-q', 'HEAD', '--', ...paths.filter(p => tryGit('cat-file', '-e', `HEAD:${p}`)));
  for (const p of paths) if (!tryGit('cat-file', '-e', `HEAD:${p}`)) fs.rmSync(path.join(WORKTREE, p), { recursive: true, force: true });
  return false;
}

// Claims `slug` for this station: { ok: true }, or { ok: false, by } when another holds it.
export function claim(slug) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    if (!fs.existsSync(path.join(WORKTREE, 'tickets', `${slug}.md`))) throw new Error(`kanban: no ticket ${slug}`);
    const held = claimOf(slug);
    if (held && held.station !== me()) return { ok: false, by: held.station };
    const now = new Date().toISOString();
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
    if (commitAndPush(`claim: ${slug}`, [`claims/${slug}`, 'lists/active', ...touched])) return { ok: true };
  }
  throw new Error(`kanban: could not push the claim on ${slug} after ${TRIES} tries`);
}

// Claims the top Queued ticket no station claims, and returns its slug (null when none).
export function next() {
  pull();
  for (const slug of readList('queued')) {
    if (claimOf(slug)) continue;
    if (claim(slug).ok) return slug;
  }
  return null;
}

// Records activity on this station's claim of `slug`.
export function touch(slug) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    const held = claimOf(slug);
    if (!held || held.station !== me()) throw new Error(`kanban: ${slug} isn't claimed by ${me()}`);
    fs.writeFileSync(path.join(CLAIMS, slug), formatClaim({ ...held, agent: held.agent, last: new Date().toISOString() }));
    if (commitAndPush(`claim: touch ${slug}`, [`claims/${slug}`])) return;
  }
  throw new Error(`kanban: could not push activity on ${slug} after ${TRIES} tries`);
}

// Removes this station's claim on `slug`.
export function release(slug) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    const held = claimOf(slug);
    if (!held) return;
    if (held.station !== me()) throw new Error(`kanban: ${slug} is claimed by ${held.station}, not ${me()}`);
    fs.rmSync(path.join(CLAIMS, slug));
    if (commitAndPush(`claim: release ${slug}`, [`claims/${slug}`])) return;
  }
  throw new Error(`kanban: could not push the release of ${slug} after ${TRIES} tries`);
}

// A landed ticket: to the bottom of Review, out of whichever list held it, its claim removed.
export function review(slug) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    const touched = [];
    for (const status of fs.readdirSync(LISTS).filter(f => !f.startsWith('.'))) {
      const list = readList(status);
      if (list.includes(slug) && status !== 'review') { writeList(status, list.filter(s => s !== slug)); touched.push(`lists/${status}`); }
    }
    const list = readList('review');
    if (!list.includes(slug)) writeList('review', [...list, slug]);
    const held = fs.existsSync(path.join(CLAIMS, slug));
    if (held) fs.rmSync(path.join(CLAIMS, slug));
    if (commitAndPush(`review: ${slug}`, ['lists/review', ...touched, ...(held ? [`claims/${slug}`] : [])])) return;
  }
  throw new Error(`kanban: could not push ${slug} to Review after ${TRIES} tries`);
}

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (MAIN) {
  const [cmd, slug] = process.argv.slice(2);
  try {
    if (cmd === 'next') {
      const s = next();
      if (!s) { console.error('kanban: nothing in Queued to claim'); process.exit(1); }
      console.log(s);
    } else if (cmd === 'claim' && slug) {
      const r = claim(slug);
      if (!r.ok) { console.error(`kanban: ${slug} is claimed by ${r.by}`); process.exit(2); }
    } else if (cmd === 'touch' && slug) touch(slug);
    else if (cmd === 'release' && slug) release(slug);
    else if (cmd === 'review' && slug) review(slug);
    else if (cmd === 'list') {
      pull();
      for (const s of fs.existsSync(CLAIMS) ? fs.readdirSync(CLAIMS).filter(f => !f.startsWith('.')).sort() : []) {
        const c = claimOf(s);
        if (c) console.log(`${s}  ${c.station}${c.agent ? ' (agent)' : ''}  since ${c.since}  last ${c.last}`);
      }
    } else {
      console.error('usage: claim.mjs next | claim <slug> | touch <slug> | release <slug> | review <slug> | list');
      process.exit(64);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
