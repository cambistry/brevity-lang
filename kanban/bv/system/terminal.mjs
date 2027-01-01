// The terminal an app draws on, as an wire actor (wire/host.mjs).
//
//   use Terminal = "/system/terminal"
//   Terminal.enter(title: "Kanban")...           // the alternate screen, raw mode, the title
//   sub... Terminal.key, (key Text) { … }        // "up", "enter", "esc", "space", … or the character
//   sub Terminal.size, (columns: Integer, rows: Integer) { … }   // now, and on every resize
//   sub... Terminal.mouse, (kind: Text, x: Integer, y: Integer, at: Integer) { … }
//        // "press", "drag" (moved with it held), "release", "move" (moved with no button
//        // held), "wheel-up" or "wheel-down", at a cell from 0, 0 top left,
//        // `at` milliseconds into the epoch (the binding's clock)
//   Terminal.paint(lines: ["…", …])...           // the screen, from the top
//   code Integer = Terminal.hand!(command: "vi file")   // the terminal to a command, and back
//   code Integer = Terminal.hand!(command: "vi file", dir: "..")   // run in a folder, read from
//                                                                  // the asking file's, as Git's is
//   Terminal.leave...
//
// It restores the terminal whenever the process exits, whatever the program's state: on an
// exit, on SIGTERM and SIGHUP (it then exits with 128 plus the signal's number, as a shell
// reports it), and on a crash (Node's exit runs it; the crash goes on as it would have). Its
// streams are the binding's process's, and commands run through the binding's spawn, so tests
// drive it with stand-ins.

import { dirname, resolve } from 'path';

export const document = {
  public: {
    'enter.': ['=f', { args: { title: 'Text' }, writes: true }],
    'leave.': ['=f', { writes: true }],
    'paint.': ['=f', { args: { lines: ['List', 'Text'] }, writes: true }],
    key: ['=f', { re: 'Text', writes: false }],
    size: ['=f', { re: { columns: 'Integer', rows: 'Integer' }, writes: false }],
    mouse: ['=f', { re: { kind: 'Text', x: 'Integer', y: 'Integer', at: 'Integer' }, writes: false }],
    'hand!': ['=f', { args: { command: 'Text', dir: ['=opt', 'Text'] }, re: 'Integer', writes: true }],
  },
};

const ESC = '\x1b[';


// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/wire-text-and-addresses-2026-11-27.md):
// what this actor is sent is read plain, and what it replies goes out escaped. A List arrives as its
// cells (head, tail), which are walked as any object is.
const walk = (f) => function go(v) {
  if (typeof v === 'string') return f(v);
  if (Array.isArray(v)) return v.map(go);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x)]));
  return v;
};
const plain = walk((t) => t.replace(/\\(\\|#<)/g, '$1'));
const wire = walk((t) => t.replace(/\\/g, '\\\\').replace(/#</g, '\\#<'));
const SIGNALS = { SIGHUP: 1, SIGTERM: 15 };

// A key's name: the terminal's own keys by name, any other the character.
const KEYS = {
  '\x1b[A': 'up', '\x1bOA': 'up',
  '\x1b[B': 'down', '\x1bOB': 'down',
  '\x1b[C': 'right', '\x1bOC': 'right',
  '\x1b[D': 'left', '\x1bOD': 'left',
  '\x1b[5~': 'pgup', '\x1b[6~': 'pgdn',
  '\x1b[H': 'home', '\x1b[1~': 'home', '\x1bOH': 'home',
  '\x1b[F': 'end', '\x1b[4~': 'end', '\x1bOF': 'end',
  ' ': 'space', '\r': 'enter', '\n': 'enter', '\x1b': 'esc', '\x7f': 'backspace', '\t': 'tab',
  '\x03': 'ctrl-c',
};

// A mouse report (SGR: `ESC [ < button ; x ; y M`, `m` for a release) as what it says: the
// left button's press, its motion held (32 added) or its release, motion with no button held
// (35), or the wheel, at a cell counted from 0, 0. Any other button is none.
const WHEEL = { 64: 'wheel-up', 65: 'wheel-down' };
const MOTION = { 32: 'drag', 35: 'move' };
const MOTION_KINDS = new Set(Object.values(MOTION));
function mouseOf(report) {
  const [, b, x, y, end] = report.match(/^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/) ?? [];
  if (b === undefined) return null;
  const button = Number(b);
  const kind = WHEEL[button] ?? MOTION[button] ?? (button === 0 ? (end === 'M' ? 'press' : 'release') : null);
  return kind && { kind, x: BigInt(Number(x) - 1), y: BigInt(Number(y) - 1) };
}

// What the terminal sent, in order: its keys (escape sequences whole) and its mouse reports;
// and the rest, a mouse report cut off at the end of what was sent, to go before what comes
// next.
export function inputOf(data) {
  const out = [];
  let i = 0;
  while (i < data.length) {
    const rest = data.slice(i);
    if (/^\x1b\[(<[0-9;]*)?$/.test(rest)) return { events: out, rest };
    const report = rest.match(/^\x1b\[<[0-9;]*[Mm]/);
    if (report) {
      const m = mouseOf(report[0]);
      if (m) out.push({ mouse: m });
      i += report[0].length;
      continue;
    }
    const seq = rest.match(/^\x1b\[[0-9;]*[A-Za-z~]/) || rest.match(/^\x1bO[A-Za-z]/);
    const k = seq ? seq[0] : [...rest][0];
    out.push({ key: KEYS[k] ?? k });
    i += k.length;
  }
  return { events: out, rest: '' };
}

// A List as it arrives: messages pass as objects, so a Brevity List is its cells (head,
// tail), not an array.
const itemsOf = (l) => {
  if (Array.isArray(l)) return l;
  const out = [];
  // It ends in the empty List, an empty array (a cell's tail may also be null).
  for (let c = l; c != null && !Array.isArray(c); c = c.tail) out.push(c.head);
  return out;
};
// A List as its message holds it, read by its tag (\`t\`): its items. Its tag is its elements' types
// by position, so a List of one is that element (notes/wire-list-tags-2026-12-10.md).
const listOf = (v, t) => (Array.isArray(t) && t.length === 3 && (typeof t[2] === 'string' || (Array.isArray(t[2]) && typeof t[2][0] === 'string' && t[2][0].startsWith('='))) ? [v] : itemsOf(v));

// A call on the wire (notes/wire-op-call-object-2026-12-15.md): the bare name, or a one-key object,
// its value the args collapsed as a reply is; its args here a list, one value when its tag is lone.
const lone = (t) => typeof t === 'string' || t === null || (Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('='));
const call = (msg) => {
  if (msg.op === null || typeof msg.op !== 'object') return [[], msg.op];
  const [op] = Object.keys(msg.op);
  const a = msg.op[op];
  return [Array.isArray(a) && !lone(msg.ty) ? a : [a], op];
};

function create(binding) {
  const proc = binding.process;
  const { stdin, stdout } = proc;
  const apple = proc.env?.TERM_PROGRAM === 'Apple_Terminal';
  let title = null;   // set while the screen is ours
  const keyWatchers = [];
  const sizeWatchers = [];
  const mouseWatchers = [];

  const show = (t) => stdout.write(`\x1b]0;${t}\x07\x1b]1;${t}\x07\x1b]2;${t}\x07`);
  const takeScreen = () => {
    // Mouse reporting on (SGR), all motion too: a click, a drag, the pointer's moves and the
    // wheel arrive as mouse reports, not as arrow keys or scrollback.
    stdout.write(`${ESC}?1049h${ESC}?25l${ESC}?1000h${ESC}?1002h${ESC}?1003h${ESC}?1006h`);
    show(title);
    stdin.setRawMode(true);
    stdin.resume();
  };
  const giveScreen = () => {
    stdout.write(`${ESC}?1006l${ESC}?1003l${ESC}?1002l${ESC}?1000l${ESC}?25h${ESC}?1049l`);
    stdin.setRawMode(false);
  };
  // The terminal as it was: once, whenever it was ours.
  const restore = () => {
    if (title === null) return;
    giveScreen();
    // Apple Terminal ignores the title stack, so its title is emptied; elsewhere it's popped.
    stdout.write(apple ? '\x1b]1;\x07\x1b]2;\x07' : `${ESC}23;0t`);
    title = null;
  };
  proc.on('exit', restore);
  for (const [signal, n] of Object.entries(SIGNALS)) proc.on(signal, () => { restore(); proc.exit(128 + n); });

  const reply = (msg, re, ty) => binding.post({ id: msg.id, re: wire(re), ty, to: msg.fr });
  const size = () => ({ columns: BigInt(stdout.columns || 80), rows: BigInt(stdout.rows || 24) });
  const SIZE_TY = { columns: 'Integer', rows: 'Integer' };
  stdin.setEncoding?.('utf8');
  const MOUSE_TY = { kind: 'Text', x: 'Integer', y: 'Integer', at: 'Integer' };
  let held = '';
  stdin.on('data', (data) => {
    const { events, rest } = inputOf(held + String(data));
    held = rest;
    // A drag or a move reports each cell crossed: of a run read at once, only the last is told.
    const told = events.filter((e, i) => !(MOTION_KINDS.has(e.mouse?.kind) && events[i + 1]?.mouse?.kind === e.mouse.kind));
    for (const e of told) {
      if (e.mouse) for (const w of mouseWatchers) reply(w, { ...e.mouse, at: BigInt(binding.timers.now()) }, MOUSE_TY);
      else for (const w of keyWatchers) reply(w, e.key, 'Text');
    }
  });
  stdout.on('resize', () => { for (const w of sizeWatchers) reply(w, size(), SIZE_TY); });

  const ops = {
    'enter.': (_msg, [{ title: t }]) => {
      if (title !== null) return;
      title = t;
      if (!apple) stdout.write(`${ESC}22;0t`);   // push the title there was
      takeScreen();
    },
    'leave.': () => restore(),
    'paint.': (msg, [{ lines }]) => {
      if (title === null) return;
      const rows = stdout.rows || 24;
      const t = msg.ty?.lines;
      stdout.write(`${ESC}H` + listOf(lines, t).slice(0, rows).map(l => `${l}${ESC}K`).join('\r\n') + `${ESC}J`);
    },
    'hand!': (msg, [{ command, dir }]) => {
      const ours = title !== null;
      if (ours) giveScreen();
      stdin.pause();
      const opts = { stdio: 'inherit', shell: true };
      if (dir !== undefined) opts.cwd = resolve(typeof msg.fr === 'string' && msg.fr.startsWith('/') ? dirname(msg.fr) : process.cwd(), dir);
      const r = binding.spawn(command, opts);
      if (ours) takeScreen();
      reply(msg, BigInt(r.status ?? 1), 'Integer');
    },
  };

  return {
    receive(msg) {
      const [raw, op] = call(msg);
      const args = plain(raw);
      // A subscription to a member, `:key`, `:mouse` or `:size`. A key or a click has no
      // value now: only `$sub.` takes them. A size has one, sent at once to a `$sub`.
      if (op === '$sub.' && msg.to === ':key') { keyWatchers.push(msg); return; }
      if (op === '$sub.' && msg.to === ':mouse') { mouseWatchers.push(msg); return; }
      if ((op === '$sub' || op === '$sub.') && msg.to === ':size') { sizeWatchers.push(msg); if (op === '$sub') reply(msg, size(), SIZE_TY); return; }
      // `$unsub` ends the subscription it names by its id, its member and its sender, and
      // carries nothing else: that watcher is dropped and nothing is said back.
      const watched = { ':key': keyWatchers, ':mouse': mouseWatchers, ':size': sizeWatchers };
      if (op === '$unsub' && Object.hasOwn(watched, msg.to)) {
        const watchers = watched[msg.to];
        const at = typeof msg.op !== 'string' || 'ty' in msg ? -1 : watchers.findIndex((w) => w.id === msg.id && w.fr === msg.fr);
        if (at < 0) { binding.post({ id: msg.id, ex: { $unsub: 'unhandled' }, to: msg.fr }); return; }
        watchers.splice(at, 1);
        return;
      }
      const handler = msg.to === undefined ? ops[op] : null;
      if (!handler) {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.fr });
        return;
      }
      handler(msg, args);
    },
  };
}

export default { document, create };
