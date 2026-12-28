// method_tables.js — Table-driven method dispatch for Rust codegen
//
// Each entry: ({ s, expr, genArg, intFromI64, intToUsize }) => string
//   s          — generated subject expression (already Value-unwrapped)
//   expr       — full AST node (for inspecting arg types)
//   genArg     — (i) => string, lazily generates expr.args[i]
//   intFromI64 — helper from int_repr.js
//   intToUsize — helper from int_repr.js

// A Blob is its bytes, a `BvBlob` (notes/rust-typed-slots-hold-natives-2026-12-16.md); `s` is
// them. An operand given where a Blob is wanted is its bytes (`bv_bytes`: a Text's, its UTF-8). A
// function on its bytes works on them; one on its text (a pattern, a trim, a split) on its UTF-8
// read (`bv_blob_text`), made bytes again, as js's are.
const B = (x) => `(${x}).bv_bytes()`;
const textOf = (x) => `bv_blob_text(&${x})`;
const bytesOf = (x) => `BvBlob(${x}.into_bytes())`;
// A needle: a pattern, or a Blob's text.
const needle = (expr, genArg) => (expr.args[1].type === 'RegexLiteral' ? genArg(1) : `&*${textOf(B(genArg(1)))}`);
export const RUST_BLOB_METHODS = {
  'size':        ({ s, intFromI64 }) => intFromI64(`(${s}.len() as i64)`),
  'empty?':      ({ s }) => `${s}.is_empty()`,
  'repeat':      ({ s, genArg, intToUsize }) => `BvBlob(${s}.repeat(${intToUsize(genArg(1))}))`,
  'reverse':     ({ s }) => `BvBlob(${s}.iter().rev().copied().collect())`,
  'first':       ({ s }) => `BvBlob(${s}.iter().take(1).copied().collect())`,
  'last':        ({ s }) => `BvBlob(${s}.last().map_or(vec![], |b| vec![*b]))`,
  'slice':       ({ s, expr, genArg, intToUsize }) => {
    const start = genArg(1);
    if (expr.args[2]) {
      const end = genArg(2);
      return `BvBlob((${s})[${intToUsize(start)}..${intToUsize(end)}].to_vec())`;
    }
    return `BvBlob((${s})[${intToUsize(start)}..].to_vec())`;
  },
  // take/from clamp at receiver length to avoid Rust's out-of-bound panic.
  'take':        ({ s, genArg, intToUsize }) => `BvBlob(${s}.iter().take(${intToUsize(genArg(1))}).copied().collect())`,
  'from':        ({ s, genArg, intToUsize }) => `BvBlob(${s}.iter().skip(${intToUsize(genArg(1))}).copied().collect())`,
  'contains':    ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.is_match(&${textOf(s)})`;
    return `bv_blob_find(&${s}, &${B(genArg(1))}).is_some()`;
  },
  'starts_with': ({ s, expr, genArg }) => {
    const n = expr.args[1];
    if (n.type === 'RegexLiteral') return `Regex::new(&format!("^(?:{})", ${JSON.stringify(n.pattern)})).unwrap().is_match(&${textOf(s)})`;
    return `${s}.starts_with(&${B(genArg(1))})`;
  },
  'ends_with':   ({ s, expr, genArg }) => {
    const n = expr.args[1];
    if (n.type === 'RegexLiteral') return `Regex::new(&format!("(?:{})$", ${JSON.stringify(n.pattern)})).unwrap().is_match(&${textOf(s)})`;
    return `${s}.ends_with(&${B(genArg(1))})`;
  },
  'index_of':    ({ s, expr, genArg, intFromI64 }) => {
    if (expr.args[1].type === 'RegexLiteral') return intFromI64(`${genArg(1)}.find(&${textOf(s)}).map_or(-1i64, |m| m.start() as i64)`);
    return intFromI64(`bv_blob_find(&${s}, &${B(genArg(1))}).map_or(-1i64, |i| i as i64)`);
  },
  'before':      ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return bytesOf(`(|_s: String| ${genArg(1)}.find(&_s).map_or(_s.clone(), |m| _s[..m.start()].to_string()))(${textOf(s)})`);
    return bytesOf(`(|_s: &str, _n: &str| _s.find(_n).map_or(_s.to_string(), |i| _s[..i].to_string()))(&${textOf(s)}, ${needle(expr, genArg)})`);
  },
  'after':       ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return bytesOf(`(|_s: String| ${genArg(1)}.find(&_s).map_or(String::new(), |m| _s[m.end()..].to_string()))(${textOf(s)})`);
    return bytesOf(`(|_s: &str, _n: &str| _s.find(_n).map_or(String::new(), |i| _s[i + _n.len()..].to_string()))(&${textOf(s)}, ${needle(expr, genArg)})`);
  },
  'trim':        ({ s }) => bytesOf(`${textOf(s)}.trim().to_string()`),
  'trim_start':  ({ s }) => bytesOf(`${textOf(s)}.trim_start().to_string()`),
  'trim_end':    ({ s }) => bytesOf(`${textOf(s)}.trim_end().to_string()`),
  'replace':     ({ s, expr, genArg }) => {
    const rep = `&*${textOf(B(genArg(2)))}`;
    if (expr.args[1].type === 'RegexLiteral') return bytesOf(`${genArg(1)}.replace_all(&${textOf(s)}, ${rep}).to_string()`);
    return bytesOf(`${textOf(s)}.replace(${needle(expr, genArg)}, ${rep})`);
  },
  'replace_first': ({ s, expr, genArg }) => {
    const rep = `&*${textOf(B(genArg(2)))}`;
    if (expr.args[1].type === 'RegexLiteral') return bytesOf(`${genArg(1)}.replacen(&${textOf(s)}, 1, ${rep}).to_string()`);
    return bytesOf(`${textOf(s)}.replacen(${needle(expr, genArg)}, ${rep}, 1)`);
  },
  'split':       ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `Value::Array(${genArg(1)}.split(&${textOf(s)}).map(|p| Value::Blob(p.as_bytes().to_vec())).collect::<Vec<_>>())`;
    return `Value::Array(${textOf(s)}.split(${needle(expr, genArg)}).map(|p| Value::Blob(p.as_bytes().to_vec())).collect::<Vec<_>>())`;
  },
  'lines':       ({ s }) => `Value::Array(${textOf(s)}.lines().map(|l| Value::Blob(l.as_bytes().to_vec())).collect::<Vec<_>>())`,
  'concat':      ({ s, genArg }) => `bv_blob_concat(&${s}, &${B(genArg(1))})`,
  'append':      ({ s, genArg }) => `bv_blob_concat(&${s}, &${B(genArg(1))})`,
  'prepend':     ({ s, genArg }) => `bv_blob_concat(&${B(genArg(1))}, &${s})`,
  'at':          ({ s, genArg, intFromI64, intToUsize }) => intFromI64(`((${s})[${intToUsize(genArg(1))}] as i64)`),
  'zeros':       ({ s, intToUsize }) => `BvBlob(vec![0u8; ${intToUsize(s)}])`,
  'from_hex':    ({ s }) => `bv_blob_from_hex(&${s})`,
  'to_hex':      ({ s }) => `bv_blob_to_hex(&${s})`,
  'from_base64': ({ s }) => `BvBlob(bv_base64_decode(&${s}))`,
  'to_base64':   ({ s }) => `bv_base64_encode(&${s})`,
  'from_utf8':   ({ s }) => `BvBlob(${s}.as_bytes().to_vec())`,
  'to_utf8':     ({ s }) => textOf(s),
  'xor':         ({ s, genArg }) => `bv_blob_xor(&${s}, &${B(genArg(1))})`,
  'constant_time_equals': ({ s, genArg }) => `bv_blob_ct_eq(&${s}, &${B(genArg(1))})`,
};

// Helper for Rust TextMethodExpr: wraps needle with .as_str() if it's a Value
function rustNeedle(genArg, needleNode) {
  const nv = genArg(1);
  const isNeedleVal = needleNode.type === 'RefRead' || needleNode.type === 'StateVar';
  return isNeedleVal ? `${nv}.as_str().unwrap_or("")` : nv;
}

export const RUST_TEXT_METHODS = {
  'upper':       ({ s }) => `${s}.to_uppercase()`,
  'lower':       ({ s }) => `${s}.to_lowercase()`,
  'trim':        ({ s }) => `${s}.trim().to_string()`,
  'trim_start':  ({ s }) => `${s}.trim_start().to_string()`,
  'trim_end':    ({ s }) => `${s}.trim_end().to_string()`,
  'empty?':      ({ s }) => `${s}.is_empty()`,
  'repeat':      ({ s, genArg, intToUsize }) => `${s}.repeat(${intToUsize(genArg(1))})`,
  'reverse':     ({ s }) => `${s}.chars().rev().collect::<String>()`,
  'first':       ({ s }) => `${s}.chars().next().map_or(String::new(), |c| c.to_string())`,
  'last':        ({ s }) => `${s}.chars().last().map_or(String::new(), |c| c.to_string())`,
  'slice':       ({ s, expr, genArg, intToUsize }) => {
    const start = genArg(1);
    if (expr.args[2]) {
      const end = genArg(2);
      return `${s}.chars().skip(${intToUsize(start)}).take(${intToUsize(`(&${end} - &${start})`)}).collect::<String>()`;
    }
    return `${s}.chars().skip(${intToUsize(start)}).collect::<String>()`;
  },
  // take/from clamp via chars iterator (skip/take don't panic on overflow).
  'take':        ({ s, genArg, intToUsize }) => `${s}.chars().take(${intToUsize(genArg(1))}).collect::<String>()`,
  'from':        ({ s, genArg, intToUsize }) => `${s}.chars().skip(${intToUsize(genArg(1))}).collect::<String>()`,
  'contains':    ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.is_match(&*(${s}))`;
    return `${s}.contains(&*${rustNeedle(genArg, expr.args[1])})`;
  },
  'starts_with': ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `Regex::new(&format!("^(?:{})", ${JSON.stringify(expr.args[1].pattern)})).unwrap().is_match(&*(${s}))`;
    return `${s}.starts_with(&*${rustNeedle(genArg, expr.args[1])})`;
  },
  'ends_with':   ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `Regex::new(&format!("(?:{})$", ${JSON.stringify(expr.args[1].pattern)})).unwrap().is_match(&*(${s}))`;
    return `${s}.ends_with(&*${rustNeedle(genArg, expr.args[1])})`;
  },
  'index_of':    ({ s, expr, genArg, intFromI64 }) => {
    if (expr.args[1].type === 'RegexLiteral') {
      return intFromI64(`${genArg(1)}.find(&*(${s})).map_or(-1i64, |m| ${s}[..m.start()].chars().count() as i64)`);
    }
    const ns = rustNeedle(genArg, expr.args[1]);
    return intFromI64(`${s}.find(&*${ns}).map_or(-1i64, |i| ${s}[..i].chars().count() as i64)`);
  },
  'before':      ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.find(&*(${s})).map_or(${s}.to_string(), |m| ${s}[..m.start()].to_string())`;
    const nv = genArg(1);
    return `(|_s: &str, _n: &str| _s.find(_n).map_or(_s.to_string(), |i| _s[..i].to_string()))(&*${s}, &*${nv})`;
  },
  'after':       ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.find(&*(${s})).map_or(String::new(), |m| ${s}[m.end()..].to_string())`;
    const nv = genArg(1);
    return `(|_s: &str, _n: &str| _s.find(_n).map_or(String::new(), |i| _s[i + _n.len()..].to_string()))(&*${s}, &*${nv})`;
  },
  'replace':     ({ s, expr, genArg }) => {
    const rep = genArg(2);
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.replace_all(&*(${s}), &*${rep}).to_string()`;
    return `${s}.replace(&*${genArg(1)}, &*${rep})`;
  },
  'replace_first': ({ s, expr, genArg }) => {
    const rep = genArg(2);
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.replacen(${s}, 1, &*${rep}).to_string()`;
    return `${s}.replacen(&*${genArg(1)}, &*${rep}, 1)`;
  },
  'split':       ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `Value::Array(${genArg(1)}.split(${s}).map(|p| Value::String(p.to_string())).collect::<Vec<_>>())`;
    return `Value::Array(${s}.split(&*${genArg(1)}).map(|p| Value::String(p.to_string())).collect::<Vec<_>>())`;
  },
  'lines':       ({ s }) => `Value::Array(${s}.lines().map(|l| Value::String(l.to_string())).collect::<Vec<_>>())`,
  'concat':      ({ s, genArg }) => `format!("{}{}", ${s}, ${genArg(1)})`,
  'append':      ({ s, genArg }) => `format!("{}{}", ${s}, ${genArg(1)})`,
  'prepend':     ({ s, genArg }) => `format!("{}{}", ${genArg(1)}, ${s})`,
  'at':          ({ s, genArg, intToUsize }) => `${s}.chars().nth(${intToUsize(genArg(1))}).map_or(String::new(), |c| c.to_string())`,
};

export const RUST_GRAPHEME_METHODS = {
  'size':        ({ s, intFromI64 }) => intFromI64(`(bv_graphemes(&${s}).len() as i64)`),
  'empty?':      ({ s }) => `${s}.is_empty()`,
  'first':       ({ s }) => `bv_graphemes(&${s}).first().map_or(String::new(), |g| g.to_string())`,
  'last':        ({ s }) => `bv_graphemes(&${s}).last().map_or(String::new(), |g| g.to_string())`,
  'reverse':     ({ s }) => `bv_graphemes(&${s}).iter().rev().copied().collect::<Vec<_>>().join("")`,
  'repeat':      ({ s, genArg, intToUsize }) => `${s}.repeat(${intToUsize(genArg(1))})`,
  'slice':       ({ s, expr, genArg, intToUsize }) => {
    const start = genArg(1);
    if (expr.args[2]) {
      const end = genArg(2);
      return `bv_graphemes(&${s}).iter().skip(${intToUsize(start)}).take(${intToUsize(`(&${end} - &${start})`)}).copied().collect::<Vec<_>>().join("")`;
    }
    return `bv_graphemes(&${s}).iter().skip(${intToUsize(start)}).copied().collect::<Vec<_>>().join("")`;
  },
  // take/from clamp via grapheme-iterator skip/take.
  'take':        ({ s, genArg, intToUsize }) => `bv_graphemes(&${s}).iter().take(${intToUsize(genArg(1))}).copied().collect::<Vec<_>>().join("")`,
  'from':        ({ s, genArg, intToUsize }) => `bv_graphemes(&${s}).iter().skip(${intToUsize(genArg(1))}).copied().collect::<Vec<_>>().join("")`,
  'trim':        ({ s }) => `${s}.trim().to_string()`,
  'trim_start':  ({ s }) => `${s}.trim_start().to_string()`,
  'trim_end':    ({ s }) => `${s}.trim_end().to_string()`,
  'contains':    ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.is_match(&*(${s}))`;
    return `${s}.contains(&*${genArg(1)})`;
  },
  'starts_with': ({ s, expr, genArg }) => {
    const needle = expr.args[1];
    if (needle.type === 'RegexLiteral') return `Regex::new(&format!("^(?:{})", ${JSON.stringify(needle.pattern)})).unwrap().is_match(&*(${s}))`;
    return `${s}.starts_with(&*${genArg(1)})`;
  },
  'ends_with':   ({ s, expr, genArg }) => {
    const needle = expr.args[1];
    if (needle.type === 'RegexLiteral') return `Regex::new(&format!("(?:{})$", ${JSON.stringify(needle.pattern)})).unwrap().is_match(&*(${s}))`;
    return `${s}.ends_with(&*${genArg(1)})`;
  },
  'index_of':    ({ s, genArg, intFromI64 }) => {
    const nv = genArg(1);
    return intFromI64(`${s}.find(&*${nv}).map_or(-1i64, |i| bv_graphemes(&${s}[..i]).len() as i64)`);
  },
  'before':      ({ s, genArg }) => {
    const nv = genArg(1);
    return `(|_s: &str, _n: &str| _s.find(_n).map_or(_s.to_string(), |i| _s[..i].to_string()))(&*${s}, &*${nv})`;
  },
  'after':       ({ s, genArg }) => {
    const nv = genArg(1);
    return `(|_s: &str, _n: &str| _s.find(_n).map_or(String::new(), |i| _s[i + _n.len()..].to_string()))(&*${s}, &*${nv})`;
  },
  'replace':     ({ s, expr, genArg }) => {
    const rep = genArg(2);
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.replace_all(&*(${s}), &*${rep}).to_string()`;
    return `${s}.replace(&*${genArg(1)}, &*${rep})`;
  },
  'replace_first': ({ s, expr, genArg }) => {
    const rep = genArg(2);
    if (expr.args[1].type === 'RegexLiteral') return `${genArg(1)}.replacen(${s}, 1, &*${rep}).to_string()`;
    return `${s}.replacen(&*${genArg(1)}, &*${rep}, 1)`;
  },
  'split':       ({ s, expr, genArg }) => {
    if (expr.args[1].type === 'RegexLiteral') return `Value::Array(${genArg(1)}.split(${s}).map(|p| Value::String(p.to_string())).collect::<Vec<_>>())`;
    return `Value::Array(${s}.split(&*${genArg(1)}).map(|p| Value::String(p.to_string())).collect::<Vec<_>>())`;
  },
  'lines':       ({ s }) => `Value::Array(${s}.lines().map(|l| Value::String(l.to_string())).collect::<Vec<_>>())`,
  'concat':      ({ s, genArg }) => `format!("{}{}", ${s}, ${genArg(1)})`,
  'append':      ({ s, genArg }) => `format!("{}{}", ${s}, ${genArg(1)})`,
  'prepend':     ({ s, genArg }) => `format!("{}{}", ${genArg(1)}, ${s})`,
  'at':          ({ s, genArg, intToUsize }) => `bv_graphemes(&${s}).get(${intToUsize(genArg(1))}).map_or(String::new(), |g| g.to_string())`,
};

// List methods. Receiver `s` is a serde_json Value (Value::Array). Helpers
// in program.js (bv_list_* / bv_eq) take &Value and return Value/BigInt/bool/
// String depending on what the method semantically yields. Element-type-aware
// methods (first/last/at) always return Value to allow null for out-of-range;
// types.js toJsonValue knows to pass-through these specific call shapes.
// A List function's element arg, as a Value: a name is borrowed, so it's still there for what
// follows (\`i = List.index_of(xs, slug)\` then \`f(slug)\`).
const val = (expr, genArg, i) => `bv_val(${expr.args[i]?.type === 'Identifier' ? '&' : ''}${genArg(i)})`;

export const RUST_LIST_METHODS = {
  'size':          ({ s }) => `bv_list_size(&${s})`,
  'empty?':        ({ s }) => `bv_list_empty(&${s})`,
  'first':         ({ s }) => `bv_list_first(&${s})`,
  'last':          ({ s }) => `bv_list_last(&${s})`,
  // The index may be a Value (another element, \`xs[xs[1]]\`): read as an Integer either way.
  'at':            ({ s, expr, genArg, intToUsize }) => `bv_list_at(&${s}, ${intToUsize(`bv_to_bigint(&${val(expr, genArg, 1)})`)})`,
  'slice':         ({ s, expr, genArg, intToUsize }) => {
    const start = intToUsize(genArg(1));
    if (expr.args[2]) {
      const end = intToUsize(genArg(2));
      return `bv_list_slice(&${s}, ${start}, Some(${end}))`;
    }
    return `bv_list_slice(&${s}, ${start}, None)`;
  },
  'take':          ({ s, genArg, intToUsize }) => `bv_list_take(&${s}, ${intToUsize(genArg(1))})`,
  'from':          ({ s, genArg, intToUsize }) => `bv_list_from(&${s}, ${intToUsize(genArg(1))})`,
  'before':        ({ s, expr, genArg }) => `bv_list_before(&${s}, &${val(expr, genArg, 1)})`,
  'after':         ({ s, expr, genArg }) => `bv_list_after(&${s}, &${val(expr, genArg, 1)})`,
  'index_of':      ({ s, expr, genArg }) => `bv_list_index_of(&${s}, &${val(expr, genArg, 1)})`,
  'contains':      ({ s, expr, genArg }) => `bv_list_contains(&${s}, &${val(expr, genArg, 1)})`,
  'starts_with':   ({ s, expr, genArg }) => `bv_list_starts_with(&${s}, &${val(expr, genArg, 1)})`,
  'ends_with':     ({ s, expr, genArg }) => `bv_list_ends_with(&${s}, &${val(expr, genArg, 1)})`,
  'reverse':       ({ s }) => `bv_list_reverse(&${s})`,
  'repeat':        ({ s, genArg, intToUsize }) => `bv_list_repeat(&${s}, ${intToUsize(genArg(1))})`,
  // \`s\` is its first Integer: the end alone, else the start.
  'range':         ({ s, expr, genArg }) => (expr.args.length === 1 ? `bv_list_range(&BigInt::from(0), &(${s}), &BigInt::from(1))` : `bv_list_range(&(${s}), &(${genArg(1)}), &${expr.args[2] ? `(${genArg(2)})` : 'BigInt::from(1)'})`),
  'replace':       ({ s, expr, genArg }) => `bv_list_replace(&${s}, &${val(expr, genArg, 1)}, &${val(expr, genArg, 2)}, true)`,
  'replace_first': ({ s, expr, genArg }) => `bv_list_replace(&${s}, &${val(expr, genArg, 1)}, &${val(expr, genArg, 2)}, false)`,
  'concat':        ({ s, expr, genArg }) => {
    // Variadic: fold pairwise from the receiver across all extra list args.
    let out = s;
    for (let i = 1; i < expr.args.length; i++) out = `bv_list_concat(&${out}, &${val(expr, genArg, i)})`;
    return out;
  },
  'append':        ({ s, expr, genArg }) => `bv_list_append(&${s}, &${val(expr, genArg, 1)})`,
  'prepend':       ({ s, expr, genArg }) => `bv_list_prepend(&${s}, &${val(expr, genArg, 1)})`,
  'flatten':       ({ s }) => `bv_list_flatten(&${s})`,
  'unique':        ({ s }) => `bv_list_unique(&${s})`,
  'sort':          ({ s }) => `bv_list_sort(&${s})`,
  'join':          ({ s, expr, genArg }) => `bv_list_join(&${s}, &${val(expr, genArg, 1)})`,
};

export function dispatchMethod(table, typeName, expr, subject, genArg, intFromI64, intToUsize) {
  const handler = table[expr.method];
  if (!handler) throw new Error(`Unknown ${typeName} method: ${expr.method}`);
  return handler({ s: subject, expr, genArg, intFromI64, intToUsize });
}

// A Map's functions (src/map_methods.js), on the Value::Map that holds it (program.js): each given
// its args' code as Values, the Map's first. Its size is an Integer, its tests Booleans.
export const RUST_MAP_METHODS = {
  'size':   (m) => `bv_map_size(&${m})`,
  'empty?': (m) => `bv_map_empty(&${m})`,
  'has?':   (m, k) => `bv_map_has(&${m}, &${k})`,
  'keys':   (m) => `bv_map_keys(&${m})`,
  'values': (m) => `bv_map_values(&${m})`,
  'get':    (m, k) => `bv_map_get(&${m}, &${k})`,
  'put':    (m, k, v) => `bv_map_put(&${m}, &${k}, ${v})`,
  'remove': (m, k) => `bv_map_remove(&${m}, &${k})`,
};
