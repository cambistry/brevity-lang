// method_tables.js — Table-driven method dispatch for JS codegen
//
// Each entry: ({ s, expr, genArg }) => string
//   s       — generated subject expression
//   expr    — full AST node (for inspecting arg types)
//   genArg  — (i) => string, lazily generates expr.args[i]

// A Blob is its bytes, a \`Uint8Array\` (notes/typed-tree-target-values-2026-12-15.md); a Text given
// where a Blob is wanted is its UTF-8 (_bv_blob_of). A method on its bytes works on them; one on
// its text (a pattern, a trim, a split) on its UTF-8 read, made bytes again.
const B = (x) => `_bv_blob_of(${x})`;
const textOf = (x) => `_bv_dec.decode(${B(x)})`;
const bytesOf = (x) => `_bv_enc.encode(${x})`;
// A needle: a pattern, or a Blob's text.
const needle = (expr, genArg) => (expr.args[1].type === 'RegexLiteral' ? genArg(1) : textOf(genArg(1)));
export const JS_BLOB_METHODS = {
  'size':        ({ s }) => `BigInt(${B(s)}.length)`,
  'empty?':      ({ s }) => `(${B(s)}.length === 0)`,
  'repeat':      ({ s, genArg }) => `_bv_blob_concat(...Array(Number(${genArg(1)})).fill(${B(s)}))`,
  'reverse':     ({ s }) => `${B(s)}.slice().reverse()`,
  'first':       ({ s }) => `${B(s)}.slice(0, 1)`,
  'last':        ({ s }) => `_bv_blob_last(${B(s)})`,
  'slice':       ({ s, expr, genArg }) => {
    const start = genArg(1);
    const end = expr.args[2] ? genArg(2) : undefined;
    return end ? `${B(s)}.slice(Number(${start}), Number(${end}))` : `${B(s)}.slice(Number(${start}))`;
  },
  // take/from clamp at receiver length the same way slice does.
  'take':        ({ s, genArg }) => `${B(s)}.slice(0, Number(${genArg(1)}))`,
  'from':        ({ s, genArg }) => `${B(s)}.slice(Number(${genArg(1)}))`,
  'contains':    ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.test(${textOf(s)})`;
    return `(_bv_blob_index_of(${B(s)}, ${B(genArg(1))}) >= 0)`;
  },
  'starts_with': ({ s, expr, genArg }) => {
    const n = expr.args[1];
    if (n.type === 'RegexLiteral') return `${textOf(s)}.match(new RegExp("^(?:" + ${JSON.stringify(n.pattern)} + ")", ${JSON.stringify(n.flags)})) !== null`;
    return `_bv_blob_starts(${B(s)}, ${B(genArg(1))})`;
  },
  'ends_with':   ({ s, expr, genArg }) => {
    const n = expr.args[1];
    if (n.type === 'RegexLiteral') return `${textOf(s)}.match(new RegExp("(?:" + ${JSON.stringify(n.pattern)} + ")$", ${JSON.stringify(n.flags)})) !== null`;
    return `_bv_blob_starts(${B(s)}.slice().reverse(), ${B(genArg(1))}.slice().reverse())`;
  },
  'index_of':    ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `_bv_blob_index_of_re(${textOf(s)}, ${genArg(1)})`;
    return `_bv_blob_index_of(${B(s)}, ${B(genArg(1))})`;
  },
  'before':      ({ s, expr, genArg }) => bytesOf(`_bv_text_before(${textOf(s)}, ${needle(expr, genArg)})`),
  'after':       ({ s, expr, genArg }) => bytesOf(`_bv_text_after(${textOf(s)}, ${needle(expr, genArg)})`),
  'trim':        ({ s }) => bytesOf(`${textOf(s)}.trim()`),
  'trim_start':  ({ s }) => bytesOf(`${textOf(s)}.trimStart()`),
  'trim_end':    ({ s }) => bytesOf(`${textOf(s)}.trimEnd()`),
  'replace':     ({ s, expr, genArg }) => {
    const old = expr.args[1];
    if (old.type === 'RegexLiteral') {
      const flags = old.flags.includes('g') ? old.flags : old.flags + 'g';
      return bytesOf(`${textOf(s)}.replace(/${old.pattern}/${flags}, ${textOf(genArg(2))})`);
    }
    return `_bv_blob_replace_all(${B(s)}, ${B(genArg(1))}, ${B(genArg(2))})`;
  },
  'replace_first': ({ s, expr, genArg }) => {
    const old = expr.args[1];
    const rep = textOf(genArg(2));
    if (old.type === 'RegexLiteral') {
      const flags = old.flags.replace('g', '');
      return bytesOf(`${textOf(s)}.replace(/${old.pattern}/${flags}, ${rep})`);
    }
    return bytesOf(`${textOf(s)}.replace(${textOf(genArg(1))}, ${rep})`);
  },
  'split':       ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `_List.from(${textOf(s)}.split(${genArg(1)}).map(p => ${bytesOf('p')}))`;
    return `_List.from(_bv_blob_split(${B(s)}, ${B(genArg(1))}))`;
  },
  'lines':       ({ s }) => `_List.from(${textOf(s)}.split(/\\r?\\n/).map(p => ${bytesOf('p')}))`,
  'concat':      ({ s, genArg }) => `_bv_blob_concat(${B(s)}, ${B(genArg(1))})`,
  'append':      ({ s, genArg }) => `_bv_blob_concat(${B(s)}, ${B(genArg(1))})`,
  'prepend':     ({ s, genArg }) => `_bv_blob_concat(${B(genArg(1))}, ${B(s)})`,
  'at':          ({ s, genArg }) => `BigInt(${B(s)}[Number(${genArg(1)})])`,
  'zeros':       ({ s }) => `new Uint8Array(Number(${s}))`,
  'from_hex':    ({ s }) => `_bv_blob_from_hex(${s})`,
  'to_hex':      ({ s }) => `_bv_blob_to_hex(${B(s)})`,
  'from_base64': ({ s }) => `_bv_blob_unb64(${s})`,
  'to_base64':   ({ s }) => `_bv_blob_b64(${B(s)})`,
  'from_utf8':   ({ s }) => bytesOf(s),
  'to_utf8':     ({ s }) => textOf(s),
  'xor':         ({ s, genArg }) => `_bv_blob_xor(${B(s)}, ${B(genArg(1))})`,
  'constant_time_equals': ({ s, genArg }) => `_bv_blob_ct_eq(${B(s)}, ${B(genArg(1))})`,
};

export const JS_TEXT_METHODS = {
  'upper':       ({ s }) => `${s}.toUpperCase()`,
  'lower':       ({ s }) => `${s}.toLowerCase()`,
  'reverse':     ({ s }) => `[...${s}].reverse().join('')`,
  'first':       ({ s }) => `([...${s}][0] ?? "")`,
  'last':        ({ s }) => `([...${s}].at(-1) ?? "")`,
  'slice':       ({ s, expr, genArg }) => {
    const start = genArg(1);
    const end = expr.args[2] ? genArg(2) : undefined;
    return end ? `[...${s}].slice(Number(${start}), Number(${end})).join('')` : `[...${s}].slice(Number(${start})).join('')`;
  },
  // take/from clamp at receiver length via Array.prototype.slice's natural semantics.
  'take':        ({ s, genArg }) => `[...${s}].slice(0, Number(${genArg(1)})).join('')`,
  'from':        ({ s, genArg }) => `[...${s}].slice(Number(${genArg(1)})).join('')`,
  'index_of':    ({ s, genArg }) => `_bv_text_index_of(${s}, ${genArg(1)})`,
  'contains':    ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.test(${s})`;
    return `${s}.includes(${genArg(1)})`;
  },
  'starts_with': ({ s, expr, genArg }) => {
    const needle = expr.args[1];
    if (needle.type === 'RegexLiteral') return `${s}.match(new RegExp("^(?:" + ${JSON.stringify(needle.pattern)} + ")", ${JSON.stringify(needle.flags)})) !== null`;
    return `${s}.startsWith(${genArg(1)})`;
  },
  'ends_with':   ({ s, expr, genArg }) => {
    const needle = expr.args[1];
    if (needle.type === 'RegexLiteral') return `${s}.match(new RegExp("(?:" + ${JSON.stringify(needle.pattern)} + ")$", ${JSON.stringify(needle.flags)})) !== null`;
    return `${s}.endsWith(${genArg(1)})`;
  },
  'replace':     ({ s, expr, genArg }) => {
    const old = expr.args[1];
    const rep = genArg(2);
    if (old.type === 'RegexLiteral') {
      const flags = old.flags.includes('g') ? old.flags : old.flags + 'g';
      return `${s}.replace(/${old.pattern}/${flags}, ${rep})`;
    }
    return `_bv_replace_all(${s}, ${genArg(1)}, ${rep}, _bv_scalars)`;
  },
  'replace_first': ({ s, expr, genArg }) => {
    const old = expr.args[1];
    const rep = genArg(2);
    if (old.type === 'RegexLiteral') {
      const flags = old.flags.replace('g', '');
      return `${s}.replace(/${old.pattern}/${flags}, ${rep})`;
    }
    return `${s}.replace(${genArg(1)}, ${rep})`;
  },
  'empty?':      ({ s }) => `(${s}.length === 0)`,
  'repeat':      ({ s, genArg }) => `${s}.repeat(Number(${genArg(1)}))`,
  'trim':        ({ s }) => `${s}.trim()`,
  'trim_start':  ({ s }) => `${s}.trimStart()`,
  'trim_end':    ({ s }) => `${s}.trimEnd()`,
  'before':      ({ s, genArg }) => `_bv_text_before(${s}, ${genArg(1)})`,
  'after':       ({ s, genArg }) => `_bv_text_after(${s}, ${genArg(1)})`,
  'split':       ({ s, genArg }) => `_List.from(_bv_split(${s}, ${genArg(1)}, _bv_scalars))`,
  'lines':       ({ s }) => `_List.from(${s}.split(/\\r?\\n/))`,
  'concat':      ({ s, genArg }) => `(${s} + ${genArg(1)})`,
  'append':      ({ s, genArg }) => `(${s} + ${genArg(1)})`,
  'prepend':     ({ s, genArg }) => `(${genArg(1)} + ${s})`,
  'at':          ({ s, genArg }) => `([...${s}][Number(${genArg(1)})] ?? "")`,
};

export const JS_GRAPHEME_METHODS = {
  'size':        ({ s }) => `BigInt(_bv_graphemes(${s}).length)`,
  'empty?':      ({ s }) => `(${s}.length === 0)`,
  'first':       ({ s }) => `(_bv_graphemes(${s})[0] ?? "")`,
  'last':        ({ s }) => `(_bv_graphemes(${s}).at(-1) ?? "")`,
  'reverse':     ({ s }) => `_bv_graphemes(${s}).reverse().join('')`,
  'repeat':      ({ s, genArg }) => `${s}.repeat(Number(${genArg(1)}))`,
  'slice':       ({ s, expr, genArg }) => {
    const start = genArg(1);
    const end = expr.args[2] ? genArg(2) : undefined;
    return end ? `_bv_graphemes(${s}).slice(Number(${start}), Number(${end})).join('')` : `_bv_graphemes(${s}).slice(Number(${start})).join('')`;
  },
  // take/from operate on grapheme clusters; clamp via Array.prototype.slice.
  'take':        ({ s, genArg }) => `_bv_graphemes(${s}).slice(0, Number(${genArg(1)})).join('')`,
  'from':        ({ s, genArg }) => `_bv_graphemes(${s}).slice(Number(${genArg(1)})).join('')`,
  'trim':        ({ s }) => `${s}.trim()`,
  'trim_start':  ({ s }) => `${s}.trimStart()`,
  'trim_end':    ({ s }) => `${s}.trimEnd()`,
  'contains':    ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.test(${s})`;
    return `${s}.includes(${genArg(1)})`;
  },
  'starts_with': ({ s, expr, genArg }) => {
    const needle = expr.args[1];
    if (needle.type === 'RegexLiteral') return `${s}.match(new RegExp("^(?:" + ${JSON.stringify(needle.pattern)} + ")", ${JSON.stringify(needle.flags)})) !== null`;
    return `${s}.startsWith(${genArg(1)})`;
  },
  'ends_with':   ({ s, expr, genArg }) => {
    const needle = expr.args[1];
    if (needle.type === 'RegexLiteral') return `${s}.match(new RegExp("(?:" + ${JSON.stringify(needle.pattern)} + ")$", ${JSON.stringify(needle.flags)})) !== null`;
    return `${s}.endsWith(${genArg(1)})`;
  },
  'index_of':    ({ s, genArg }) => `_bv_grapheme_index_of(${s}, ${genArg(1)})`,
  'before':      ({ s, genArg }) => `_bv_text_before(${s}, ${genArg(1)})`,
  'after':       ({ s, genArg }) => `_bv_text_after(${s}, ${genArg(1)})`,
  'replace':     ({ s, expr, genArg }) => {
    const old = expr.args[1];
    const rep = genArg(2);
    if (old.type === 'RegexLiteral') {
      const flags = old.flags.includes('g') ? old.flags : old.flags + 'g';
      return `${s}.replace(/${old.pattern}/${flags}, ${rep})`;
    }
    return `_bv_replace_all(${s}, ${genArg(1)}, ${rep}, _bv_graphemes)`;
  },
  'replace_first': ({ s, expr, genArg }) => {
    const old = expr.args[1];
    const rep = genArg(2);
    if (old.type === 'RegexLiteral') {
      const flags = old.flags.replace('g', '');
      return `${s}.replace(/${old.pattern}/${flags}, ${rep})`;
    }
    return `${s}.replace(${genArg(1)}, ${rep})`;
  },
  'split':       ({ s, genArg }) => `_List.from(_bv_split(${s}, ${genArg(1)}, _bv_graphemes))`,
  'lines':       ({ s }) => `_List.from(${s}.split(/\\r?\\n/))`,
  'concat':      ({ s, genArg }) => `(${s} + ${genArg(1)})`,
  'append':      ({ s, genArg }) => `(${s} + ${genArg(1)})`,
  'prepend':     ({ s, genArg }) => `(${genArg(1)} + ${s})`,
  'at':          ({ s, genArg }) => `(_bv_graphemes(${s})[Number(${genArg(1)})] ?? "")`,
};

// List methods. The receiver `s` is a cons-cell list ({head, tail}) or null for empty.
// All helpers live in LIST_PREAMBLE; this table just dispatches by name.
export const JS_LIST_METHODS = {
  'size':          ({ s }) => `_bv_list_size(${s})`,
  'empty?':        ({ s }) => `_L_END(${s})`,
  'first':         ({ s }) => `(_L_END(${s}) ? null : ${s}.head)`,
  'last':          ({ s }) => `_bv_list_last(${s})`,
  'at':            ({ s, genArg }) => `_bv_list_at(${s}, Number(${genArg(1)}))`,
  'slice':         ({ s, expr, genArg }) => {
    const start = `Number(${genArg(1)})`;
    const end = expr.args[2] ? `Number(${genArg(2)})` : 'null';
    return `_bv_list_slice(${s}, ${start}, ${end})`;
  },
  'take':          ({ s, genArg }) => `_bv_list_take(${s}, Number(${genArg(1)}))`,
  'from':          ({ s, genArg }) => `_bv_list_from(${s}, Number(${genArg(1)}))`,
  'before':        ({ s, genArg }) => `_bv_list_before(${s}, ${genArg(1)})`,
  'after':         ({ s, genArg }) => `_bv_list_after(${s}, ${genArg(1)})`,
  'index_of':      ({ s, genArg }) => `_bv_list_index_of(${s}, ${genArg(1)})`,
  'contains':      ({ s, genArg }) => `_bv_list_contains(${s}, ${genArg(1)})`,
  'starts_with':   ({ s, genArg }) => `_bv_list_starts_with(${s}, ${genArg(1)})`,
  'ends_with':     ({ s, genArg }) => `_bv_list_ends_with(${s}, ${genArg(1)})`,
  'reverse':       ({ s }) => `_bv_list_reverse(${s})`,
  'repeat':        ({ s, genArg }) => `_bv_list_repeat(${s}, Number(${genArg(1)}))`,
  // `s` is its first Integer: the end alone, else the start.
  'range':         ({ s, expr, genArg }) => (expr.args.length === 1 ? `_bv_list_range(0n, ${s}, 1n)` : `_bv_list_range(${s}, ${genArg(1)}, ${expr.args[2] ? genArg(2) : '1n'})`),
  'replace':       ({ s, genArg }) => `_bv_list_replace(${s}, ${genArg(1)}, ${genArg(2)}, true)`,
  'replace_first': ({ s, genArg }) => `_bv_list_replace(${s}, ${genArg(1)}, ${genArg(2)}, false)`,
  'concat':        ({ s, expr, genArg }) => {
    // Variadic: fold pairwise from the receiver across all extra list args.
    let out = s;
    for (let i = 1; i < expr.args.length; i++) out = `_bv_list_concat(${out}, ${genArg(i)})`;
    return out;
  },
  'append':        ({ s, genArg }) => `_bv_list_append(${s}, ${genArg(1)})`,
  'prepend':       ({ s, genArg }) => `_bv_list_prepend(${s}, ${genArg(1)})`,
  'flatten':       ({ s }) => `_bv_list_flatten(${s})`,
  'unique':        ({ s }) => `_bv_list_unique(${s})`,
  'sort':          ({ s, expr, genArg }) => expr.args[1] ? `_bv_list_sort(${s}, ${genArg(1)})` : `_bv_list_sort(${s})`,
  'join':          ({ s, genArg }) => `_bv_list_join(${s}, ${genArg(1)})`,
};

// Dispatch helper — shared across all three types
export function dispatchMethod(table, typeName, expr, subject, genArg) {
  const handler = table[expr.method];
  if (!handler) throw new Error(`Unknown ${typeName} method: ${expr.method}`);
  return handler({ s: subject, expr, genArg });
}

// A Map's functions (src/map_methods.js), on the js Map that holds it (runtime/map.js): each
// given its args' code, the Map's first.
export const JS_MAP_METHODS = {
  'size':   (m) => `BigInt(${m}.size)`,
  'empty?': (m) => `(${m}.size === 0)`,
  'has?':   (m, k) => `${m}.has(${k})`,
  'keys':   (m) => `_List.from(_bv_map_entries(${m}).map(p => p[0]))`,
  'values': (m) => `_List.from(_bv_map_entries(${m}).map(p => p[1]))`,
  'get':    (m, k) => `_bv_map_get(${m}, ${k})`,
  'put':    (m, k, v) => `_bv_map_put(${m}, ${k}, ${v})`,
  'remove': (m, k) => `_bv_map_remove(${m}, ${k})`,
};
