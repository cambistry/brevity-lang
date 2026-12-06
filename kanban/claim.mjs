#!/usr/bin/env node
// Claims on the kanban branch (.kanban/claims/<slug>, kanban/station.mjs): which station works
// which ticket, so stations working the queue together never take the same one.
//
//   node kanban/claim.mjs next             claim the top Queued ticket no one claims; prints its slug
//   node kanban/claim.mjs claim <slug>     claim a ticket, moving it to the bottom of WIP (active)
//   node kanban/claim.mjs touch <slug>     record activity on this station's claim
//   node kanban/claim.mjs release <slug>   remove this station's claim
//   node kanban/claim.mjs review <slug> [--commit <c>] [--answers <slug>…]
//                                          move a ticket to Review, its claim removed, and
//                                          each ticket it answers with it (kanban/review.mjs)
//   node kanban/claim.mjs landed <slug> --commit <c> [--answers <slug>…]
//                                          note an Accepted ticket's landing: <c>'s link in it,
//                                          its open rejection and each it answers' answered,
//                                          and each moved to Done
//   node kanban/claim.mjs accepted         move the Accepted tickets already on main to Done,
//                                          and print those to land
//   node kanban/claim.mjs list             print the claims
//
// A claim holds only while its ticket is in Active or Blocked: one left on a ticket anywhere else
// (moved there by hand or by a board) is void. A claim takes the place of a void one, and
// releases the rest in its commit.
//
// Each pulls first and pushes after. A push refused because another station pushed first is
// undone, pulled and tried again; if by then another station holds the claim, it wins, and
// `claim` exits 2 (`next` goes on to the next ticket). The push decides every race.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stationName, isAgent, parseClaim, formatClaim } from './station.mjs';
import { answerRejections } from './rejections.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const WORKTREE = process.env.KANBAN_WORKTREE || path.join(REPO, '.kanban');
const CLAIMS = path.join(WORKTREE, 'claims');
const LISTS = path.join(WORKTREE, 'lists');
const TICKETS = path.join(WORKTREE, 'tickets');
const BRANCH = 'kanban';
const TRIES = 5;
// A cold full suite (\`npm run test\`, an empty rust cache) took 4m23s on 2026-12-01; and a margin.
const LEASE_MINUTES = 7;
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
const HOLDING = ['active', 'blocked'];
const holding = () => new Set(HOLDING.flatMap(readList));
// A claim that holds: its ticket in Active or Blocked.
const heldOf = (slug) => holding().has(slug) ? claimOf(slug) : null;
// The claims on tickets outside Active and Blocked.
const voidClaims = () => {
  if (!fs.existsSync(CLAIMS)) return [];
  const h = holding();
  return fs.readdirSync(CLAIMS).filter(f => !f.startsWith('.') && !h.has(f));
};

// Claims `slug` for this station: { ok: true }, or { ok: false, by } when another holds it.
export function claim(slug) {
  for (let i = 0; i < TRIES; i++) {
    pull();
    if (!fs.existsSync(path.join(WORKTREE, 'tickets', `${slug}.md`))) throw new Error(`kanban: no ticket ${slug}`);
    const held = heldOf(slug);
    if (held && held.station !== me()) return { ok: false, by: held.station };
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
    const message = voided.length ? `claim: ${slug}; release ${voided.join(' ')}` : `claim: ${slug}`;
    if (commitAndPush(message, [`claims/${slug}`, 'lists/active', ...touched, ...voided.map(s => `claims/${s}`)])) return { ok: true };
  }
  throw new Error(`kanban: could not push the claim on ${slug} after ${TRIES} tries`);
}

// Claims the top Queued ticket no station claims, and returns its slug (null when none).
export function next() {
  pull();
  for (const slug of readList('queued')) {
    if (heldOf(slug)) continue;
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

// A ticket's branch, t/<slug>, compared with main on github.com: its work while in Review.
const branchUrl = (slug) => {
  const repo = repoUrl();
  return repo ? `${repo}/compare/main...t/${slug}` : null;
};

// A ticket's text with \`commit: <url>\` in its front matter, in place of any it held.
function withCommit(text, url) {
  const line = `commit: ${url}`;
  if (!text.startsWith('---\n') || !text.includes('\n---\n', 3)) return `---\n${line}\n---\n${text}`;
  const end = text.indexOf('\n---\n', 3);
  const held = text.slice(4, end).split('\n').filter(l => l !== '' && !l.startsWith('commit:'));
  return `---\n${[...held, line].join('\n')}${text.slice(end)}`;
}

// The landing's `commit` noted in each of `slugs`' tickets: its link in the front matter, the
// newest landing's, and the open rejection answered by it, as `<commit> (<slug>)`
// (notes/rejection-comments-2026-12-02.md). Each file it changes is added to `touched`.
function noteCommit(slugs, slug, commit, touched) {
  const url = commitUrl(commit);
  for (const s of slugs) {
    const file = path.join(TICKETS, `${s}.md`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const answered = answerRejections(url ? withCommit(text, url) : text, `${commit} (${slug})`);
    if (answered !== text) { fs.writeFileSync(file, answered); touched.add(`tickets/${s}.md`); }
  }
}

// The link to `slug`'s branch in the front matter of each of `slugs`' tickets, in place of any
// it held, until a landing replaces it (noteCommit). Each file it changes is added to `touched`.
function noteBranch(slugs, slug, touched) {
  const url = branchUrl(slug);
  if (!url) return;
  for (const s of slugs) {
    const file = path.join(TICKETS, `${s}.md`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const linked = withCommit(text, url);
    if (linked !== text) { fs.writeFileSync(file, linked); touched.add(`tickets/${s}.md`); }
  }
}

// A ticket ready for review (kanban/review.mjs): to the bottom of Review, out of whichever list
// held it, its claim removed, and each rejected ticket it `answers` moved back to Review with it.
// Each links the ticket's branch (noteBranch); with a `commit` (one landed already), that commit
// instead (noteCommit).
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
    if (commitAndPush(`landed: ${slugs.join(' ')}`, [...touched])) return;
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
    if (commitAndPush(`done: ${onMain.join(' ')}`, ['lists/accepted', 'lists/done'])) return list.filter(s => !onMain.includes(s));
  }
  throw new Error(`kanban: could not move the landed Accepted tickets to Done after ${TRIES} tries`);
}

const hasCommit = (slug) => {
  const file = path.join(TICKETS, `${slug}.md`);
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const front = text.startsWith('---\n') && text.includes('\n---\n', 3) ? text.slice(4, text.indexOf('\n---\n', 3)) : '';
  return front.split('\n').some(l => l.startsWith('commit:') && l.includes('/commit/'));
};

// The landing lease (.kanban/landing): the one station landing on main, the ticket, and when
// the lease lapses. kanban/land.mjs takes it before it rebases and tests and releases it after,
// so stations land one at a time and none runs the suite twice for one landing. A station that
// finds it held waits; one past its time (a station gone quiet) lapses, and anyone may take it.
// Its time is a cold full suite's (\`npm run test\`, an empty rust cache) and a margin:
// KANBAN_LEASE_MINUTES changes it, KANBAN_LEASE_POLL (seconds) how often a waiting station looks.
const LEASE = 'landing';
const leaseMs = () => (Number(process.env.KANBAN_LEASE_MINUTES) || LEASE_MINUTES) * 60000;
const pollMs = () => (Number(process.env.KANBAN_LEASE_POLL) || 15) * 1000;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export function leaseOf(board = WORKTREE) {
  const file = path.join(board, LEASE);
  if (!fs.existsSync(file)) return null;
  const l = Object.fromEntries(fs.readFileSync(file, 'utf8').split('\n').map(line => line.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim()]));
  return l.station ? l : null;
}
const lapsed = (l) => !(Date.parse(l.until) > Date.now());

// Takes the lease to land \`slug\` on \`board\`'s repository, waiting while another station holds
// it; \`log\` hears who it waits on. No board (no .kanban), no lease: a lone repository lands as it is.
export async function takeLease(slug, { board = WORKTREE, log = () => {} } = {}) {
  if (!fs.existsSync(board)) return;
  const { pull, commitAndPush } = on(board);
  let waitingOn = null;
  // A pull can fail for a moment (the board app fetching at the same time): it's tried again at
  // the next look, and only one that keeps failing ends the landing.
  let failed = 0;
  for (let refused = 0; refused < TRIES;) {
    try {
      pull();
      failed = 0;
    } catch (e) {
      if (++failed >= TRIES) throw new Error(`${e.message} (${failed} times, waiting for the landing lease)`);
      log(`the board's pull failed; trying again`);
      await sleep(pollMs());
      continue;
    }
    const held = leaseOf(board);
    if (held && held.station !== stationName({ cwd: board }) && !lapsed(held)) {
      const who = `${held.station}, landing ${held.ticket}`;
      if (who !== waitingOn) log(`waiting for the landing lease: ${who}, until ${held.until}`);
      waitingOn = who;
      await sleep(pollMs());
      continue;
    }
    const now = Date.now();
    fs.writeFileSync(path.join(board, LEASE), `station: ${stationName({ cwd: board })}\nticket: ${slug}\nsince: ${new Date(now).toISOString()}\nuntil: ${new Date(now + leaseMs()).toISOString()}\n`);
    if (commitAndPush(`landing: ${slug}`, [LEASE])) return;
    refused++;
  }
  throw new Error(`kanban: could not push the landing lease after ${TRIES} tries`);
}

// Gives the lease back, if this station holds it.
export function releaseLease(slug, { board = WORKTREE } = {}) {
  if (!fs.existsSync(board)) return;
  const { pull, commitAndPush } = on(board);
  for (let i = 0; i < TRIES; i++) {
    pull();
    const held = leaseOf(board);
    if (!held || held.station !== stationName({ cwd: board })) return;
    fs.rmSync(path.join(board, LEASE));
    if (commitAndPush(`landing: done ${slug}`, [LEASE])) return;
  }
  throw new Error(`kanban: could not push the landing lease's release after ${TRIES} tries`);
}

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
      if (!r.ok) { console.error(`kanban: ${slug} is claimed by ${r.by}`); process.exit(2); }
    } else if (cmd === 'touch' && slug) touch(slug);
    else if (cmd === 'release' && slug) release(slug);
    else if (cmd === 'review' && slug) review(slug, { commit: commitArg, answers: answersArg });
    else if (cmd === 'landed' && slug && commitArg) landed(slug, { commit: commitArg, answers: answersArg });
    else if (cmd === 'accepted') for (const s of accepted()) console.log(s);
    else if (cmd === 'list') {
      pull();
      for (const s of fs.existsSync(CLAIMS) ? fs.readdirSync(CLAIMS).filter(f => !f.startsWith('.')).sort() : []) {
        const c = claimOf(s);
        if (c) console.log(`${s}  ${c.station}${c.agent ? ' (agent)' : ''}  since ${c.since}  last ${c.last}`);
      }
    } else {
      console.error('usage: claim.mjs next | claim <slug> | touch <slug> | release <slug> | review <slug> [--commit <c>] [--answers <slug>…] | landed <slug> --commit <c> [--answers <slug>…] | accepted | list');
      process.exit(64);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
