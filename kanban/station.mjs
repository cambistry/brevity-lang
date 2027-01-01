// A station: a machine working the queue, by the name its claims carry
// (kanban/claim.mjs), and the short handle and colour the board shows it by.
import os from 'node:os';
import { execFileSync } from 'node:child_process';

// This station's full name: `git config kanban.station`, else BREVITY_STATION, else the
// machine's own name. On macOS that's its LocalHostName: the hostname is the one the network
// hands it where its HostName isn't set, and changes with the network. Elsewhere, the hostname
// without its domain.
export function stationName({ cwd = process.cwd(), env = process.env, host = os.hostname(), platform = process.platform, localHostName = macLocalHostName } = {}) {
  let configured = '';
  try {
    configured = execFileSync('git', ['config', 'kanban.station'], { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    // unset
  }
  return configured || env.BREVITY_STATION || (platform === 'darwin' && localHostName()) || host.replace(/\..*$/, '');
}

// The Mac's LocalHostName (`scutil --get LocalHostName`), or '' where it has none.
function macLocalHostName() {
  try {
    return execFileSync('scutil', ['--get', 'LocalHostName'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

// Whether this process is an agent's session, whose claims are marked as one.
export function isAgent(env = process.env) {
  return !!env.CLAUDECODE;
}

// Words a hostname carries that say nothing about the machine: an owner's possessive
// ("Christophers", "chris's") and the product line.
const NOISE = /^(macbook|imac|mac|laptop|desktop|pc|computer|local)$/;

// A station's handle at full length: its name, the domain, a possessive owner word and the
// product line dropped, lower-cased; else its initials.
export function baseHandle(name) {
  const words = name.replace(/\..*$/, '').split(/[-_\s]+/).filter(Boolean);
  const kept = words.filter((w, i) => !NOISE.test(w.toLowerCase()) && !(i === 0 && words.length > 1 && /s$|'s$/i.test(w)));
  const text = kept.join('').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (text) return text;
  return words.map(w => w[0]).join('').toLowerCase().replace(/[^a-z0-9]/g, '') || 'st';
}

// Handles for the stations named, each as short as it can be while no two read alike: four
// characters, longer where two share a prefix, and `(1)`, `(2)` after the later of those that
// still read alike (see `numbered`).
export function handles(names) {
  const unique = [...new Set(names)];
  const base = new Map(unique.map(n => [n, baseHandle(n)]));
  const out = new Map();
  for (const n of unique) {
    const b = base.get(n);
    let len = Math.min(4, b.length);
    while (len < b.length && unique.some(m => m !== n && base.get(m).slice(0, len) === b.slice(0, len))) len++;
    out.set(n, b.slice(0, len));
  }
  return numbered([...unique].sort(), (n) => out.get(n));
}

// `keys` (in order) by the handle each reads as: the first of those that read alike keeps it,
// and each later one is numbered, `pro3(1)`, `pro3(2)`, as copies of a file are.
export function numbered(keys, handleOf) {
  const out = new Map();
  const seen = new Map();
  for (const k of keys) {
    const h = handleOf(k);
    const n = seen.get(h) ?? 0;
    seen.set(h, n + 1);
    out.set(k, n === 0 ? h : `${h}(${n})`);
  }
  return out;
}

// A station's colour, an ANSI 256-colour index, from its full name: the same on every machine.
const PALETTE = [33, 39, 41, 75, 105, 135, 141, 166, 172, 178, 185, 197, 203, 208, 214, 220];
export function colourOf(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

// ---------- claims ----------
//
// A claim is a file on the kanban branch, claims/<slug>, saying which station works the ticket:
//
//   station: Christophers-MacBook-Pro-3
//   agent: yes
//   since: 2026-12-01T12:00:00.000Z
//   last: 2026-12-01T12:30:00.000Z
//
// `since` is when it was claimed, `last` its last activity (a commit or push for the ticket).
// A claim to land an Accepted ticket or refresh one in Review says so, `work: land` or
// `work: refresh` (kanban/claim.mjs); a claim to work a ticket has no `work`.

export function parseClaim(text) {
  const c = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (m) c[m[1]] = m[2].trim();
  }
  if (!c.station) return null;
  return { station: c.station, agent: c.agent === 'yes', since: c.since || '', last: c.last || c.since || '', ...(c.work && { work: c.work }) };
}

export function formatClaim({ station, agent, since, last, work }) {
  return `station: ${station}\n${agent ? 'agent: yes\n' : ''}${work ? `work: ${work}\n` : ''}since: ${since}\nlast: ${last || since}\n`;
}

// A duration, short: 40m, 5h, 3d.
export function ago(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h` : `${Math.round(h / 24)}d`;
}
