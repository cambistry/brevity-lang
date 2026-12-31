import { readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { extract, compile } from '../../index.js';
import { tokenize } from '../../src/lexer.js';
import { parse } from '../../src/parser.js';

// Garbage doesn't compile silently. Programs from this suite's own sources, each
// changed by one token: deleted, duplicated, swapped with the next, or a stray
// token put in front of it. A mutant must be rejected, or fall under an accepted
// equivalence below (each with its reason). Anything else is reported with the
// program, the mutation and the seed, for triage: a parser bug to fix, or a new
// equivalence.
//
// The suite runs a fixed sample. A wider sweep: MUTATION_SWEEP=1 (random seed,
// printed), or MUTATION_SEED=<n> to rerun one; npm run test:mutants.

const TESTS = join(dirname(fileURLToPath(import.meta.url)), '..');
const SWEEP = !!process.env.MUTATION_SWEEP || !!process.env.MUTATION_SEED;
const SEED = +(process.env.MUTATION_SEED || (process.env.MUTATION_SWEEP ? Date.now() % 1e9 : 1));
const PROGRAMS = SWEEP ? Infinity : 300;
const PER_PROGRAM = SWEEP ? 20 : 4;

const rng = (seed) => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

// ── The corpus: string and template literals in __tests__ that compile ──────

// A JS file's string and template literals, unescaped. A template with `${` is left out.
function literals(js) {
  const out = [];
  let i = 0, prev = '';
  const regexOk = () => /[(,=:[!&|?{};]$|^$|return$|typeof$/.test(prev);
  while (i < js.length) {
    const c = js[i];
    if (c === '/' && js[i + 1] === '/') { while (i < js.length && js[i] !== '\n') i++; continue; }
    if (c === '/' && js[i + 1] === '*') { i = js.indexOf('*/', i + 2) + 2; continue; }
    if (c === '/' && regexOk()) {
      i++;
      let inClass = false;
      while (i < js.length && (js[i] !== '/' || inClass)) {
        if (js[i] === '\\') i++;
        else if (js[i] === '[') inClass = true;
        else if (js[i] === ']') inClass = false;
        i++;
      }
      i++;
      while (/[a-z]/.test(js[i])) i++;
      prev = 'x';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      // A `String.raw` template keeps its backslashes: Brevity's comments are `\`.
      const raw = c === '`' && prev.endsWith('String.raw');
      let j = i + 1, text = '', interp = false;
      while (j < js.length && js[j] !== c) {
        if (js[j] === '\\' && raw) { text += js[j] + (js[j + 1] ?? ''); j += 2; continue; }
        if (js[j] === '\\') { const e = js[j + 1]; text += e === 'n' ? '\n' : e === 't' ? '\t' : e; j += 2; continue; }
        if (c === '`' && js[j] === '$' && js[j + 1] === '{') {
          interp = true;
          for (let depth = 0; j < js.length; j++) { if (js[j] === '{') depth++; if (js[j] === '}' && --depth === 0) break; }
          j++;
          continue;
        }
        text += js[j++];
      }
      if (!interp) out.push(text);
      i = j + 1;
      prev = 'x';
      continue;
    }
    if (!/\s/.test(c)) prev = (prev + c).slice(-20);
    i++;
  }
  return out;
}

function corpus() {
  const files = [];
  const walk = (d) => {
    for (const f of readdirSync(d).sort()) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith('.test.js') && p !== fileURLToPath(import.meta.url)) files.push(p);
    }
  };
  walk(TESTS);
  const seen = new Set();
  const programs = [];
  for (const f of files) {
    for (const src of literals(readFileSync(f, 'utf8'))) {
      if (src.length < 8 || !/[=@]/.test(src) || seen.has(src)) continue;
      seen.add(src);
      try { compile(extract(src).ast, { target: 'js' }); programs.push(src); } catch { /* not a program on its own */ }
    }
  }
  return programs;
}

// ── Mutations ───────────────────────────────────────────────────────────────

const STRAYS = ['@', '#', '*', '&', '+', ':', '|', '**', 'zz', '.', '!', ',', '=', '->', '?'];
const LINE = new Set(['NEWLINE', 'BLOCK_SEP']);
const kindOf = (t) => (t ? t.type + ':' + (t.value ?? '') : '');

// A string token's own text: up to the first closing quote the lexer reads back as that string,
// never the comment after it (`"world" \`); a string may hold a `\`, so a comment's pattern can't
// find where it ends.
function stringText(text, t) {
  for (let i = 1; i < text.length; i++) {
    if (text[i] !== text[0]) continue;
    let toks;
    try { toks = tokenize(text.slice(0, i + 1)); } catch { continue; }
    if (toks[0]?.type === t.type && toks[0].value === t.value) return text.slice(0, i + 1);
  }
  return text.replace(/\s+$/, '');
}

// Each token's text in the source: up to the next token, without trailing space or a comment.
function segments(src, toks) {
  return toks.slice(0, -1).map((t, k) => {
    let text = src.slice(t.start, toks[k + 1].start);
    if (LINE.has(t.type)) text = text.match(/^[^\n;]*[\n;]/)?.[0] ?? text;
    else if (t.type !== 'STRING' && t.type !== 'INTERP_STRING') text = text.replace(/\s*\\(?=[\s\\]|$).*$/s, '').replace(/\s+$/, '');
    else text = stringText(text, t);
    return { ...t, end: t.start + text.length, text, prev: k ? kindOf(toks[k - 1]) : '^', next: kindOf(toks[k + 1]) || '$' };
  }).filter((t, k, all) => t.text.length && (k === all.length - 1 || t.start < all[k + 1].start));
}

function mutate(src, rand) {
  const seg = segments(src, tokenize(src));
  const k = Math.floor(rand() * seg.length);
  const t = seg[k];
  const kind = ['delete', 'duplicate', 'swap', 'insert'][Math.floor(rand() * 4)];
  if (!t) return null;
  const at = { kind, type: t.type, text: t.text, start: t.start, prev: t.prev, next: t.next };
  if (kind === 'delete') return { ...at, out: src.slice(0, t.start) + src.slice(t.end) };
  if (kind === 'duplicate') return { ...at, out: src.slice(0, t.end) + (LINE.has(t.type) ? '' : ' ') + t.text + src.slice(t.end) };
  if (kind === 'swap') {
    const u = seg[k + 1];
    if (!u) return null;
    return { ...at, withType: u.type, out: src.slice(0, t.start) + u.text + src.slice(t.end, u.start) + t.text + src.slice(u.end) };
  }
  const stray = STRAYS[Math.floor(rand() * STRAYS.length)];
  return { ...at, stray, out: src.slice(0, t.start) + stray + ' ' + src.slice(t.start) };
}

const signature = (toks) => toks.map(t => `${t.type}:${t.value ?? ''}`).join(' ');
const astJson = (ast) => JSON.stringify(ast, (k, v) => (k === 'loc' ? undefined : v));

// What a mutant is: 'rejected', or the outcome to classify.
function judge(src, m) {
  let toks;
  try { toks = tokenize(m.out); } catch { return 'rejected'; }
  if (signature(toks) === signature(tokenize(src))) return 'same-tokens';
  let ast;
  try { ast = parse(toks); } catch (e) { return /^Parser bug/.test(e.message) ? `parser bug: ${e.message}` : 'rejected'; }
  const same = astJson(ast) === astJson(parse(tokenize(src)));
  try { compile(ast, { target: 'js' }); } catch (e) { return /^Parser bug/.test(e.message) ? `parser bug: ${e.message}` : 'rejected'; }
  return same ? 'same-ast' : 'different-ast';
}

// ── Accepted equivalences ───────────────────────────────────────────────────

const ty = (s) => s.split(':')[0];
const BRACKETS = ['LBRACE', 'LPAREN', 'LBRACKET', 'RBRACE', 'RPAREN', 'RBRACKET', 'COMMA'];
const SEPARATORS = ['COMMA', 'NEWLINE', 'BLOCK_SEP', 'LPAREN', 'RPAREN', 'LBRACE', 'RBRACE', 'LBRACKET', 'RBRACKET'];
const SIGILS = {
  '*': 'a cell, a ref, a class or a factory', '@': 'a public name', '->': 'a function', ':': 'a named param or a rename',
  '?': 'an optional field or a predicate name', '!': 'a writing name', '.': 'a silent name', '&': 'a function reference',
};

// The equivalence a mutant that compiled falls under, or null.
function accepted(m, outcome, src) {
  const lineOnly = LINE.has(m.type) && (m.kind !== 'swap' || LINE.has(m.withType));
  const lineSwap = m.kind === 'swap' && (LINE.has(m.type) || LINE.has(m.withType));
  const [p, n] = [ty(m.prev), ty(m.next)];
  if (outcome === 'same-tokens') return lineOnly ? 'blank lines collapse' : null;
  if (outcome === 'same-ast') {
    if (LINE.has(m.type) && (m.kind === 'duplicate' || (m.type === 'BLOCK_SEP' && m.kind === 'delete'))) return 'a blank line that ends nothing';
    if (lineSwap && (BRACKETS.includes(m.type) || BRACKETS.includes(m.withType))) return 'a line break beside a bracket or comma';
    if (lineSwap) return 'a line break moved across a token at a line\'s edge';
    if (lineOnly) {
      if (p === '^' || n === '$' || n === 'EOF') return 'line breaks at the edge of a file';
      if (['LBRACE', 'LPAREN', 'LBRACKET', 'COMMA', 'EQUALS', '->'].includes(p) || ['RBRACE', 'RPAREN', 'RBRACKET', 'COMMA', 'EQUALS', 'LBRACE'].includes(n)) return 'a line break beside a bracket, comma or opener';
      if (m.prev === 'KEYWORD:return') return 'a return\'s value may be on the next line';
      if (m.next.startsWith('KEYWORD:else')) return 'a line break before `else` is whitespace';
      if (n === 'DOT' || p === 'DOT') return 'a lineal body\'s `.` may end its last line';
      if (m.kind === 'delete' && (LINE.has(p) || LINE.has(n))) return 'a line break beside another (`;` is one) is one break';
    }
    // The same AST: a paren group's clause whose param's type is deleted takes the one the group's
    // other heads share for it (src/clause_lists.js lowerClauseList), `(a, b Integer)` beside `0 -> …`.
    if (m.kind === 'delete' && m.type === 'IDENT' && p === 'IDENT' && ['COMMA', 'RPAREN'].includes(n)) return "an overload's untyped head takes the type its other heads share";
    if (m.type === 'EQUALS' && m.kind === 'duplicate') return '`= =` is the explicit empty params';
    // The same AST: the `=` after a lineal `=`, its line break between, can only be the empty params.
    if (m.kind === 'insert' && m.stray === '=' && (p === 'EQUALS' || m.type === 'EQUALS' || LINE.has(p))) return '`= =` is the explicit empty params';
    if (m.kind === 'delete' && m.type === 'EQUALS' && (p === 'EQUALS' || n === 'EQUALS' || LINE.has(p) && ty(m.next) === 'EQUALS')) return '`= =` is the explicit empty params';
    if (m.kind === 'delete' && m.type === 'HASH_IDENT' && m.prev === 'KEYWORD:end') return '`end`\'s label is optional';
    if (m.kind === 'insert' && m.stray === '#' && m.prev === 'KEYWORD:end' && m.type === 'AT') return 'a closer `end@x` is also written `end#@x`';
    if (m.kind === 'delete' && m.type === 'DOT' && /^\s*end\b/.test(src.slice(m.start + m.text.length))) return 'a lineal body ends at `.` or `end`: `.` then `end` is one end';
    if (LINE.has(m.type) && m.kind === 'delete' && /\\(?=\s|$)[^\n]*$/.test(src.slice(0, m.start))) return 'a line break deleted after a comment comments out what follows, here what has no weight';
    if (m.kind === 'insert' && m.stray === ',' && (['RPAREN', 'RBRACE', 'RBRACKET', 'EQUALS'].includes(m.type) || LINE.has(m.type))) return 'a trailing comma';
    if (m.kind === 'delete' && m.type === 'COMMA' && /^\s*[)\]}]/.test(src.slice(m.start + m.text.length))) return 'a trailing comma deleted';
    if (m.kind === 'swap' && m.type === 'COMMA' && (m.withType === 'RBRACKET' || m.withType === 'RPAREN' || m.withType === 'RBRACE')) return 'a trailing comma moved past its bracket is still a trailing comma';
    if (m.kind === 'delete' && m.type === 'COMMA' && /^\s*[)\]}]/.test(src.slice(m.start + m.text.length))) return 'a trailing comma is optional';
    if (m.kind === 'swap' && m.type === 'RPAREN' && m.withType === 'COMMA') return "a function written after a call's parens is its last arg: `f(a), (v) -> …` is `f(a,) (v) -> …`, a trailing comma";
    if (m.kind === 'insert' && m.stray === '->' && ['LBRACE', 'STAR'].includes(m.type)) return '`->` before a body is optional';
    if (m.kind === 'delete' && m.type === '->' && (n === 'LBRACE' || n === 'LPAREN' || n === 'STAR')) return '`->` before a body or a signature\'s returns is optional';
    if (m.kind === 'delete' && m.type === 'KEYWORD' && m.text === 'return') return n === 'SIGIL' ? 'a sigil tail is its reply: `:x` is `return :x`' : '`return` is optional before a tail value';
    if (m.kind === 'delete' && m.type === 'KEYWORD' && m.text === 'catch' && n === 'HASH_IDENT') return 'a block label is its catch: `#x { … }` is `catch #x { … }` (notes/catch-2026-03-30.md, 5)';
    if (m.kind === 'delete' && m.type === 'KEYWORD' && m.text === 'self') return 'in a `!` function, a bare `return` is `return self`';
    if (m.kind === 'delete' && m.type === 'IDENT' && n === 'RBRACE' && LINE.has(p)
      && new RegExp(`(^|[\\s{;])${m.text}(\\s+[^\\n=]*)?\\s*=[^=][^\\n]*[\\n;]\\s*$`).test(src.slice(0, m.start))) return 'a bind is its left-hand side: a body ending `x = v` then `x` ends on `x = v`';
    if (m.kind === 'delete' && m.type === 'COLON') return 'in a signature, `name: Type` is `name Type`';
    if (m.kind === 'swap' && m.type === 'IDENT' && m.withType === 'COLON') return 'a named destructure entry is `name: Type` or `:name Type`';
    if (m.kind === 'delete' && m.type === 'IDENT' && n === 'EQUALS') return 'a param\'s type may be inferred from its default';
    if (m.kind === 'delete' && m.type === 'IDENT' && p === 'IDENT' && /^[A-Z]/.test(m.text)) return 'an untyped head in a clause list takes the type the other heads for its argument share (src/clause_lists.js)';
    if (m.kind === 'delete' && m.type === 'IDENT' && /^[A-Z]/.test(m.text) && (n === 'COMMA' || n === 'RPAREN')) return 'an untyped name in a clause\'s head takes the type the other heads share (src/clause_lists.js)';
    if (m.kind === 'delete' && m.type === 'IDENT' && m.text === 'Function' && n === 'LPAREN') return 'the empty overload is `()` or `Function()` (notes/overloads-are-tuples-2026-12-15.md)';
    if (m.type === 'STAR' || m.stray === '*') return 'a header param\'s `*` grants writes; nothing here writes it';
    if (m.kind === 'swap' && m.type === 'LPAREN' && m.next === 'KEYWORD:not') return '`(not x)` and `not(x)` negate the same operand';
    if (m.kind === 'swap' && m.type === 'LPAREN' && ty(m.next) === 'BANG') return '`(!x)` and `!(x)` negate the same operand';
    return null;
  }
  // A different program that compiles.
  if (m.kind === 'delete' && m.type === 'AT') return 'a name without `@` is the private name';
  if (m.kind === 'delete' && m.type === 'COMMA' && p === 'NUMBER' && n === 'NUMBER' && /\d$/.test(src.slice(0, m.start)) && /^\d/.test(src.slice(m.start + m.text.length))) return 'a comma deleted between digits joins them into one number';
  if (m.kind === 'delete' && !SEPARATORS.includes(m.type)) return 'deleting an optional part (an annotation, a sigil, an argument, a value) leaves another program; arity isn\'t checked yet';
  if (m.kind === 'insert' && SIGILS[m.stray]) return `inserting \`${m.stray}\` makes ${SIGILS[m.stray]}`;
  if (m.kind === 'insert' && m.stray === 'zz') return 'a name inserted renames, or starts a lineal declaration';
  if (m.kind === 'insert' && m.stray === ',' && (['RPAREN', 'RBRACE', 'RBRACKET', 'EQUALS'].includes(m.type) || LINE.has(m.type))) return 'a trailing comma, or `a, = x` destructuring the first';
  if (m.kind === 'insert' && m.stray === '=' && (p === 'EQUALS' || LINE.has(m.type))) return '`= =` is the explicit empty params, or a line opens a lineal body';
  if (m.kind === 'swap' && (m.type === 'COMMA' || m.withType === 'COMMA')) return 'a comma moved to a list\'s end is a trailing comma';
  if (LINE.has(m.type) && m.kind === 'duplicate') return 'a blank line ends a lineal body';
  if (m.type === 'BLOCK_SEP' && m.kind === 'delete') return 'a blank line deleted joins what follows to a lineal body';
  if (LINE.has(m.type) && m.kind === 'delete' && p === 'DOT') return 'a `.` then a name on the same line is member access';
  if (LINE.has(m.type) && m.kind === 'delete' && /\\(?=\s|$)[^\n]*$/.test(src.slice(0, m.start))) return 'a line break deleted after a comment comments out what follows';
  if (m.kind === 'insert' && m.stray === '+' && LINE.has(m.type)) return 'a line ending in an operator continues on the next';
  if ((m.kind === 'swap' || m.kind === 'duplicate') && !SEPARATORS.includes(m.type) && !SEPARATORS.includes(m.withType ?? 'x')) return 'a swap or duplication that rearranges into another program: names, args and types reorder';
  if (lineSwap || (m.kind === 'swap' && (BRACKETS.includes(m.type) || BRACKETS.includes(m.withType)))) return 'a line break or bracket moved splits or joins into another program';
  return null;
}

// ── The run ──────────────────────────────────────────────────────────────────

describe('mutants of valid programs', () => {
  it(`are rejected, or fall under an accepted equivalence (seed ${SEED})`, () => {
    const rand = rng(SEED);
    const programs = corpus();
    const sample = PROGRAMS >= programs.length ? programs : Array.from({ length: PROGRAMS }, () => programs[Math.floor(rand() * programs.length)]);
    const unaccepted = [];
    for (const src of sample) {
      for (let i = 0; i < PER_PROGRAM; i++) {
        const m = mutate(src, rand);
        if (!m || m.out === src) continue;
        const outcome = judge(src, m);
        if (outcome === 'rejected') continue;
        if (!outcome.startsWith('parser bug') && accepted(m, outcome, src)) continue;
        unaccepted.push({ outcome, mutation: `${m.kind} ${m.type} '${m.text}'${m.stray ? ` with '${m.stray}'` : ''}`, program: src, mutant: m.out });
      }
    }
    if (unaccepted.length) {
      // Where the mutant differs, with a little of the program around it.
      const around = (u) => {
        let a = 0;
        while (u.program[a] === u.mutant[a]) a++;
        const from = Math.max(0, a - 80);
        return `--- program\n${u.program.slice(from, a + 80)}\n--- mutant\n${u.mutant.slice(from, a + 80)}`;
      };
      const shown = unaccepted.slice(0, +(process.env.MUTATION_SHOW || 5)).map(u => `${u.outcome}: ${u.mutation}\n${around(u)}`).join('\n\n');
      throw new Error(`${unaccepted.length} mutants compiled with no accepted equivalence (MUTATION_SEED=${SEED}):\n\n${shown}`);
    }
  }, 600000);
});
