// This station and the others a board shows, as an plover actor (plover/host.mjs): the names,
// handles and colours of kanban/station.mjs, and the time, through the binding's timers so a
// test sets it.
//
//   use Station = "/system/station"
//   me Text = Station.name()                  // this station's full name
//   hs List[Text] = Station.handles(names)    // each station's handle, as the board shows it
//   c Integer = Station.colour(name)          // its ANSI 256-colour index
//   t Text = Station.now()                    // ISO-8601
//   a Text = Station.ago(t)                   // how long since an ISO-8601 time: 40m, 5h, 3d
//   q Integer = Station.quiet(t)              // the same, in minutes; -1 for a time it can't read
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stationName, handles, numbered, colourOf, ago } from '../../station.mjs';

const TEXTS = ['%t', 'List', ['Text']];

// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/plover-text-and-addresses-2026-11-27.md):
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

export const document = {
  public: {
    name: [{ re: ['Text'], writes: false }],
    handles: [{ args: [TEXTS], re: [TEXTS], writes: false }],
    colour: [{ args: ['Text'], re: ['Integer'], writes: false }],
    now: [{ re: ['Text'], writes: false }],
    ago: [{ args: ['Text'], re: ['Text'], writes: false }],
    quiet: [{ args: ['Text'], re: ['Integer'], writes: false }],
  },
};

// A List as it arrives: messages pass as objects, so a Brevity List is its cells (head, tail),
// ending in the empty List (an empty array), not an array. As terminal.mjs reads one.
const itemsOf = (l) => {
  if (Array.isArray(l)) return l;
  const out = [];
  for (let c = l; c != null && !Array.isArray(c); c = c.tail) out.push(c.head);
  return out;
};
// A List as its message holds it, read by its tag (\`t\`): its items. Its tag is its elements' types
// by position, so a List of one is that element (notes/plover-list-tags-2026-12-10.md).
const listOf = (v, t) => (Array.isArray(t) && t.length === 3 && (typeof t[2] === 'string' || (Array.isArray(t[2]) && typeof t[2][0] === 'string' && t[2][0].startsWith('%'))) ? [v] : itemsOf(v));
// A List of Text as its message holds it: its value, and its tag, its elements' types by position.
// A List of one is that element.
const textsOf = (xs) => (xs.length === 1 ? [xs[0], ['%t', 'List', 'Text']] : [xs, ['%t', 'List', ...(xs.length ? [xs.map(() => 'Text')] : [])]]);

// Read from this file's folder: in a checkout, its `git config kanban.station`.
const here = dirname(fileURLToPath(import.meta.url));

// A call on the wire (notes/plover-op-call-object-2026-12-15.md): the bare name, or a one-key object,
// its value the args collapsed as a reply is; its args here a list, one value when its tag is lone.
const lone = (t) => typeof t === 'string' || t === null || (Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('%'));
const call = (msg) => {
  if (msg.op === null || typeof msg.op !== 'object') return [[], msg.op];
  const [op] = Object.keys(msg.op);
  const a = msg.op[op];
  return [Array.isArray(a) && !lone(msg.ty) ? a : [a], op];
};

function create(binding) {
  const { timers, process: proc } = binding;
  const since = (iso) => timers.now() - Date.parse(iso);
  const ops = {
    name: () => [stationName({ cwd: here, env: proc.env }), 'Text'],
    // A handle for each station named, in order, as the board's `claimTag` gives them: four
    // characters, longer to tell two apart, numbered when two still read alike.
    handles: ([list], [t]) => {
      const names = listOf(list, t);
      const hs = handles(names);
      const tags = numbered([...new Set(names)].sort(), (n) => hs.get(n));
      return textsOf(names.map(n => tags.get(n)));
    },
    colour: ([name]) => [BigInt(colourOf(name)), 'Integer'],
    now: () => [new Date(timers.now()).toISOString(), 'Text'],
    ago: ([iso]) => [ago(since(iso)), 'Text'],
    quiet: ([iso]) => {
      const ms = since(iso);
      return [BigInt(Number.isFinite(ms) ? Math.max(0, Math.round(ms / 60000)) : -1), 'Integer'];
    },
  };
  return {
    receive(msg) {
      const [raw, op] = call(msg);
      // An arg tuple is a list, and its \`ty\` reduced: one value's tag is that tag alone
      // (notes/plover-op-args-bracketed-re-collapsed-2026-12-11.md).
      const t = typeof msg.op === 'object' && msg.op !== null ? msg.ty : undefined;
      const args = plain(raw);
      const tags = t === undefined ? [] : raw.length === 1 ? [t] : t;
      const handler = ops[op];
      if (!handler) {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.fr });
        return;
      }
      const [value, ty] = handler(args, tags);
      binding.post({ id: msg.id, re: wire(value), ty, to: msg.fr });
    },
  };
}

export default { document, create };
