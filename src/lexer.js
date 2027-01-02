export const KEYWORDS = new Set(['return', 'returns', 'term', 'end', 'null', 'over', 'reduce', 'if', 'else', 'true', 'false', 'while', 'repeat', 'until', 'as', 'self', 'set', 'update', 'sub', 'catch', 'untracked', 'once', 'new', 'class', 'base', 'super', 'use', 'and', 'or', 'not']);

// Parse a lowercase HTML element `<tag>…</tag>` starting at `startIdx`
// (which must point at `<`). Returns `{ tag, children, nodes, nextIdx }` or null
// if the markup is malformed (no close, bad opener). Children may contain
// nested dom nodes — same-tag nesting handled correctly via recursion.
//
// Its content is read both ways, for the parser to choose by the element's type (its children
// slot, in the service's document): `children` as text (a text-only element's: a lone brace
// literal) and `nodes` as a List of nodes (`{ expr }` a slot), or `nodesError` when it can't be
// read so. The element ends at its close tag as text finds it, as HTML's raw text ends at
// the first `</style>`.
let domMemo = { source: null, at: new Map() };
function parseDomElement(source, startIdx) {
  if (domMemo.source !== source) domMemo = { source, at: new Map() };
  if (domMemo.at.has(startIdx)) return domMemo.at.get(startIdx);
  const el = parseDomElementAt(source, startIdx);
  domMemo.at.set(startIdx, el);
  return el;
}

// Its content read as nodes: the same span, `{ expr }` a slot.
function withNodes(el, source, bodyStart) {
  const end = el.nextIdx - `</${el.tag}>`.length;
  try {
    el.nodes = parseDomChildren(source, bodyStart, el.tag, end).children;
  } catch (e) {
    el.nodesError = e.message;
  }
  return el;
}

function parseDomElementAt(source, startIdx) {
  let j = startIdx + 1;
  let tag = '';
  while (j < source.length && /[a-z0-9]/.test(source[j])) tag += source[j++];
  if (!tag) return null;

  const attrsStart = j; // position right after the tag name
  const attrs = [];
  while (j < source.length && source[j] !== '>') {
    while (j < source.length && /[ \t\n\r]/.test(source[j])) j++;
    if (source[j] === '>') break;
    let attrName = '';
    while (j < source.length && /[a-zA-Z0-9_\-:]/.test(source[j])) attrName += source[j++];
    if (!attrName) {
      // Non-standard content (e.g. `@decl`) — capture the entire attribute
      // block as raw Brevity source for parseActorBody.
      let depth = 0, k = attrsStart;
      while (k < source.length) {
        if (source[k] === '{') depth++;
        else if (source[k] === '}') { if (depth > 0) depth--; }
        else if (source[k] === '>' && depth === 0) break;
        k++;
      }
      if (source[k] !== '>') return null;
      const bvBlock = source.slice(attrsStart, k);
      const bodyStart = k + 1;
      const result = parseDomChildren(source, bodyStart, tag);
      if (result === null) return null;
      return withNodes({ tag, bvBlock, children: result.children, nextIdx: result.nextIdx }, source, bodyStart);
    }
    while (j < source.length && /[ \t]/.test(source[j])) j++;
    if (source[j] !== '=') return null;
    j++;
    while (j < source.length && /[ \t]/.test(source[j])) j++;
    if (source[j] === '"') {
      // A quoted value is XML text, as element content is: `{{ }}` holes, `#{ }` splices,
      // and the same escapes.
      const parts = [];
      let textBuf = '';
      j++;
      while (j < source.length && source[j] !== '"') {
        const piece = xmlTextPiece(source, j, `the '${attrName}' value of <${tag}>`);
        if (!piece) { textBuf += source[j++]; continue; }
        j = piece.next;
        if (piece.text !== undefined) { textBuf += piece.text; continue; }
        if (textBuf) { parts.push({ type: 'text', value: textBuf.normalize('NFC') }); textBuf = ''; }
        parts.push(piece.part);
      }
      if (source[j] !== '"') return null;
      j++;
      if (textBuf || parts.length === 0) parts.push({ type: 'text', value: textBuf.normalize('NFC') });
      attrs.push({ name: attrName, value: parts.length === 1 && parts[0].type === 'text' ? parts[0] : { type: 'parts', parts } });
    } else if (source[j] === '{') {
      let depth = 1;
      let k = j + 1;
      while (k < source.length && depth > 0) {
        if (source[k] === '{') depth++;
        else if (source[k] === '}') depth--;
        if (depth > 0) k++;
      }
      if (depth !== 0) return null;
      attrs.push({ name: attrName, value: { type: 'interp', source: source.slice(j + 1, k).trim() } });
      j = k + 1;
    } else {
      return null;
    }
    while (j < source.length && /[ \t\n\r]/.test(source[j])) j++;
  }

  if (source[j] !== '>') return null;
  const bodyStart = j + 1;
  const result = parseDomChildren(source, bodyStart, tag);
  if (result === null) return null;
  return withNodes({ tag, attrs, children: result.children, nextIdx: result.nextIdx }, source, bodyStart);
}

// Walk the body of a `<parentTag>…</parentTag>` element, building a children
// array of text runs, interpolations (reactive closure or static splice),
// and nested dom elements. Returns `{ children, nextIdx }` where nextIdx
// points past the matching close tag, or null if no matching close tag is
// found.
//
// Children shapes:
//   { type: 'text', value }        — literal text run (whitespace-significant)
//   { type: 'interp', source }     — `{{ expr }}` — reactive closure ref
//   { type: 'strinterp', source }  — `#{ expr }` — snapshot string splice
//   { type: 'dom', tag, children, nodes } — nested lowercase element (recursive)
//   { type: 'slot', source }       — `{ expr }`, read as nodes only: a node slot
//
// Read as text (no `end`), a lone `{` or `}` is literal, so CSS needs no escape, and the
// content runs to the close tag. Read as nodes (to `end`, where the close tag starts), a lone
// `{` opens a slot, `\{` is a literal one. Holes, splices and escapes are xmlTextPiece's.
function parseDomChildren(source, startIdx, parentTag, end) {
  const closeTag = `</${parentTag}>`;
  const asNodes = end !== undefined;
  const children = [];
  let textBuf = '';
  let i = startIdx;
  const flushText = () => {
    if (textBuf) { children.push({ type: 'text', value: textBuf.normalize('NFC') }); textBuf = ''; }
  };
  while (i < source.length) {
    if (asNodes ? i === end : source.startsWith(closeTag, i)) {
      flushText();
      return { children, nextIdx: i + closeTag.length };
    }
    if (asNodes && i > end) throw new Error(`<${parentTag}> content runs past its close tag`);
    if (source[i] === '<' && source[i + 1] && /[a-z]/.test(source[i + 1])) {
      const nested = parseDomElement(source, i);
      if (nested) {
        flushText();
        const { tag, attrs, children: kids, nodes, nodesError, bvBlock } = nested;
        children.push({ type: 'dom', tag, attrs, children: kids, nodes, nodesError, ...(bvBlock !== undefined && { bvBlock }) });
        i = nested.nextIdx;
        continue;
      }
    }
    if (asNodes && source[i] === '{' && source[i + 1] !== '{') {
      const j = exprEnd(source, i + 1, '}');
      if (j < 0 || j >= end) throw new Error(`Unterminated '{' in <${parentTag}> content (write '\\{' for a literal '{')`);
      flushText();
      children.push({ type: 'slot', source: source.slice(i + 1, j).trim() });
      i = j + 1;
      continue;
    }
    const piece = xmlTextPiece(source, i, `<${parentTag}> content`);
    if (piece) {
      i = piece.next;
      if (piece.text !== undefined) { textBuf += piece.text; continue; }
      flushText();
      children.push(piece.part);
      continue;
    }
    textBuf += source[i];
    i++;
  }
  return null;
}

// One escape, `#{ expr }` splice or `{{ expr }}` hole of XML text (element content, a quoted
// attribute value) at `i`: `{ text, next }` for an escape, `{ part, next }` for a splice or hole,
// or null for a plain character. `where` names the text for an error.
//
// Escapes: `\\` → `\`, `\{` → `{`, `\#{` → `#{`. Any other backslash escape is an error. A literal
// `{{` is `\{\{`: `\{{` is a `{` and then whatever the `{` after it opens.
function xmlTextPiece(source, i, where) {
  if (source[i] === '\\') {
    const n1 = source[i + 1];
    if (n1 === '\\') return { text: '\\', next: i + 2 };
    if (n1 === '{') return { text: '{', next: i + 2 };
    if (n1 === '#' && source[i + 2] === '{') return { text: '#{', next: i + 3 };
    const shown = n1 === undefined ? '\\' : '\\' + n1;
    throw new Error(`Invalid escape in XML text: '${shown}' (valid: \\\\, \\{, \\#{)`);
  }
  if (source[i] === '#' && source[i + 1] === '{') {
    const j = exprEnd(source, i + 2, '}');
    if (j < 0) return null;
    return { part: { type: 'strinterp', source: source.slice(i + 2, j).trim() }, next: j + 1 };
  }
  if (source[i] === '{' && source[i + 1] === '{') {
    const j = exprEnd(source, i + 2, '}}');
    if (j < 0) throw new Error(`Unterminated '{{' in ${where} (write '\\{\\{' for a literal '{{')`);
    return { part: { type: 'interp', source: source.slice(i + 2, j).trim() }, next: j + 2 };
  }
  return null;
}

// Where an expression that starts at `i` ends: the first `close` outside its own braces and
// strings, so `{{ f({a: 1}) }}` and `{{ "}}" }}` close at their last `}}`. -1 if none.
function exprEnd(source, i, close) {
  let depth = 0;
  while (i < source.length) {
    const ch = source[i];
    if (depth === 0 && source.startsWith(close, i)) return i;
    if (ch === '"') {
      i++;
      while (i < source.length && source[i] !== '"') i += source[i] === '\\' ? 2 : 1;
      i++;
      continue;
    }
    if (ch === "'") {
      i++;
      while (i < source.length) {
        if (source[i] === "'" && source[i + 1] === "'") { i += 2; continue; }
        if (source[i] === "'") break;
        i++;
      }
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    i++;
  }
  return -1;
}

// The body of a double-quoted string, or of `=` fenced text: escapes, `#{expr}` and `{{ expr }}`. From `i` to
// the closing `"` (`quoted`) or to `end`. Returns the parts, whether any interpolates, and where
// it stopped.
function scanInterpolated(source, i, end, quoted) {
  const parts = [];
  let textBuf = '';
  let hasInterp = false;
  const flushText = () => {
    // Text in a program is NFC (notes/text-normalization-2026-12-02.md), its escapes decoded first.
    if (textBuf !== '') { parts.push({ kind: 'text', value: textBuf.normalize('NFC') }); textBuf = ''; }
  };
  while (i < end && !(quoted && source[i] === '"')) {
    // In fenced text, `\` before a line break joins the lines.
    if (!quoted && source[i] === '\\' && source[i + 1] === '\n') { i += 2; continue; }
    if (source[i] === '\\') {
      i++;
      if (i >= end) throw new Error(quoted ? 'Unterminated string literal' : 'A `\\` ends the fenced text');
      const esc = source[i];
      if (esc === 'n') { textBuf += '\n'; i++; }
      else if (esc === 't') { textBuf += '\t'; i++; }
      else if (esc === 'r') { textBuf += '\r'; i++; }
      else if (esc === '"') { textBuf += '"'; i++; }
      else if (esc === "'") { textBuf += "'"; i++; }
      else if (esc === '\\') { textBuf += '\\'; i++; }
      // `\{` is a `{`: a literal `{{` is `\{\{`.
      else if (esc === '{') { textBuf += '{'; i++; }
      else if (esc === '#') {
        // \# is valid only when immediately followed by { — it escapes
        // the interpolation marker. \# anywhere else is an error.
        if (source[i + 1] !== '{') {
          throw new Error('Invalid escape "\\#" in string literal: must be followed by "{" (use "\\#{" to suppress interpolation)');
        }
        textBuf += '#';
        i++;
        // Leave '{' to be consumed as a literal text char on the next pass.
      }
      else if (esc === 'u') {
        if (source[i + 1] !== '{') {
          throw new Error('Invalid escape "\\u": must be followed by "{XXXX}" hex code point');
        }
        let j = i + 2;
        let hex = '';
        while (j < source.length && /[0-9a-fA-F]/.test(source[j])) { hex += source[j]; j++; }
        if (hex.length === 0) throw new Error('Invalid escape "\\u{}": empty hex code point');
        if (source[j] !== '}') throw new Error('Invalid escape "\\u{…}": expected closing "}"');
        const code = parseInt(hex, 16);
        if (code > 0x10FFFF) throw new Error(`Invalid escape "\\u{${hex}}": code point out of range`);
        textBuf += String.fromCodePoint(code);
        i = j + 1;
      }
      else if (esc === 'x') {
        const h1 = source[i + 1];
        const h2 = source[i + 2];
        if (!h1 || !h2 || !/[0-9a-fA-F]/.test(h1) || !/[0-9a-fA-F]/.test(h2)) {
          throw new Error('Invalid escape "\\x": expected two hex digits');
        }
        textBuf += String.fromCharCode(parseInt(h1 + h2, 16));
        i += 3;
      }
      else {
        throw new Error(`Invalid escape sequence "\\${esc}" in string literal`);
      }
    } else if (source[i] === '{' && source[i + 1] === '{') {
      // A `{{ }}` hole makes the string live (notes/live-text-holes-2026-12-05.md).
      const j = exprEnd(source, i + 2, '}}');
      if (j < 0 || j >= end) throw new Error(`Unterminated '{{' in ${quoted ? 'a string literal' : 'fenced text'} (write '\\{\\{' for a literal '{{')`);
      hasInterp = true;
      flushText();
      parts.push({ kind: 'live', source: source.slice(i + 2, j).trim() });
      i = j + 2;
    } else if (source[i] === '#' && source[i + 1] === '{') {
      hasInterp = true;
      flushText();
      i += 2; // consume #{
      const exprStart = i;
      let depth = 1;
      while (i < source.length && depth > 0) {
        const ch = source[i];
        if (ch === '"') {
          // Skip a nested double-quoted string (respects \" escapes)
          i++;
          while (i < source.length && source[i] !== '"') {
            if (source[i] === '\\' && i + 1 < source.length) i += 2;
            else i++;
          }
          if (i < source.length) i++;
        } else if (ch === "'") {
          // Skip a nested single-quoted string (raw, '' = literal ')
          i++;
          while (i < source.length) {
            if (source[i] === "'" && source[i + 1] === "'") { i += 2; continue; }
            if (source[i] === "'") { i++; break; }
            i++;
          }
        } else if (ch === '{') {
          depth++; i++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0) break;
          i++;
        } else {
          i++;
        }
      }
      if (depth !== 0) throw new Error('Unterminated interpolation #{…} in string literal');
      const exprSource = source.slice(exprStart, i);
      i++; // consume closing }
      parts.push({ kind: 'expr', source: exprSource });
    } else {
      textBuf += source[i++];
    }
  }
  flushText();
  return { parts, hasInterp, i };
}

const interpolatedToken = ({ parts, hasInterp }) => hasInterp
  ? { type: 'INTERP_STRING', parts }
  : { type: 'STRING', value: parts.length === 0 ? '' : parts[0].value };

// A `.` glued to the end of a name marks a silent function (`sfn.`). Counts the
// run of dots at `i`, just past a name: one dot not starting a member name is
// the suffix; three are an ellipsis (`sfn...`, which absorbs the suffix); two or
// four-plus are errors. Returns the number of dots to absorb into the name.
function silentSuffixAt(source, i, name, line) {
  let n = 0;
  while (source[i + n] === '.') n++;
  if (n === 1) {
    const next = source[i + 1] ?? '';
    return /[a-zA-Z_]/.test(next) ? 0 : 1;
  }
  if (n === 2) throw new Error(`Unexpected '..' after '${name}' (line ${line})`);
  return 0;
}

export function tokenize(source) {
  const tokens = [];
  let i = 0;
  // Every token carries the line it starts on, and where in the source it starts.
  let tokStart = 0, line = 1, scanned = 0;
  const lineAt = (k) => {
    if (k < scanned) { line = 1; scanned = 0; }
    for (; scanned < k; scanned++) if (source[scanned] === '\n') line++;
    return line;
  };
  const emit = (tok) => { tok.line = lineAt(tokStart); tok.start = tokStart; tokens.push(tok); };
  let atLineStart = true;
  // Each open paren, and whether it opens an `if`'s condition: a `/` just after the `)` that
  // closes one begins a regex (`if (c) /b+/ else "a"`), where after any other `)` it divides.
  const parens = [];
  const conditionEnds = new WeakSet();
  // A fence is a line of nothing but `-` or nothing but `=`, three or more. A fence where a
  // value is expected opens text; one that starts a line anywhere else opens a block comment.
  // Either closes on a fence of its kind and exactly its opener's length, so it holds a fence of
  // another length.
  let fence = null; // in a block comment: { ch, length, line }
  // The run of three or more `-` or `=` at `at`: its character, length, where the run ends,
  // and where its line ends if nothing else is on it (else -1). Null if there is none.
  const fenceRun = (at) => {
    const ch = source[at];
    if (ch !== '-' && ch !== '=') return null;
    let j = at;
    while (j < source.length && source[j] === ch) j++;
    if (j - at < 3) return null;
    let k = j;
    while (k < source.length && (source[k] === ' ' || source[k] === '\t' || source[k] === '\r')) k++;
    return { ch, length: j - at, runEnd: j, end: k >= source.length || source[k] === '\n' ? k : -1 };
  };
  const fenceAt = (at) => { const f = fenceRun(at); return f && f.end >= 0 ? f : null; };
  const closes = (f, open) => f && f.ch === open.ch && f.length === open.length;
  // A line that ends in one of these continues on the next (the parser's \`takeOp\`), so a
  // fence that starts the next line is the value it owes.
  const OWING = new Set(['SET', 'UPDATE', 'POWER', 'STAR', 'SLASH', 'PERCENT', 'PLUS', 'MINUS', 'PIPE_FWD',
    'EQ', 'NEQ', 'GT', 'LT', 'GTE', 'LTE', 'NULL_COALESCE']);
  // An `=` that ends a line it doesn't stand alone on (`x =`) owes a value on the next line;
  // the lexer drops the line break after it.
  const equalsOwes = (k) => tokens[k]?.type === 'EQUALS' && k > 0 && !['NEWLINE', 'BLOCK_SEP', 'EQUALS'].includes(tokens[k - 1].type);
  const owesValue = () => {
    if (equalsOwes(tokens.length - 1)) return true;
    let k = tokens.length - 1;
    while (k >= 0 && tokens[k].type === 'NEWLINE') k--;
    const t = tokens[k];
    if (!t || k === tokens.length - 1) return false;
    if (t.type === 'KEYWORD') return t.value === 'and' || t.value === 'or';
    return OWING.has(t.type);
  };
  // Fenced text, from its opening run: the text starts on the next line, and the closing fence
  // is alone on its line. Its indentation is the baseline, taken from every line. A `-` fence is
  // raw; an `=` fence has the double-quoted string's escapes and \`#{}\`. The final line break
  // is not part of the text. Returns the token and where the closing fence's line ends.
  const fencedText = (open) => {
    const openLine = lineAt(tokStart);
    if (open.end < 0) throw new Error(`Text on a fence's own line: fenced text starts on the line after its fence (line ${openLine})`);
    const lines = [];
    let at = open.end + 1;
    for (;;) {
      if (open.end >= source.length || at > source.length) throw new Error(`Unclosed fenced text: the '${open.ch.repeat(open.length)}' fence on line ${openLine} has no closing fence`);
      let eol = source.indexOf('\n', at);
      if (eol < 0) eol = source.length;
      let ind = at;
      while (ind < eol && (source[ind] === ' ' || source[ind] === '\t')) ind++;
      const f = fenceAt(ind);
      if (closes(f, open)) {
        const base = source.slice(at, ind);
        const text = lines.map(({ line, from }) => {
          if (line.startsWith(base)) return line.slice(base.length);
          if (/^[ \t\r]*$/.test(line)) return '';
          throw new Error(`Fenced text is indented less than its closing fence (line ${lineAt(from)})`);
        }).join('\n');
        if (open.ch === '-') return { tok: { type: 'STRING', value: text.normalize('NFC') }, end: f.end };
        if (/\\$/.test(text)) throw new Error(`Fenced text can't end in '\\' (line ${lineAt(ind)})`);
        return { tok: interpolatedToken(scanInterpolated(text, 0, text.length, false)), end: f.end };
      }
      lines.push({ line: source.slice(at, eol).replace(/\r$/, ''), from: at });
      at = eol + 1;
    }
  };
  while (i < source.length) {
    tokStart = i;
    // ── Block comment: skip lines until a closing fence starts one ───────────
    if (fence) {
      if (source[i] === '\n') { atLineStart = true; i++; continue; }
      if (source[i] === ' ' || source[i] === '\t') { i++; continue; }
      const f = atLineStart ? fenceAt(i) : null;
      if (closes(f, fence)) {
        fence = null;
        i = f.end;
        if (i < source.length && source[i] === '\n') i++;
        atLineStart = true;
        continue;
      }
      atLineStart = false;
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }

    // ── Newline — whitespace-only lines are treated as blank lines ────────────
    if (source[i] === '\n') {
      let j = i + 1;
      while (j < source.length && (source[j] === ' ' || source[j] === '\t')) j++;
      if (j < source.length && source[j] === '\n') {
        // blank or whitespace-only line → BLOCK_SEP; skip all further blank lines
        emit({ type: 'BLOCK_SEP' });
        i = j + 1;
        while (i < source.length) {
          if (source[i] === '\n') { i++; continue; }
          let k = i;
          while (k < source.length && (source[k] === ' ' || source[k] === '\t')) k++;
          if (k < source.length && source[k] === '\n') { i = k + 1; continue; }
          break;
        }
      } else {
        if (!equalsOwes(tokens.length - 1)) emit({ type: 'NEWLINE' });
        i++;
      }
      atLineStart = true;
      continue;
    }

    // ── Whitespace (does not clear atLineStart) ──────────────────────────────
    if (source[i] === ' ' || source[i] === '\t') { i++; continue; }

    // ── A fence: text where a value is expected, else a block comment ────────
    // One that doesn't start its line, or starts the line after one that owes a value, is text.
    const run = fenceRun(i);
    if (run) {
      if (!atLineStart || owesValue()) {
        const { tok, end } = fencedText(run);
        emit(tok);
        i = end;
        atLineStart = false;
        continue;
      }
      if (run.end < 0) throw new Error(`Text on a fence's own line: a block comment starts on the line after its fence (line ${lineAt(i)})`);
      fence = { ch: run.ch, length: run.length, line: lineAt(i) };
      i = run.end;
      if (i < source.length && source[i] === '\n') i++;
      continue;
    }

    // ── `\ ` comments to the end of the line; `\\ … \\` is an inline comment ──
    // An inline comment opens on a run of two or more `\` and closes on a run of exactly as
    // many, on its own line, so a longer run can hold a shorter one.
    // A line holding a comment is not blank. Every other `\x` is reserved.
    if (source[i] === '\\') {
      const next = source[i + 1];
      if (next === '\\') {
        let n = 2;
        while (source[i + n] === '\\') n++;
        const eol = source.indexOf('\n', i + n);
        const end = eol < 0 ? source.length : eol;
        let j = i + n;
        let close = -1;
        while (j < end) {
          if (source[j] !== '\\') { j++; continue; }
          let m = 1;
          while (source[j + m] === '\\') m++;
          if (m === n) { close = j; break; }
          j += m;
        }
        const run = '\\'.repeat(n);
        if (close < 0) throw new Error(`Unclosed '${run}' comment: it closes on its own line, on a run of exactly ${n} '\\' (line ${lineAt(i)})`);
        i = close + n;
        continue;
      }
      if (next === undefined || next === ' ' || next === '\t' || next === '\n' || next === '\r') {
        while (i < source.length && source[i] !== '\n') i++;
        continue;
      }
      throw new Error(`Unexpected '\\${next}' (line ${lineAt(i)})`);
    }

    // ── Everything below is a real token: clear line-start flag ─────────────
    atLineStart = false;

    // Double-quoted string literal — supports #{expr} interpolation and
    // backslash escapes (\#{, \\, \", \', \n, \t, \r, \u{…}, \xXX).
    // Bare backslash before an unrecognised character is a compile error.
    if (source[i] === '"') {
      const scanned = scanInterpolated(source, i + 1, source.length, true);
      i = scanned.i;
      if (i >= source.length) throw new Error('Unterminated string literal');
      i++; // closing "
      emit(interpolatedToken(scanned));
      continue;
    }

    // Single-quoted string literal — RAW. No interpolation, no backslash
    // escapes. A literal single quote is written by doubling: 'a''b' → a'b.
    if (source[i] === "'") {
      i++; // opening '
      let value = '';
      while (i < source.length) {
        if (source[i] === "'" && source[i + 1] === "'") { value += "'"; i += 2; continue; }
        if (source[i] === "'") { i++; break; }
        value += source[i++];
      }
      emit({ type: 'STRING', value: value.normalize('NFC') });
      continue;
    }

    // Comparison operators (must come before single =, >, <)
    // The effect arrows of a signature: `=>` writes, `~>` purports to read. They
    // lex as arrows; the parser only accepts them in signatures.
    if ((source[i] === '=' || source[i] === '~') && source[i+1] === '>') { emit({ type: '->', value: source[i] + '>' }); i += 2; continue; }
    // `~` is only ever part of `~>`. (On the wire it marks a protected name; in source a
    // protected name is bare.)
    if (source[i] === '~') throw new Error(`Unexpected '~' (line ${lineAt(i)})`);
    if (source[i] === '=' && source[i+1] === '=') { emit({ type: 'EQ' }); i += 2; continue; }
    if (source[i] === '!' && source[i+1] === '=') { emit({ type: 'NEQ' }); i += 2; continue; }
    if (source[i] === '!') { emit({ type: 'BANG' }); i++; continue; }
    if (source[i] === '>' && source[i+1] === '=') { emit({ type: 'GTE' }); i += 2; continue; }
    if (source[i] === '<' && source[i+1] === '=') { emit({ type: 'LTE' }); i += 2; continue; }
    // `<--` and `<||` are the writes that wait for their ack (notes/writes-are-one-way-2026-12-07.md);
    // `c <- -n`, with the space, negates.
    if (source[i] === '<' && source[i+1] === '-' && source[i+2] === '-') { emit({ type: 'SET', waits: true }); i += 3; continue; }
    if (source[i] === '<' && source[i+1] === '|' && source[i+2] === '|') { emit({ type: 'UPDATE', waits: true }); i += 3; continue; }
    if (source[i] === '<' && source[i+1] === '-') { emit({ type: 'SET' }); i += 2; continue; }
    if (source[i] === '<' && source[i+1] === '|') { emit({ type: 'UPDATE' }); i += 2; continue; }
    if (source[i] === '>') { emit({ type: 'GT' }); i++; continue; }
    // HTML constructor (lowercase tag form): <tag>…</tag>, recursively
    // capturing nested lowercase elements. Same-tag nesting is handled
    // correctly (the old flat `indexOf('</tag>')` silently picked the
    // wrong close on `<div><div>…</div></div>`).
    if (source[i] === '<' && source[i+1] && /[a-z]/.test(source[i+1])) {
      const el = parseDomElement(source, i);
      if (el) {
        emit({ type: 'HTML_CONSTRUCTOR', tag: el.tag, children: el.children, nodes: el.nodes, nodesError: el.nodesError,
          ...(el.bvBlock !== undefined ? { bvBlock: el.bvBlock } : { attrs: el.attrs }) });
        i = el.nextIdx;
        continue;
      }
    }
    if (source[i] === '<') { emit({ type: 'LT' }); i++; continue; }

    // A lineal body's arrow: the body runs to \`end name\` or the end of the file.
    if (source[i] === '-' && source[i + 1] === '-' && source[i + 2] === '>') {
      emit({ type: '-->', value: '-->' });
      i += 3;
      continue;
    }
    // Arrow for function types
    if (source[i] === '-' && i + 1 < source.length && source[i + 1] === '>') {
      emit({ type: '->', value: '->' });
      i += 2;
      continue;
    }

    // Equals. One alone on its line joins the line before it (\`x\` / \`=\` is \`x =\`), and so owes
    // a value on the next, as \`x =\` at a line's end does.
    if (source[i] === '=') {
      let e = i + 1;
      while (source[e] === ' ' || source[e] === '\t' || source[e] === '\r') e++;
      if (tokens[tokens.length - 1]?.type === 'NEWLINE' && (e >= source.length || source[e] === '\n')) tokens.pop();
      emit({ type: 'EQUALS' });
      i++;
      continue;
    }

    // Ellipsis (rest / spread)
    if (source[i] === '.' && source[i + 1] === '.' && source[i + 2] === '.') {
      emit({ type: 'ELLIPSIS' });
      i += 3;
      continue;
    }

    // Dot (single, not ellipsis)
    if (source[i] === '.' && !(source[i + 1] === '.' && source[i + 2] === '.')) {
      emit({ type: 'DOT' });
      i++;
      continue;
    }

    // Arithmetic operators
    if (source[i] === '+') { emit({ type: 'PLUS',  value: '+' }); i++; continue; }
    if (source[i] === '-') { emit({ type: 'MINUS', value: '-' }); i++; continue; }
    // \`^\` is the exponent. \`**\` is no operator: the parser meets it as a token of its own.
    if (source[i] === '^') { emit({ type: 'POWER', value: '^' }); i++; continue; }
    if (source[i] === '*') {
      if (source[i + 1] === '*') { emit({ type: 'STARSTAR', value: '**' }); i += 2; continue; }
      emit({ type: 'STAR', value: '*' }); i++; continue;
    }
    if (source[i] === '%') { emit({ type: 'PERCENT', value: '%' }); i++; continue; }

    // Numeric literals (integer, decimal, or scientific/float)
    // Decimal/Integer retain exact digit strings so precision survives lex→codegen.
    if (/[0-9]/.test(source[i])) {
      let num = '';
      while (i < source.length && /[0-9]/.test(source[i])) num += source[i++];
      if (source[i] === '.' && /[0-9]/.test(source[i + 1] ?? '')) {
        num += source[i++]; // decimal point
        while (i < source.length && /[0-9]/.test(source[i])) num += source[i++];
        if ((source[i] === 'E' || source[i] === 'e') &&
            (source[i + 1] === '+' || source[i + 1] === '-' || /[0-9]/.test(source[i + 1] ?? ''))) {
          num += source[i++]; // E/e
          if (source[i] === '+' || source[i] === '-') num += source[i++];
          while (i < source.length && /[0-9]/.test(source[i])) num += source[i++];
          emit({ type: 'NUMBER', numKind: 'Float', value: Number(num) });
        } else {
          emit({ type: 'NUMBER', numKind: 'Decimal', value: num });
        }
      } else if ((source[i] === 'E' || source[i] === 'e') &&
                 (source[i + 1] === '+' || source[i + 1] === '-' || /[0-9]/.test(source[i + 1] ?? ''))) {
        num += source[i++]; // E/e
        if (source[i] === '+' || source[i] === '-') num += source[i++];
        while (i < source.length && /[0-9]/.test(source[i])) num += source[i++];
        emit({ type: 'NUMBER', numKind: 'Float', value: Number(num) });
      } else {
        emit({ type: 'NUMBER', numKind: 'Integer', value: num });
      }
      continue;
    }

    // Double colon — reaches a type, or a protected member, through an actor:
    // `Svc::Point`, `C::total`. Distinct from the
    // `:name` named-param sigil and the bare `COLON` separator below.
    if (source[i] === ':' && source[i + 1] === ':') {
      emit({ type: 'DCOLON' });
      i += 2;
      continue;
    }

    // Colon or sigil (:name — colon immediately followed by identifier)
    if (source[i] === ':') {
      if (i + 1 < source.length && /[a-zA-Z_]/.test(source[i + 1])) {
        i++; // skip ':'
        let name = '';
        while (i < source.length && /[a-zA-Z0-9_]/.test(source[i])) name += source[i++];
        if (source[i] === '!' && source[i + 1] !== '=') name += source[i++];
        if (source[i] === '.' && silentSuffixAt(source, i, ':' + name, lineAt(i))) { name += '.'; i++; }
        emit({ type: 'SIGIL', value: name });
      } else {
        emit({ type: 'COLON' });
        i++;
      }
      continue;
    }

    // Identifier or keyword
    if (/[a-zA-Z_]/.test(source[i])) {
      let value = '';
      while (i < source.length && /[a-zA-Z0-9_]/.test(source[i])) {
        value += source[i++];
      }
      if (i < source.length && source[i] === '?') { value += source[i++]; }
      if (value === '_') {
        emit({ type: 'DISCARD' });
      } else if (!value.endsWith('?') && source[i] === '.' &&
                 silentSuffixAt(source, i, value, lineAt(i))) {
        emit({ type: 'IDENT', value: value + '.' });
        i++;
      } else if (!value.endsWith('?') && source[i] === '!' && source[i + 1] !== '=' && (!KEYWORDS.has(value) || tokens[tokens.length - 1]?.type === 'AT')) {
        // A `!` glued to the end of a name is part of it: the function writes (`@over!`).
        // A keyword's stays its own token: a member's `!` is the parser's (`.reduce!`).
        emit({ type: 'IDENT', value: value + '!' });
        i++;
      } else if (KEYWORDS.has(value) && (tokens[tokens.length - 1]?.type === 'DOT' || tokens[tokens.length - 1]?.type === 'AT' || (source[i] === ':' && source[i + 1] !== ':'))) {
        // A keyword reserves only the bare name: a member (\`x.over\`), a published name
        // (\`@over\`) or a key (\`over: 1\`) may have it, as \`#over\` may.
        emit({ type: 'IDENT', value });
      } else {
        // `class` names the running actor's class, so nothing can be set or declared under it:
        // `class <- …`, `class Integer = …`, `use class = …`. The declarations every keyword
        // shares (`class = …`, `class *Integer = …`, `(class Integer)`) are the keyword error.
        // A member may have the name (`@class`, `k.class()`), and so may an attribute
        // (`<Box class="a" />`).
        const asMember = tokens[tokens.length - 1]?.type === 'AT' || /^=["{]/.test(source.slice(i));
        // After a name, `*`, `|`, a type's `[` or `as !`, it's a type: `child class = …`.
        const prevTok = tokens[tokens.length - 1];
        const asType = prevTok && (['IDENT', 'STAR', 'PIPE'].includes(prevTok.type) || (prevTok.type === 'LBRACKET' && !prevTok.spaced && tokens[tokens.length - 2]?.type === 'IDENT')
          || (prevTok.type === 'BANG' && tokens[tokens.length - 2]?.type === 'KEYWORD' && tokens[tokens.length - 2].value === 'as'));
        const reservedAt = () => /^[ \t]*(<-|<\||[A-Za-z_]\w*[ \t]*=(?![=>]))/.test(source.slice(i))
          || (prevTok?.type === 'KEYWORD' && prevTok.value === 'use' && /^[ \t]*=(?![=>])/.test(source.slice(i)));
        if (value === 'class' && !asMember && !asType && reservedAt()) {
          throw new Error(`'class' is reserved: it names the class of the running actor, so it can't be declared or set (line ${lineAt(i)})`);
        }
        // `base` names the parent layer, likewise.
        if (value === 'base' && !asMember && reservedAt()) {
          throw new Error(`'base' is reserved: it names the parent layer, so it can't be declared or set (line ${lineAt(i)})`);
        }
        emit({ type: KEYWORDS.has(value) ? 'KEYWORD' : 'IDENT', value });
      }
      continue;
    }

    // @name — public function sigil
    if (source[i] === '@') { emit({ type: 'AT' }); i++; continue; }

    // &name — function reference
    if (source[i] === '&') {
      i++;
      let name = '';
      while (i < source.length && /[a-zA-Z0-9_]/.test(source[i])) name += source[i++];
      if (name && source[i] === '.' && silentSuffixAt(source, i, '&' + name, lineAt(i))) { name += '.'; i++; }
      else if (name && source[i] === '!' && source[i + 1] !== '=') { name += '!'; i++; }
      if (!name) throw new Error(`Unexpected character '&' (line ${lineAt(i - 1)})`);
      emit({ type: 'AMPERSAND_IDENT', value: name });
      continue;
    }

    // #Name — end qualifier;  bare # — HASH
    if (source[i] === '#') {
      i++;
      let name = '';
      while (i < source.length && /[a-zA-Z0-9_]/.test(source[i])) name += source[i++];
      if (name && source[i] === '!' && source[i + 1] !== '=') { name += '!'; i++; }
      if (name) emit({ type: 'HASH_IDENT', value: name });
      else emit({ type: 'HASH' });
      continue;
    }

    // Bare `?` — type-field optional qualifier (prefix), and presence-check
    // operator (postfix on a parenthesized expression). `??` is the
    // null-coalesce / fallback operator (slice 11). Trailing `?` after an
    // identifier is consumed by the IDENT scanner above (e.g. `started?`),
    // so these only fire when `?` stands alone.
    if (source[i] === '?' && source[i + 1] === '?') {
      emit({ type: 'NULL_COALESCE' });
      i += 2;
      continue;
    }
    if (source[i] === '?') { emit({ type: 'QUESTION', ...(/[ \t]/.test(source[i - 1] ?? '') && { spaced: true }) }); i++; continue; }
    if (source[i] === ';') { emit({ type: 'NEWLINE' }); i++; continue; }
    if (source[i] === ',') { emit({ type: 'COMMA' }); i++; continue; }
    if (source[i] === '(') { const last = tokens[tokens.length - 1]; parens.push(last?.type === 'KEYWORD' && last.value === 'if'); emit({ type: 'LPAREN', ...(/[ \t]/.test(source[i - 1] ?? '') && { spaced: true }) }); i++; continue; }
    if (source[i] === ')') { const rparen = { type: 'RPAREN' }; if (parens.pop()) conditionEnds.add(rparen); emit(rparen); i++; continue; }
    // After a space or tab, a `[` can't begin a subscript: `xs[0]` indexes, `xs [0]` doesn't.
    if (source[i] === '[') { emit({ type: 'LBRACKET', ...(/[ \t]/.test(source[i - 1] ?? '') && { spaced: true }) }); i++; continue; }
    if (source[i] === ']') { emit({ type: 'RBRACKET' }); i++; continue; }
    if (source[i] === '{') { emit({ type: 'LBRACE' }); i++; continue; }
    if (source[i] === '}') { emit({ type: 'RBRACE' }); i++; continue; }
    if (source[i] === '/') {
      const prev = tokens[tokens.length - 1]?.type;
      const isValue = prev && ['NUMBER', 'STRING', 'IDENT', 'RPAREN', 'RBRACKET'].includes(prev) && !conditionEnds.has(tokens[tokens.length - 1]);
      if (!isValue) {
        let j = i + 1, pattern = '', escaped = false, inCC = false;
        while (j < source.length) {
          if (escaped) { pattern += source[j]; escaped = false; j++; continue; }
          if (source[j] === '\\') { pattern += source[j]; escaped = true; j++; continue; }
          if (source[j] === '[') { inCC = true; pattern += source[j]; j++; continue; }
          if (source[j] === ']') { inCC = false; pattern += source[j]; j++; continue; }
          if (source[j] === '/' && !inCC) break;
          if (source[j] === '\n') break;
          pattern += source[j]; j++;
        }
        if (j < source.length && source[j] === '/' && pattern.length > 0) {
          j++;
          let flags = '';
          while (j < source.length && /[gimsu]/.test(source[j])) flags += source[j++];
          emit({ type: 'REGEX', pattern, flags });
          i = j;
          continue;
        }
      }
      emit({ type: 'SLASH', value: '/' }); i++; continue;
    }
    if (source[i] === '|' && source[i + 1] === '>') { emit({ type: 'PIPE_FWD', value: '|>' }); i += 2; continue; }
    if (source[i] === '|') { emit({ type: 'PIPE' }); i++; continue; }

    if (source[i] === '\r' || source[i] === '﻿') { i++; continue; }
    throw new Error(`Unexpected character '${source[i]}' (line ${lineAt(i)})`);
  }

  if (fence) throw new Error(`Unclosed block comment: the '${fence.ch.repeat(fence.length)}' fence on line ${fence.line} has no closing fence`);
  tokStart = source.length;
  emit({ type: 'EOF' });
  return tokens;
}
