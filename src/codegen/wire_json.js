// Messages as JSON lines, between a host's js side and an actor in another process (plover's
// erlang and rust actors, and each target's test runner). As a message is held in js: an Integer
// is a BigInt, so every integer literal reads as one, and a List may be its cells
// (`{ head, tail }`), which go as an array.
//
// A number's lexeme is its kind (notes/plover-untagged-scalars-2026-12-09.md): an Integer's has no
// fraction or exponent (`4`), a Decimal's a fraction (`4.0`), a Float's an exponent (`4e0`). A
// number is written by its slot's tag, and read by its lexeme.
import { _bv_message_map, _bv_is_cell } from './javascript/runtime/wire.js';

const KINDS = ['Integer', 'Decimal', 'Float'];
const MARK = '__BVNUM__';

export const lexemeKind = (s) => (/[eE]/.test(s) ? 'Float' : s.includes('.') ? 'Decimal' : 'Integer');

// A Float on the wire, in its most compact readable form: its shortest digits, one before any
// point, and an exponent with no \`+\` (\`4e0\`, \`1.5e0\`, \`2.5e10\`, \`1e-10\`), negative zero its sign
// (\`-0e0\`).
export function floatLexeme(x) {
  return (Object.is(x, -0) ? '-' : '') + x.toExponential().replace('e+', 'e');
}

// A Decimal's: its fraction always, a whole one's `.0`.
export function decimalLexeme(x) {
  if (typeof x === 'bigint' || Number.isInteger(x)) return `${BigInt(x)}.0`;
  const s = String(x);
  return /e/.test(s) ? x.toFixed(20).replace(/0+$/, '') : s;
}

// A Decimal as js holds one, its coefficient and scale (`BvDecimal`): its lexeme, exact.
const isHeldDecimal = (v) => v !== null && typeof v === 'object' && typeof v.c === 'bigint' && typeof v.s === 'number' && typeof v.toNumber === 'function';
function heldDecimalLexeme({ c, s }) {
  const digits = (c < 0n ? -c : c).toString().padStart(s + 1, '0');
  const int = digits.slice(0, digits.length - s);
  return `${c < 0n ? '-' : ''}${int}.${s === 0 ? '0' : digits.slice(digits.length - s)}`;
}

// The number kinds a slot's tag allows: its own, or a union's.
const kindsOf = (t) => (typeof t === 'string' ? [t] : Array.isArray(t) && t[0] === '%or' ? t.slice(1) : []).filter(k => KINDS.includes(k));

// A number's lexeme in a slot tagged `t`: the tag's kind, or where it allows more than one or
// none, the kind the value looks.
function lexemeIn(x, t) {
  const kinds = kindsOf(t);
  // An Integer is held as a BigInt: a Number under a tag that allows a Float is one.
  const look = typeof x === 'bigint' ? 'Integer' : kinds.includes('Float') ? 'Float' : Number.isInteger(x) ? 'Integer' : 'Decimal';
  const kind = kinds.length === 1 ? kinds[0] : kinds.length === 0 || kinds.includes(look) ? look : kinds[0];
  if (kind === 'Integer' || !Number.isFinite(Number(x))) return String(x);
  return kind === 'Float' ? floatLexeme(Number(x)) : decimalLexeme(x);
}

const isNum = (x) => typeof x === 'number' || typeof x === 'bigint';
const marked = (x) => (typeof x === 'string' && x.startsWith(MARK) && x.endsWith('__') ? x.slice(MARK.length, -2) : undefined);

export function wireStringify(msg) {
  const withLexemes = _bv_message_map(msg, (x, t) => (isNum(x) ? MARK + lexemeIn(x, t) + '__' : x));
  const text = JSON.stringify(withLexemes, function (_, v) {
    if (isNum(v)) return MARK + lexemeIn(v, undefined) + '__';
    if (isHeldDecimal(v)) return MARK + heldDecimalLexeme(v) + '__';
    if (_bv_is_cell(v)) {
      const items = [];
      let c = v;
      for (; _bv_is_cell(c); c = c.tail) items.push(c.head);
      return Array.isArray(c) ? [...items, ...c] : items;
    }
    return v;
  });
  return text.replace(new RegExp(`"${MARK}([^"]*)__"`, 'g'), '$1');
}

// A message off the wire, each number by its lexeme: an Integer a BigInt (with
// `integers: 'number'`, a Number where one holds it exactly), a Decimal or a Float a Number. With
// `check`, a number whose lexeme its slot's tag doesn't allow, or a Float's not in its compact
// form, reads as what it was and why.
export function wireParse(line, { integers = 'bigint', check = false } = {}) {
  let patched = '';
  for (let i = 0; i < line.length;) {
    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length && line[j] !== '"') j += line[j] === '\\' ? 2 : 1;
      patched += line.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    const num = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(line.slice(i, i + 4000))?.[0];
    if (num && !/[\w.]/.test(line[i - 1] ?? '')) {
      patched += `"${MARK}${num}__"`;
      i += num.length;
      continue;
    }
    patched += line[i++];
  }
  let msg = JSON.parse(patched);
  const checked = (m) => _bv_message_map(m, (x, t) => {
    const lex = marked(x);
    const kinds = kindsOf(t);
    // A Float as a writer writes one: in its compact form (floatLexeme).
    if (lex !== undefined && lexemeKind(lex) === 'Float' && lex !== floatLexeme(Number(lex))) return `${lex}: a Float, its compact form ${floatLexeme(Number(lex))}`;
    if (lex === undefined || kinds.length === 0 || kinds.includes(lexemeKind(lex))) return x;
    return `${lex}: a lexeme of ${lexemeKind(lex)}, tagged ${kinds.join(' | ')}`;
  });
  // `check: 'data'`: the message is an event's `data` (erlang's router).
  if (check === true) msg = checked(msg);
  else if (check && msg?.[check] !== undefined) msg = { ...msg, [check]: checked(msg[check]) };
  const read = (v) => {
    const lex = marked(v);
    if (lex !== undefined) {
      if (lexemeKind(lex) !== 'Integer') return Number(lex);
      const n = BigInt(lex);
      return integers === 'bigint' || !Number.isSafeInteger(Number(n)) ? n : Number(n);
    }
    if (Array.isArray(v)) return v.map(read);
    if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, read(x)]));
    return v;
  };
  return read(msg);
}
