import { restartNameCounters } from './name_counters.js';
import { withInstanceTypes, optionalType } from './type_enc.js';
import { readDocument } from './service_doc.js';
import { LIVE_DECLARED, liveJoin } from './live_text.js';
import { lowerTypePatterns } from './type_patterns.js';
import { rejectUnusedWrites, settleDeclaredWriter } from './writer_body.js';
import * as ASTNodes from './ast.js';
import { declaredTypeNames } from './names.js';
import { isLiteralDefault } from './param_defaults.js';
import { checkChainReceivers, lowerSelfChains } from './chains.js';
import { tokenize, KEYWORDS } from './lexer.js';
import { TT, renderType } from './type_tree.js';
// The generics a bare name stands for, and the count of params each takes.
const anyNullable = () => TT.union(TT.name(['Anything']), TT.null());
const BARE_GENERICS = {
  List: () => TT.of('List', [anyNullable()]),
  Map: () => TT.of('Map', [TT.name(['Anything']), anyNullable()]),
};
const GENERIC_ARITY = { List: 1, Map: 2 };
import { wireLabel } from './codegen/wire_labels.js';
import { encodeAstTypes } from './parser_types.js';
import { lowerSingletonClasses, lowerInheritedBlockCells, lowerBlockDelegation, addRemoteParents, dropRemoteParents, CLASS_SELF, CLASS_BASE } from './singleton_classes.js';
import { lowerBaseLayers } from './base_layers.js';
import { lowerSuperCalls, lowerFunctionSupers, lowerInheritedAppends } from './super_calls.js';
import { hoistTypeNamespaces } from './type_namespaces.js';
import { settleInitExits } from './init_exits.js';
import { lowerClauseList, asNamedBody } from './clause_lists.js';
import { settleValueClauses } from './value_clauses.js';
import { settleSplitDecls } from './split_decls.js';
import { settleDeclines } from './declines.js';
import { resolveSuperclassChain } from './subclass.js';

// The cells a setter is synthesized for: values, and references to Self.
// `new` names only a singleton's constructor (notes/class-singleton-forms-2026-11-13.md).
const isActorKw = (t) => t?.type === 'IDENT' && t.value === 'actor';
// DI is declared with `use` (notes/use-di-2026-11-17.md).
const USE_INNER_MSG = "'use' is a statement on a line of its own — in an expression, write 'use(\"…\")'";
const WHOLE_FILE_ACTOR_MSG = "a whole-file 'actor { … }' must open the file — an inline singleton is named: 'name = actor { … }'";
const NEW_RESERVED_MSG = "'new' is reserved: in a singleton, 'new = (params) -> *{ … }' makes it a class";
import { TEXT_METHODS, BLOB_METHODS, GRAPHEME_TEXT_METHODS } from './text_methods.js';
import { LIST_METHODS, sortsByKey } from './list_methods.js';
import { MAP_METHODS, mapFunction } from './map_methods.js';
// List's functions that take a function, or none: built from `over` and `reduce`.
const LIST_FUNCTIONS = new Set(['map', 'filter', 'find', 'sum']);
import { MATH_METHODS } from './math_methods.js';
import { settleBindValues, bindValue } from './bind_values.js';
import { declaredBind, undeclaredBind } from './ast.js';

// The bang form (`*x.method!(...)`) is a distinct method name from its pure
// counterpart, not a modifier. It exists only on the receiver-ref form, and
// only when the method's return type matches the receiver — i.e. there's a
// same-type result to write back into the ref. `size!`, `empty?!`, `split!`,
// etc. are not methods; calling them is "no such method", same as a typo.
function assertBangValidRef(recv, method, isBang, table) {
  if (!isBang) return;
  const meta = table.get(method);
  // size is parser-special-cased to SizeExpr; the registry lookup misses it.
  if (!meta || meta.returns !== recv) {
    throw new Error(`${recv} has no method \`${method}!\` — bang form exists only for methods that return ${recv}.`);
  }
}

// `@a <- v` writes this actor's published cell. It's one name to the statement forms.
// `*a <- v` (and `*@a <- v`) writes the cell itself, where `a` names a cell holding an
// actor (notes/actor-pointers-2026-11-27.md): the name's token is marked `cellWrite`.
const OPERAND_ENDS = new Set(['IDENT', 'NUMBER', 'STRING', 'INTERP_STRING', 'RPAREN', 'RBRACKET', 'KEYWORD']);
function joinOwnCellWrites(tokensIn) {
  const written = new Set();
  const out = [];
  for (let i = 0; i < tokensIn.length; i++) {
    const [t, next, after] = [tokensIn[i], tokensIn[i + 1], tokensIn[i + 2]];
    const isWrite = (tok) => tok?.type === 'SET' || tok?.type === 'UPDATE';
    const prev = out[out.length - 1];
    const atStatement = !prev || !OPERAND_ENDS.has(prev.type) || (prev.type === 'KEYWORD' && prev.value !== 'self');
    if (t.type === 'STAR' && atStatement && next?.type === 'IDENT' && isWrite(after)) {
      out.push({ ...next, cellWrite: true });
      i++;
    } else if (t.type === 'STAR' && atStatement && next?.type === 'AT' && after?.type === 'IDENT' && isWrite(tokensIn[i + 3])) {
      written.add('@' + after.value);
      out.push({ ...after, value: '@' + after.value, cellWrite: true });
      i += 2;
    } else if (t.type === 'AT' && next?.type === 'IDENT' && isWrite(after)) {
      written.add('@' + next.value);
      out.push({ ...next, value: '@' + next.value });
      i++;
    } else {
      out.push(t);
    }
  }
  return { tokens: out, written };
}

// `x::class` is the class of actor `x`, and `class` is `self::class`: an actor's class is
// a fact about its reference, so `::` (a name in its scope, as declared), not `.` (a
// message it answers). `class` is reserved, so `x::class` can't be a member or a type.
// Only `self::class` is supported for now; it folds to `class`.
// See notes/class-scope-and-inheritance-2026-11-16.md.

// Where `class` is a type: after a name (`x class`), `*`, `|`, a type's `[`, or `as !`. It's
// the class of the actor it's in, the type `Self` named (src/singleton_classes.js
// resolves `class` in value position).
const atTypeOfClass = (tokens, i) => {
  const prev = tokens[i - 1];
  if (!prev) return false;
  if (prev.type === 'IDENT' || prev.type === 'STAR' || prev.type === 'PIPE') return true;
  if (prev.type === 'LBRACKET' && !prev.spaced && tokens[i - 2]?.type === 'IDENT') return true;
  return prev.type === 'BANG' && tokens[i - 2]?.type === 'KEYWORD' && tokens[i - 2].value === 'as';
};

function foldSelfClass(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    // `class::base`, the running class's parent, is one receiver: a name nothing in
    // source can spell (src/singleton_classes.js, CLASS_BASE).
    if (t.type === 'KEYWORD' && t.value === 'class' && tokens[i + 1]?.type === 'DCOLON'
        && tokens[i + 2]?.type === 'KEYWORD' && tokens[i + 2].value === 'base' && tokens[i - 1]?.type !== 'DCOLON') {
      out.push({ ...t, type: 'IDENT', value: CLASS_BASE });
      i += 2;
      continue;
    }
    if (t.type === 'KEYWORD' && t.value === 'class' && atTypeOfClass(tokens, i) && tokens[i + 1]?.type !== 'DCOLON' && tokens[i + 1]?.type !== 'DOT' && tokens[i + 1]?.type !== 'LPAREN') {
      out.push({ ...t, type: 'IDENT', value: 'class' });
      continue;
    }
    if (tokens[i + 1]?.type === 'DCOLON' && tokens[i + 2]?.type === 'KEYWORD' && tokens[i + 2].value === 'class' && tokens[i - 1]?.type !== 'DCOLON') {
      if (t.type === 'KEYWORD' && t.value === 'self') {
        out.push(tokens[i + 2]);
        i += 2;
        continue;
      }
      const shown = t.type === 'IDENT' || t.type === 'KEYWORD' ? `${tokens[i - 1]?.type === 'AT' ? '@' : ''}${t.value}` : 'x';
      throw new Error(`'${shown}::class' isn't supported yet: only 'self::class' (or 'class'), the class of the running actor (line ${t.line})`);
    }
    out.push(t);
  }
  return out;
}

// `text` is one type and nothing else, as a service document writes it: a type
// (`Integer | null`, `List[Text]`, `(Integer) -> (Text)`, a constructor
// profile), optionally a cell (`*Type`, `&Type`), or an interface `{ … }`.
// Throws where it doesn't parse.
export function parseTypeText(text) {
  return parse(tokenize(text), { typeOnly: true });
}

// `text` as a type tree (src/type_tree.js). In a type, `class` is the class of the
// actor it's in, a name.
export function parseTypeTree(text) {
  const tokens = tokenize(text).map(t => t.type === 'KEYWORD' && t.value === 'class' ? { ...t, type: 'IDENT' } : t);
  return parse(tokens, { typeOnly: true, typeTree: true });
}

// The type names `text` uses, as the type grammar reads them: `Integer`,
// `Svc::Point`, `@Pub`; not a function type's field names.
export function typeNamesIn(text) {
  const names = [];
  // In a type, `class` is the class of the actor it's in.
  const tokens = tokenize(text).map(t => t.type === 'KEYWORD' && t.value === 'class' ? { ...t, type: 'IDENT' } : t);
  parse(tokens, { typeOnly: true, typeNamesRead: names });
  return names;
}

// A definition that is a chain of names only, `C = A ^ B`, has the tokens of an
// exponent, `n = x ^ y`. It composes when its head is a class in scope
// (notes/caret-composition-2026-11-19.md). Scope is known only once the file is
// read, so a file with such a chain is read twice: first to learn its classes,
// then with each chain decided. So is `D = A ^ "x"`: when `A` is a class, what
// follows `^` must be a layer.
export function parse(tokensIn, options = {}) {
  // A program's names are numbered from 1 (src/name_counters.js); a type's text, parsed in the
  // middle of a compile, leaves the count where it is.
  if (!options.typeOnly) restartNameCounters();
  checkBareKeywordNames(tokensIn);
  // Empty braces a statement block took are an empty block (src/empty_blocks.js); any others stand
  // as a function's body or a value. Sources lexed apart (an element's attrs and children) are
  // scanned as they're lexed.
  const outer = emptiesSeen;
  emptiesSeen = emptyBracesIn(tokensIn);
  try {
    const program = parseProgram(tokensIn, options);
    const bad = emptiesSeen.find(t => !t.emptyBlock && !t.emptyMap && !t.emptyBody);
    if (bad) throw new Error(`Empty braces here are no body, no block and no value (line ${bad.line})`);
    return program;
  } finally {
    emptiesSeen = outer;
  }
}

// A keyword reserves only its bare name (the inflected \`@over\`, \`#over\` are names), so a
// declaration that starts with one is an error that says so: a function, a cell or a local
// (\`over = …\`, \`over *Integer = …\`), or a type (\`::over = …\`). \`new\`,
// \`update\` and \`set\` declare a class's or a type's own entries as functions (\`new = (…) -> *{ … }\`);
// as anything else, they are names like the rest.
export const KEYWORD_ENTRIES = new Set(['new', 'update', 'set']);
export const keywordNameError = (name, kind, line, use = `use '@${name}' or '#${name}'`) =>
  new Error(`'${name}' is a keyword and can't name ${kind}${use ? `; ${use}` : ''}${line ? ` (line ${line})` : ''}`);
function checkBareKeywordNames(tokens) {
  const STARTS = new Set(['NEWLINE', 'BLOCK_SEP', 'LBRACE']);
  // Each open brace: whether it opens an actor's body (cells) or a function's (locals).
  const braces = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'LBRACE') {
      // A class's params come before its arrow and its actor: \`(n Integer) -> *{\`.
      let b = i - 1;
      if (tokens[b]?.type === '->' || tokens[b]?.type === '-->') b--;
      if (tokens[b]?.type === 'RPAREN') {
        for (let depth = 0; b >= 0; b--) {
          if (tokens[b].type === 'RPAREN') depth++;
          else if (tokens[b].type === 'LPAREN' && --depth === 0) { b--; break; }
        }
      }
      const p = tokens[b];
      braces.push(p?.type === 'STAR' || (p?.type === 'IDENT' && p.value === 'actor') || p?.type === 'POWER');
      continue;
    }
    if (t.type === 'RBRACE') { braces.pop(); continue; }
    const prev = tokens[i - 1];
    if (prev && !STARTS.has(prev.type)) continue;
    let k = i;
    if (t.type === 'DCOLON' && tokens[i + 1]?.type === 'KEYWORD') k = i + 1;
    const kw = tokens[k];
    if (kw?.type !== 'KEYWORD') continue;
    // What follows the name: \`=\`, or a cell's type and then \`=\` (\`over *Integer =\`). A
    // statement keyword takes a name of its own after it (\`use Svc = …\`, \`term T = …\`).
    let j = k + 1;
    if (tokens[j]?.type === 'STAR' && tokens[j + 1]?.type === 'IDENT') j += 2;
    if (tokens[j]?.type !== 'EQUALS') continue;
    // A function's value: a body, an arrow, or params and then one of those.
    let v = j + 1;
    if (tokens[v]?.type === 'LPAREN') {
      for (let depth = 0; v < tokens.length; v++) {
        if (tokens[v].type === 'LPAREN') depth++;
        else if (tokens[v].type === 'RPAREN' && --depth === 0) { v++; break; }
      }
    }
    const fn = tokens[v]?.type === 'LBRACE' || tokens[v]?.type === '->' || tokens[v]?.type === '-->';
    // An entry is a function, or a class for \`new\` (\`new = (…) -> *{ … }\`), or lineal: its value
    // starts on the next line.
    const lineal = tokens[j + 1]?.type === 'NEWLINE' || tokens[j + 1]?.type === 'INDENT';
    if (k === i && KEYWORD_ENTRIES.has(kw.value) && (fn || lineal || (kw.value === 'new' && tokens[j + 1]?.type === 'STAR'))) continue;
    const kind = k > i ? 'a type' : fn ? 'a function' : (braces.length === 0 || braces[braces.length - 1]) ? 'a cell' : 'a local';
    throw keywordNameError(kw.value, kind, kw.line, kind === 'a type' ? '' : undefined);
  }
}

// Braces holding nothing but blank lines and comments (notes/map-and-collection-literals-2026-12-26.md,
// "Braces"): an empty block where they're a block of statements whose value nothing uses (an
// \`if\`'s branch, a \`repeat\`'s or a \`catch\`'s block), and no function's body and no value
// anywhere: an empty reply is \`()\` and an empty silent body \`...\`. An actor's members (\`*{}\`,
// \`actor {}\`, \`^ {}\`) and a claimed shape's (\`as { }\`) are neither.
const BLANK_TOKENS = new Set(['NEWLINE', 'BLOCK_SEP']);
// The empty braces of the parse under way, its own sources' and those lexed apart.
let emptiesSeen = null;
// A source lexed apart within a parse, its empty braces added to the parse's.
function tokenizeApart(source) {
  const tokens = tokenize(source);
  emptiesSeen?.push(...emptyBracesIn(tokens));
  return tokens;
}
function emptyBracesIn(tokens) {
  const found = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'LBRACE') continue;
    let j = i + 1;
    while (BLANK_TOKENS.has(tokens[j]?.type)) j++;
    if (tokens[j]?.type !== 'RBRACE') continue;
    const p = tokens[i - 1];
    if (p?.type === 'STAR' || p?.type === 'POWER' || (p?.type === 'IDENT' && p.value === 'actor')) continue;
    if (p?.type === 'KEYWORD' && p.value === 'as') continue;
    tokens[i].emptyBraces = true;
    found.push(tokens[i]);
  }
  return found;
}

function parseProgram(tokensIn, options) {
  const seen = [];
  const first = parseOnce(tokensIn, { ...options, nameChains: { seen } });
  if (!seen.length) return first;
  const bare = (n) => (n || '').replace(/^@/, '');
  const classes = new Set();
  const collect = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collect); return; }
    if (node.type === 'Actor' && node.name && node.nameChainAt === undefined) {
      classes.add(bare(node.name));
      if (node.sourceName) classes.add(bare(node.sourceName));
    }
    if (node.type === 'Dependency') {
      if (node.name) classes.add(bare(node.name));
      for (const d of node.destructures || []) if (d.local ?? d.name) classes.add(bare(d.local ?? d.name));
    }
    if (typeof node.name === 'string' && node.value?.type === 'Identifier' && node.value.fromUse) classes.add(bare(node.name));
    for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v);
  };
  collect(first);
  // A chain that composes is a class too, for a chain whose head it is.
  const compose = new Set();
  for (let grew = true; grew;) {
    grew = false;
    for (const c of seen) {
      if (c.notLayer || compose.has(c.at) || !classes.has(bare(c.head))) continue;
      compose.add(c.at);
      classes.add(bare(c.name));
      grew = true;
    }
  }
  // After a class, `^` takes a layer.
  const bad = seen.find(c => c.notLayer && classes.has(bare(c.head)));
  if (bad) throw new Error(`In '${bad.name.replace(/^@/, '')}', '${bare(bad.head)}' is a class, so each '^' after it takes a layer: a parent class, a constructor ('*{ … }', '(params) -> *{ … }', '*(params) -->') or a singleton ('{ … }', '-->')`);
  if (!seen.some(c => !c.notLayer)) return first;
  return parseOnce(tokensIn, { ...options, nameChains: { compose } });
}

// Tokens that are grammar by definition: line structure, brackets, separators
// (`;` lexes as NEWLINE). Consuming one is using it.
const STRUCTURAL_TOKENS = new Set(['NEWLINE', 'BLOCK_SEP', 'LPAREN', 'RPAREN', 'LBRACE', 'RBRACE', 'LBRACKET', 'RBRACKET', 'COMMA']);

// A token as an error shows it: its type, and its text when it has one.
// The last token an error showed: the error is about it, so it gives the line.
let lastShown = null;
function shownToken(t) {
  lastShown = t ?? null;
  if (!t) return 'end of input';
  if (t.type === 'EOF') return 'end of input';
  return t.value !== undefined && t.value !== null && t.value !== '' ? `${t.type} '${t.value}'` : t.type;
}

function parseOnce(tokensIn, { typeOnly = false, typeTree = false, nameChains = null, typeNamesRead = null, remotes = null } = {}) {
  const { tokens: joined, written: ownCellWrites } = joinOwnCellWrites(tokensIn);
  // A pass may splice tokens in (`|>`), so it owns its array.
  let tokens = foldSelfClass(joined).slice();
  // A source lexed apart within the file (a handler's, a hole's) is read as the file's tokens
  // are: its own cells' writes joined (\`@a <- v\`), \`self::class\` folded.
  const lexApart = (source) => {
    const { tokens: own, written } = joinOwnCellWrites(tokenizeApart(source));
    for (const name of written) ownCellWrites.add(name);
    return foldSelfClass(own).slice();
  };
  const fileTokens = tokens;
  let pos = 0;
  // An error met while reading the tokens names the line it was met on, unless it
  // names one already: the failing token's.
  const atToken = (read) => {
    lastShown = null;
    try { return read(); } catch (e) {
      if (e instanceof Error && e.line === undefined && !/\(line \d+\)/.test(e.message)) {
        const line = lastShown?.line ?? (tokens[pos] ?? tokens[pos - 1])?.line;
        if (line !== undefined) { e.message += ` (line ${line})`; e.line = line; }
      }
      throw e;
    }
  };
  // A name's node keeps the line it was read on (`loc`), for the errors about it
  // (src/names.js). Passes that walk the tree skip `loc`.
  const located = (make) => (...args) => {
    const node = make(...args);
    const line = tokens === fileTokens ? tokens[pos - 1]?.line : undefined;
    if (line !== undefined) node.loc = { line };
    return node;
  };
  const AST = { ...ASTNodes };
  // A type declaration's line, for the errors about it; not enumerable, so no doc or contract holds it.
  AST.typeDecl = (...args) => {
    const node = ASTNodes.typeDecl(...args);
    const line = tokens === fileTokens ? tokens[pos - 1]?.line : undefined;
    if (line !== undefined) Object.defineProperty(node, 'loc', { value: { line }, configurable: true, enumerable: false, writable: true });
    return node;
  };
  for (const k of ['identifier', 'refRead', 'fnRef', 'refArg', 'assign', 'functionDecl', 'setStatement', 'actorSetStatement', 'actorFieldSet', 'reply', 'returnNode', 'functionCallExpr', 'implicitReturn', 'exprStatement']) {
    AST[k] = located(ASTNodes[k]);
  }
  // `*a <- v`: the statement built for a name read from a `cellWrite` token writes the cell.
  const cellWrites = [];
  for (const k of ['setStatement', 'actorSetStatement']) {
    const make = AST[k];
    AST[k] = (name, ...rest) => {
      const node = make(name, ...rest);
      const i = cellWrites.lastIndexOf(name);
      if (i >= 0) { cellWrites.splice(i, 1); node.cell = true; }
      return node;
    };
  }
  const functionNames = new Set();
  // The local functions whose params are known as their calls are parsed (checkRefArgs).
  const paramsKnown = new Set();
  const localScopes = [new Set()];
  const refVarScopes = [new Map()];
  const readonlyParamScopes = [new Set()];
  const functionParamSlots = new Map();
  const refParamSlots = new Map();
  const labelStack = [];
  // Classes declared inside a class. Each goes on the program's flat list, with
  // `enclosing` naming the class it's declared in (src/outer_reads.js).
  const hoistedClasses = [];
  const hoistNested = (nested, op) => {
    for (const a of nested.nestedActors || []) {
      a.enclosing = op;
      // A class block's `new` is renamed to its class later (src/singleton_classes.js);
      // which `new` this one is in is kept by its body, not its name.
      if (op === 'new') Object.defineProperty(a, 'enclosingBody', { value: nested.functions, enumerable: false });
      hoistedClasses.push(a);
    }
    nested.nestedActors = [];
    // A type declared in a class's constructor block belongs to the class.
    if (op !== '<file-class>') for (const t of nested.types || []) t.ownerClass = op;
  };
  // Suppressed when parsing an expression whose trailing `->` belongs to an
  // outer construct (if-cond, while if-cond, handler-if cond), so that
  // `if x -> body` doesn't get eaten as a bare-form function literal.
  // Re-enabled inside fresh sub-expression contexts (parens, call args, etc.).
  let bareFuncAllowed = true;
  // Inside a one-line actor (`actor -> statement`): the actor-body depth whose
  // body ends at the end of its first statement's line, or 0.
  let stopAtLineEnd = 0;
  // How many actor bodies we're in: 1 is the file's own.
  let actorBodyDepth = 0;
  // The names bound to live strings at an actor's level (src/live_text.js).
  const liveTextNames = new Set();

  // A function's type has its arrow at its top level: one inside a List's or a tuple's
  // (\`List[(Integer) -> (Integer)]\`) is its element's.
  const isFunctionType = t => t === 'Function' || (typeof t === 'string' && topLevelArrow(t));
  function topLevelArrow(t) {
    let depth = 0;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) depth--;
      else if (depth === 0 && '-=~'.includes(c) && t[i + 1] === '>') return true;
    }
    return false;
  }

  // Parse the children array of a HTML_CONSTRUCTOR token. The lexer produces
  // { type: 'text', value }, { type: 'interp', source } (reactive closure),
  // { type: 'strinterp', source } (snapshot splice), and { type: 'dom', ... }
  // segments. For interp/strinterp, the raw source is re-parsed into an AST
  // by swapping the token stream for the duration of the sub-parse.

  // Parse event handler body statements (for on* attrs like onclick={...}).
  // Handles: name <- expr (SetStatement), bare expression statements.
  // Multiple statements separated by newlines or '.' (lineal separator).
  function parseEventHandlerBody() {
    const outer = declCtx;
    declCtx = null;
    try { return parseBody('EOF'); } finally { declCtx = outer; }
  }


  function parseAttrs(rawAttrs) {
    if (!rawAttrs || rawAttrs.length === 0) return [];
    return rawAttrs.map(a => {
      if (a.value.type === 'text') return { name: a.name, value: a.value };
      // A quoted value with holes or splices is a string: live (a hole's closure) when it
      // has a `{{ }}`, else spliced once as the element is made.
      if (a.value.type === 'parts') {
        if (a.name.startsWith('on')) throw new Error(`'${a.name}' takes a handler, written ${a.name}={ … }: a quoted value is text`);
        const live = a.value.parts.some(p => p.type === 'interp');
        const expr = AST.interpolatedString(a.value.parts.map(p => p.type === 'text'
          ? { kind: 'text', value: p.value }
          : { kind: 'expr', expr: parseSource(p.source), ...(p.type === 'strinterp' && live ? { snapshot: true } : {}) }));
        return { name: a.name, value: live ? { type: 'interp', expr, live: true } : { type: 'strinterp', expr } };
      }
      const savedTokens = tokens;
      const savedPos = pos;
      tokens = lexApart(a.value.source);
      pos = 0;
      try {
        // Event handler attrs (on*) contain statement bodies, not expressions.
        if (a.name.startsWith('on')) {
          // A handler is a silent function's body: empty braces are an empty one.
          const body = parseEventHandlerBody();
          return { name: a.name, value: { type: 'handler', body } };
        }
        const expr = parseExpr();
        return { name: a.name, value: { type: 'interp', expr } };
      } finally {
        tokens = savedTokens;
        pos = savedPos;
      }
    });
  }

  // Whether `<tag>`'s content is one Text: its children slot is `Text` in the document of the
  // service it's taken from (a text-only element: HTML's `style`, `textarea`). Otherwise, or with
  // no document, its content is a List of nodes.
  const textOnlyTags = new Map();
  function takesTextOnly(tag) {
    if (textOnlyTags.has(tag)) return textOnlyTags.get(tag);
    let only = false;
    for (const d of dependencies) {
      const ds = (d.destructures || []).find(e => !e.discard && (e.local ?? e.name) === tag);
      if (!ds) continue;
      const doc = (remotes || []).find(r => r.path === d.path)?.service;
      const types = doc && readDocument(doc, d.path)?.__types;
      for (let name = ds.remote ?? ds.name, seen = 0; types?.[name] && seen < 16; seen++) {
        const slot = (types[name].initParams || []).find(q => q.name === 'children');
        if (slot) { only = optionalType(slot.typeEnc) === 'Text'; break; }
        name = types[name].supertypes?.[0]?.supertype;
      }
      break;
    }
    textOnlyTags.set(tag, only);
    return only;
  }

  // An element's content, by its type: one Text's pieces, or a List of nodes, `{ expr }` a slot.
  function domContent(el) {
    if (takesTextOnly(el.tag)) return { children: parseDomChildren(el.children), textOnly: true };
    if (el.nodesError) throw new Error(el.nodesError);
    return { children: parseDomChildren(el.nodes ?? el.children) };
  }
  function domElement(el) {
    const { children, textOnly } = domContent(el);
    const node = AST.domConstructor(el.tag, children, parseAttrs(el.attrs));
    if (textOnly) node.textOnly = true;
    return node;
  }

  function parseDomChildren(rawChildren) {
    return rawChildren.map(c => {
      if (c.type === 'text') return c;
      if (c.type === 'dom') return domElement(c);
      if (c.type === 'slot') return { type: 'slot', expr: parseSource(c.source) };
      const savedTokens = tokens;
      const savedPos = pos;
      tokens = lexApart(c.source);
      pos = 0;
      try {
        const expr = parseExpr();
        return { type: c.type, expr };
      } finally {
        tokens = savedTokens;
        pos = savedPos;
      }
    });
  }

  // One whole expression, from source text lexed apart (a hole's or a splice's).
  function parseSource(source) {
    const savedTokens = tokens;
    const savedPos = pos;
    tokens = lexApart(source);
    pos = 0;
    try {
      const expr = parseExpr();
      if (peek().type !== 'EOF') throw new Error(`Unexpected '${peek().value ?? peek().type}' after the expression '${source}'`);
      return expr;
    } finally {
      tokens = savedTokens;
      pos = savedPos;
    }
  }

  // Build an InterpolatedString AST from an INTERP_STRING token's parts.
  // Each expr-part is re-parsed by swapping the token stream — same
  // sub-parse trick as parseDomChildren above.
  // A string with a `{{ }}` hole is live: the closure `{ "…" }` of the whole string, whose
  // `#{ }` parts are its snapshots (notes/live-text-holes-2026-12-05.md).
  function buildInterpolatedString(rawParts) {
    if (rawParts.some(p => p.kind === 'live')) {
      const str = AST.interpolatedString(rawParts.map(p => p.kind === 'text' ? p
        : { kind: 'expr', expr: parseSource(p.source), ...(p.kind === 'expr' ? { snapshot: true } : {}) }));
      return { type: 'Function', params: [], body: [{ type: 'ImplicitReturn', expr: str, typeName: null }], returnType: null, liveText: true };
    }
    const parts = rawParts.map(p => {
      if (p.kind === 'text') return p;
      const savedTokens = tokens;
      const savedPos = pos;
      tokens = lexApart(p.source);
      pos = 0;
      try {
        // One value, with the \`as T\` it may carry (\`"#{b as Text}"\`), as an arg's.
        const expr = parseArgValue();
        if (peek().type !== 'EOF') throw new Error(`Unexpected '${peek().value ?? peek().type}' after the expression '${p.source}'`);
        return { kind: 'expr', expr };
      } finally {
        tokens = savedTokens;
        pos = savedPos;
      }
    });
    return AST.interpolatedString(parts);
  }

  // Consume a STRING or INTERP_STRING token and return an AST expression node.
  // Use anywhere a string-valued primary expression is accepted.
  function consumeStringExpr() {
    const tok = take();
    if (tok.type === 'INTERP_STRING') return buildInterpolatedString(tok.parts);
    return AST.stringLiteral(tok.value);
  }

  const peek = () => tokens[pos];
  // Effect arrows belong to signatures. A body's arrow is always `->`.
  let inSignature = 0;
  // Inside a type's block: an `as T` clause is a function of the type's value.
  let inTypeBlock = 0;
  let ctorArrow = '->';
  // Every token of the file is accounted for: a structural token by being
  // consumed, any other by being taken — consumed by the code that puts its
  // meaning in the tree. A token read and dropped, or skipped, is a parser bug
  // (checkTokensAccounted). A rewound parse reads a token again, so only a
  // take of its last read counts.
  const readAt = new Array(fileTokens.length).fill(0);
  const takenAt = new Array(fileTokens.length).fill(0);
  const readIn = [];
  let reads = 0;
  // Tokens spliced in at `at` (a `|>`'s value): the read marks move with the tokens.
  const spliceTokens = (at, inserted) => {
    tokens.splice(at, 0, ...inserted);
    if (tokens !== fileTokens) return;
    readAt.splice(at, 0, ...inserted.map(() => 0));
    takenAt.splice(at, 0, ...inserted.map(() => 0));
    readIn.splice(at, 0, ...inserted.map(() => undefined));
  };
  const consume = () => {
    const at = pos;
    const tok = tokens[pos++];
    if (tok?.type === '->' && tok.value !== '->' && inSignature === 0) {
      throw new Error(`'${tok.value}' is only for signatures — a function body's arrow is '->'`);
    }
    if (tokens === fileTokens && at < fileTokens.length) { readAt[at] = ++reads; readIn[at] = declCtx?.name; }
    return tok;
  };
  const take = () => {
    const at = pos;
    const tok = consume();
    if (tok?.cellWrite) cellWrites.push(tok.value);
    if (tokens === fileTokens && at < fileTokens.length) takenAt[at] = readAt[at];
    return tok;
  };
  const checkTokensAccounted = () => {
    for (let i = 0; i < fileTokens.length; i++) {
      const t = fileTokens[i];
      if (t.type === 'EOF' || (readAt[i] && (STRUCTURAL_TOKENS.has(t.type) || takenAt[i] === readAt[i]))) continue;
      const shown = t.value !== undefined ? ` '${t.value}'` : '';
      throw new Error(`Parser bug: ${t.type}${shown} (token ${i}, line ${t.line}) was ${readAt[i] ? 'read and dropped' : 'skipped'} in ${readIn[i] ? `'${readIn[i]}'` : 'the file'}`);
    }
  };
  const skipNewlines = () => { while (peek().type === 'NEWLINE') consume(); };
  // Statements are separated by a line break (`;` is one). `last` is where the
  // previous statement began (-1 before the first); `ends` says whether the
  // current token closes the body.
  const STATEMENT_SEPARATORS = new Set(['NEWLINE', 'BLOCK_SEP', 'EOF']);
  // In an XML attribute block (`<div @color *Text = "black" style={…}>`) the
  // separator is a space, not a line break.
  let inAttrBlock = false;
  // A list's items are separated: `a, b`, or one per line where the list takes
  // that. `open` is where its items start. Two items with nothing between them,
  // or a comma that follows no item (`(, a)`, `a, , b`), is an error.
  const LIST_SEPARATORS = new Set(['COMMA', 'NEWLINE', 'BLOCK_SEP']);
  // A line that ends in an operator continues on the next: `a +` then `b`.
  const takeOp = () => {
    const tok = take();
    while (peek().type === 'NEWLINE') take();
    // `v <| (pos, key: named)`: the parens around an update's args are optional, so the
    // parenthesized args that end the statement are read as the args written bare.
    if (tok.type === 'UPDATE' && peek().type === 'LPAREN') {
      let depth = 0, j = pos;
      for (; j < tokens.length; j++) {
        const t = tokens[j].type;
        if (t === 'LPAREN' || t === 'LBRACKET' || t === 'LBRACE') depth++;
        else if (t === 'RPAREN' || t === 'RBRACKET' || t === 'RBRACE') { depth--; if (depth === 0) break; }
      }
      const after = tokens[j + 1]?.type;
      if (tokens[j]?.type === 'RPAREN' && (after === undefined || ['NEWLINE', 'RBRACE', 'EOF', 'BLOCK_SEP', 'SEMI'].includes(after))) {
        tokens.splice(j, 1);
        tokens.splice(pos, 1);
      }
    }
    return tok;
  };
  // In a bracket, a line break separates items as a comma does: consume it.
  const skipListBreaks = () => {
    if (peek().type !== 'NEWLINE' && peek().type !== 'BLOCK_SEP') return false;
    while (peek().type === 'NEWLINE' || peek().type === 'BLOCK_SEP') take();
    return true;
  };
  // A bracket's items are separated by commas or by line breaks, never both
  // (notes/commas-or-line-breaks-2026-12-29.md). The first separator between two items sets the
  // list's, and one of the other kind is refused, a trailing comma after a list of lines
  // included. `open` is where the items start. `take()` takes a comma or line breaks, and says
  // whether it took one; line breaks an item took count as its list's.
  const LIST_CLOSERS = new Set(['RPAREN', 'RBRACKET', 'RBRACE', 'EOF']);
  const LIST_BREAKS = new Set(['NEWLINE', 'BLOCK_SEP']);
  const listItems = (open, what) => {
    let by = null;
    const separate = (kind, line) => {
      by ??= kind;
      if (by === kind) return;
      throw new Error(kind === 'comma'
        ? `Unexpected ',' (line ${line}): line breaks separate the ${what}`
        : `Expected ',' at the end of the line (line ${line}): commas separate the ${what}`);
    };
    return {
      comma() {
        expectItemBeforeComma(open, what);
        separate('comma', peek().line);
        consume();
      },
      // Every separator and line break up to the next item: whether there were any.
      takeAll() {
        let took = false;
        while (this.take()) took = true;
        return took;
      },
      take() {
        const broke = skipListBreaks();
        if (peek().type === 'COMMA') { this.comma(); return true; }
        let j = pos - 1;
        while (j >= open && LIST_BREAKS.has(tokens[j]?.type)) j--;
        if (j < pos - 1 && j >= open && tokens[j].type !== 'COMMA' && !LIST_CLOSERS.has(peek().type)) separate('line', tokens[j].line);
        return broke;
      },
    };
  };
  const expectListSeparator = (open, what) => {
    if (pos === open || peek().type === 'COMMA' || LIST_SEPARATORS.has(tokens[pos - 1]?.type)) return;
    throw new Error(`Expected ',' between ${what}, got ${shownToken(peek())}`);
  };
  const LIST_OPENERS = new Set(['COMMA', 'LPAREN', 'LBRACE', 'LBRACKET', 'EQUALS']);
  // A comma follows an item: not a list's opening, and not a line break, which
  // already separates the entries around it.
  const expectItemBeforeComma = (open, what) => {
    const before = tokens[pos - 1]?.type;
    if (before === 'NEWLINE' || before === 'BLOCK_SEP') throw new Error(`Unexpected ',' in ${what}: a line break already separates its entries`);
    const k = pos - 1;
    if (k < (open ?? 0) || LIST_OPENERS.has(tokens[k]?.type)) throw new Error(`Unexpected ',' in ${what}`);
  };
  // A list's entries (header entries, a type's fields) are separated by a line
  // break or a comma. `last` is where the previous entry began (-1 before the first).
  const ENTRY_SEPARATORS = new Set(['NEWLINE', 'BLOCK_SEP', 'COMMA', 'EOF']);
  const expectEntryEnd = (last, ends, what) => {
    if (last < 0 || pos === last) return;
    if (ENTRY_SEPARATORS.has(tokens[pos - 1]?.type) || ENTRY_SEPARATORS.has(peek().type) || ends()) return;
    throw new Error(`Expected a line break or ',' between ${what}, got ${shownToken(peek())}`);
  };
  const expectStatementEnd = (last, ends) => {
    if (inAttrBlock || last < 0 || pos === last) return;
    if (STATEMENT_SEPARATORS.has(tokens[pos - 1]?.type) || STATEMENT_SEPARATORS.has(peek().type) || ends()) return;
    throw new Error(`Expected a line break or ';' after a statement, got ${shownToken(peek())}`);
  };
  // `return` is the explicit value-return keyword. `->` is the lambda /
  // body-opener arrow; standing on its own where a statement is expected, it is
  // simply a misplaced arrow (syntax error).
  const isReturnKw = () => peek().type === 'KEYWORD' && peek().value === 'return';

  // Silence is in a declaration's name (`sfn. = …`), never a trailing `.` in its
  // body. `declCtx` is the named declaration whose body is being parsed (null
  // inside a lambda, whose trailing `.` still marks it silent). Inside one, a
  // source `.` / `return .` / `-> .` is an error; inside a silent one, a bare
  // `return` exits early and `return value` is an error.
  let declCtx = null;
  const declFor = (name) => ({ name, silent: name.endsWith('.') });
  const trailingDotError = () => {
    return new Error(`Unexpected '.'`);
  };
  // `set = (params) -> stmt` is a one-line body: the end of its line ends it
  // (a trailing `.` used to), so the next declaration may follow directly.
  const endArrowStatementAtLine = () => {
    let i = pos;
    while (i < tokens.length && tokens[i].type !== 'NEWLINE' && tokens[i].type !== 'BLOCK_SEP' && tokens[i].type !== 'EOF') i++;
    if (tokens[i]?.type === 'NEWLINE') tokens[i] = { type: 'BLOCK_SEP' };
  };
  const atBareReturnEnd = () => {
    const t = peek().type;
    return t === 'NEWLINE' || t === 'RBRACE' || t === 'BLOCK_SEP' || t === 'EOF';
  };
  // After `return` in a silent declaration: a bare `return` is a silent early
  // exit (returns true — caller pushes the terminator); a value is an error.
  const silentReturn = () => {
    if (!declCtx?.silent) return false;
    if (peek().type === 'DOT') throw trailingDotError();
    if (atBareReturnEnd()) return true;
    throw new Error(`'${declCtx.name}' is silent — 'return' takes no value`);
  };
  const skipBlanks = () => { while (peek().type === 'NEWLINE' || peek().type === 'BLOCK_SEP') consume(); };
  const currentScope = () => localScopes[localScopes.length - 1];
  const declareLocal = (name) => { if (name) currentScope().add(name); };

  const isKnownLocal = (name) => localScopes.some(scope => scope.has(name));
  // A block binds a name once as a cell: a local and a cell of one name in one block, or a cell
  // declared twice, is an error naming both lines. A local bound again is SSA rebinding, and an
  // inner block's binding is its own. \`starts\` pairs a statement's index in \`body\` with the
  // line it starts on, as the block's loop read it.
  const oneCellEach = (body, starts) => {
    const lineOf = (i) => { let line; for (const [at, l] of starts) { if (at > i) break; line = l; } return line; };
    const seen = new Map();
    const bindingsOf = (st) => {
      switch (st?.type) {
        case 'RefDecl': return [[st.name, true]];
        case 'Assign': case 'StateAssign': return [[st.name, !!st.isRef]];
        case 'DestructureAssign': case 'ListDestructure':
          return (st.pattern || []).filter(q => !q.discard && typeof q.name === 'string').map(q => [q.name, !!q.cell]);
        default: return [];
      }
    };
    body.forEach((st, i) => {
      for (const [name, cell] of bindingsOf(st)) {
        if (typeof name !== 'string') continue;
        const line = lineOf(i);
        const before = seen.get(name);
        if (before && (cell || before.cell)) {
          if (before.cell && cell) throw new Error(`'${name}' is declared a cell on line ${before.line} and again on line ${line}: a block declares a cell once (line ${line})`);
          const [first, second] = before.cell ? ['declared a cell', 'bound as a local'] : ['bound as a local', 'declared a cell'];
          throw new Error(`'${name}' is ${first} on line ${before.line} and ${second} on line ${line}: in one block a name is a local or a cell, not both. Give one another name (line ${line})`);
        }
        if (!before || cell) seen.set(name, { cell, line });
      }
    });
  };
  const addRef = (name, typeName = null) => refVarScopes[refVarScopes.length - 1].set(name, typeName);
  // A param's name, in its function's scope: it hides any cell of that name around it.
  const LOCAL = Symbol('local');
  const addLocalName = (name) => refVarScopes[refVarScopes.length - 1].set(name, LOCAL);
  const innermostRef = (name) => { for (let i = refVarScopes.length - 1; i >= 0; i--) if (refVarScopes[i].has(name)) return refVarScopes[i].get(name); return undefined; };
  const isRef = (name) => {
    for (let i = refVarScopes.length - 1; i >= 0; i--) if (refVarScopes[i].has(name)) return refVarScopes[i].get(name) !== LOCAL;
    return ownCellWrites.has(name);
  };
  const addReadonlyParam = (name) => { if (name) readonlyParamScopes[readonlyParamScopes.length - 1].add(name); };
  const isReadonlyParam = (name) => readonlyParamScopes.some(s => s.has(name));
  const refType = (name) => { const t = innermostRef(name); return t === LOCAL || t === undefined ? null : t; };
  // Detect << (append) and >> (prepend) as two consecutive LT or GT tokens
  const peekIsAppend = () => peek().type === 'LT' && tokens[pos + 1]?.type === 'LT';
  const peekIsPrepend = () => peek().type === 'GT' && tokens[pos + 1]?.type === 'GT';
  const consumeOverloadOp = () => { take(); take(); }; // eat both tokens
  // Scan from current pos to the next line/block boundary for a `>>` token pair.
  // Used to detect statement-level uses of the prepend operator (`a >> b >> *ns`)
  // so they can be parsed as expressions and desugared by pushExprOrBang.
  const lineHasPrependOp = () => {
    let i = pos;
    while (i < tokens.length) {
      const t = tokens[i].type;
      if (t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'EOF' || t === 'DOT' || t === 'SEMI') return false;
      if (t === 'GT' && tokens[i + 1]?.type === 'GT') return true;
      i++;
    }
    return false;
  };

  // A line of a body: a cell's \`!\` method (\`xs.append!(v)\`) is the cell's write, as in any body;
  // anything else its value.
  const pushLine = (body, expr, typeName) => {
    if (expr.bang && expr.args?.[0]?.type === 'RefRead' && typeName === null) pushExprOrBang(body, expr);
    else body.push(AST.implicitReturn(expr, typeName));
  };
  // Convert a bang TextMethodExpr/BlobMethodExpr/GraphemeTextMethodExpr/ListMethodExpr
  // to a SetStatement, or wrap in ExprStatement.
  // The bang's validity (same-type return) is enforced at the method-parse site by
  // assertBangValidRef; by the time we reach this rewrite the bang is known good.
  const pushExprOrBang = (body, expr) => {
    if (expr.bang && expr.args[0]?.type === 'RefRead') {
      if (expr.type === 'TextMethodExpr') {
        body.push(AST.setStatement(expr.args[0].name, AST.textMethodExpr(expr.method, expr.args)));
      } else if (expr.type === 'BlobMethodExpr') {
        body.push(AST.setStatement(expr.args[0].name, AST.blobMethodExpr(expr.method, expr.args)));
      } else if (expr.type === 'GraphemeTextMethodExpr') {
        body.push(AST.setStatement(expr.args[0].name, AST.graphemeTextMethodExpr(expr.method, expr.args)));
      } else if (expr.type === 'ListMethodExpr') {
        body.push(AST.setStatement(expr.args[0].name, AST.listMethodExpr(expr.method, expr.args)));
      } else if (expr.type === 'MapMethodExpr') {
        body.push(AST.setStatement(expr.args[0].name, AST.mapMethodExpr(expr.method, expr.args)));
      } else {
        body.push(AST.exprStatement(expr));
      }
    } else if (expr.type === 'BinaryExpr' && expr.op === '>>') {
      // Statement-level >> prepend operator. Walk right-assoc chain to collect
      // the values being prepended, then desugar to a single SetStatement that
      // concats those values (in source order) onto the front of the target ref.
      //   1 >> *ns           → ns <- [1] ++ ns
      //   1 >> 2 >> *ns      → ns <- [1, 2] ++ ns      (final: [1, 2, ...orig])
      const values = [];
      let cur = expr;
      while (cur.type === 'BinaryExpr' && cur.op === '>>') {
        values.push(cur.left);
        cur = cur.right;
      }
      if (cur.type === 'RefRead') {
        body.push(AST.setStatement(cur.name,
          AST.listMethodExpr('concat', [AST.listLiteral(values), AST.refRead(cur.name)])));
      } else {
        // Not a ref target — let validation reject the leftover BinaryExpr.
        body.push(AST.exprStatement(expr));
      }
    } else {
      body.push(AST.exprStatement(expr));
    }
  };

  // An extends parent at token `i`: `[@]B`.
  const parentSegmentAt = (i) => {
    const n = tokens[i]?.type === 'AT' ? (tokens[i + 1]?.type === 'IDENT' ? 2 : 0) : (tokens[i]?.type === 'IDENT' ? 1 : 0);
    return n ? { len: n } : null;
  };

  // Token types that end a definition, as after `D = C^`.
  const isDefinitionEnd = (i) => ['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE'].includes(tokens[i]?.type);

  // Index just past the `{ … }` group that opens at `i`, or -1.
  const braceGroupEnd = (i) => {
    let depth = 0;
    for (let j = i; j < tokens.length; j++) {
      const t = tokens[j].type;
      if (t === 'LBRACE') depth++;
      else if (t === 'RBRACE' && --depth === 0) return j + 1;
      else if (t === 'EOF') return -1;
    }
    return -1;
  };

  // A layer of a `^` chain at token `i` (notes/caret-composition-2026-11-19.md), and
  // the index past it, or null:
  //   parent       `T`, `@T`
  //   constructor  `*{ … }`, `(params) -> *{ … }`, `*(params) -->`
  //   singleton    `{ … }`
  //   head         `actor { … }`, a singleton as the first layer only
  // The last token of the lineal body whose \`-->\` is at \`i\`: its closer's, counting the
  // bodies opened inside it, or the one before the end of the file.
  const linealEnd = (i) => {
    let open = 1;
    for (let j = i + 1; j < tokens.length; j++) {
      if (tokens[j].type === 'EOF') return j - 1;
      if (tokens[j].type === '-->') open++;
      const c = closerAt(j);
      if (c && --open === 0) return j + c.length - 1;
    }
    return tokens.length - 1;
  };
  const layerAt = (i, first = false) => {
    if ((isActorKw(tokens[i]) || (first && tokens[i]?.type === 'STAR')) && tokens[i + 1]?.type === 'LBRACE') { const end = braceGroupEnd(i + 1); return end < 0 ? null : { kind: 'head', end }; }
    const seg = parentSegmentAt(i);
    if (seg) return { kind: 'parent', end: i + seg.len };
    const t = tokens[i]?.type;
    if (t === 'LBRACE') { const end = braceGroupEnd(i); return end < 0 ? null : { kind: 'singleton', end }; }
    if (t === '-->') return { kind: 'singleton', end: linealEnd(i) };
    const ctor = constructorFnAt(i);
    if (ctor) return { kind: 'constructor', end: ctor.end };
    if ((t === 'STAR' && tokens[i + 1]?.type === 'LBRACE') || isDelimitedClassStart(i)) {
      // `*{ … }`, or `*( … ) [->] { … }`: the body's `{` follows the params.
      let j = i + 1;
      if (tokens[j]?.type === 'LPAREN') {
        for (let depth = 0; j < tokens.length; j++) {
          if (tokens[j].type === 'LPAREN') depth++;
          else if (tokens[j].type === 'RPAREN' && --depth === 0) { j++; break; }
        }
        if (tokens[j]?.type === 'NEWLINE' && tokens[j + 1]?.type === '-->') j++;
        if (tokens[j]?.type === '-->') return { kind: 'constructor', end: linealEnd(j) };
        if (tokens[j]?.type === '->') j++;
      }
      const end = braceGroupEnd(j);
      return end < 0 ? null : { kind: 'constructor', end };
    }
    return null;
  };

  // A `^` chain at token `i`: `{ kinds, namesOnly }`, or null. A chain is two or more
  // layers joined by `^`, or a parent with a trailing `^` (`V^`, the empty subclass).
  // `^ actor { … }` isn't a layer: `actor` begins a definition only.
  const scanChain = (i = pos) => {
    const first = layerAt(i, true);
    if (!first) return null;
    const kinds = [first.kind];
    let j = first.end;
    let trailing = false;
    while (tokens[j]?.type === 'POWER') {
      const next = layerAt(j + 1);
      if (!next || next.kind === 'head') {
        if (kinds.at(-1) === 'parent' && isDefinitionEnd(j + 1)) { trailing = true; j++; }
        break;
      }
      kinds.push(next.kind);
      j = next.end;
    }
    if (kinds.length < 2 && !trailing) return null;
    const namesOnly = !trailing && kinds.every(k => k === 'parent');
    // A chain of names that goes on is an expression: `x ^ y + 1`.
    if (namesOnly && !isDefinitionEnd(j)) return null;
    return { kinds, namesOnly };
  };

  // Whether the chain at `pos`, defining `op`, composes. A chain of names only
  // composes when its head is a class in scope (see parse).
  // A name followed by `^` that isn't a chain (`D = A ^ "x"`) is an exponent unless
  // its head is a class, when what follows `^` isn't a layer: noted for parse to check.
  const chainHead = () => (tokens[pos].type === 'AT' ? '@' : '') + tokens[pos + (tokens[pos].type === 'AT' ? 1 : 0)].value;
  const chainComposes = (chain, op) => {
    if (!chain) {
      const seg = parentSegmentAt(pos);
      if (seg && tokens[pos + seg.len]?.type === 'POWER' && tokens === fileTokens) nameChains?.seen?.push({ at: pos, name: op, head: chainHead(), notLayer: true });
      return false;
    }
    if (!chain.namesOnly || tokens !== fileTokens) return true;
    if (nameChains?.seen) {
      nameChains.seen.push({ at: pos, name: op, head: chainHead() });
      return true;
    }
    return !!nameChains?.compose?.has(pos);
  };

  // Parse a `^` chain (see scanChain), left to right; a layer further right takes
  // precedence. Today's semantics: the parents, then at most one constructor and at
  // most one singleton, the class's members block.
  //   A ^ B                       parents only — a new class, no changes
  //   C^                          one parent
  //   C ^ (params) -> *{ body }      parents, then a constructor
  //   (params) -> *{ body } ^ { … }  a constructor, then its singleton
  //   actor { … } ^ *{ body }     a singleton head, then a constructor
  function parseComposition(op) {
    const at = pos;
    const supertypes = [];
    let params = [];
    let nested = null;
    let members = null;
    while (true) {
      const layer = layerAt(pos, pos === at);
      if (!layer) break;
      if (layer.kind === 'head' && pos !== at) break;
      if (layer.kind === 'parent') {
        if (nested || members) throw new Error(`In '${op}', a parent class comes before the constructor and singleton layers`);
        const sigil = peek().type === 'AT' ? (take(), '@') : '';
        supertypes.push({ supertype: sigil + expect('IDENT').value });
      } else if (layer.kind === 'constructor') {
        if (nested) throw new Error(`In '${op}', a class has one constructor layer`);
        if (peek().type === 'STAR' && tokens[pos + 1]?.type === 'LBRACE') {
          take(); // *
          nested = parseConstructorBody(op);
        } else {
          let parenSupertypes;
          ({ params, supertypes: parenSupertypes, nested } = parseDelimitedClass(op));
          supertypes.push(...parenSupertypes);
        }
      } else {
        if (members) throw new Error(`In '${op}', a class has one singleton layer`);
        members = parseTrailingMembers(op);
      }
      if (peek().type !== 'POWER') break;
      take(); // ^
      if (isDefinitionEnd(pos)) break; // `V^`
    }
    nested ??= parseActorBody(() => true); // an empty body, same shape as `*{}`
    return { params, supertypes, nested, members };
  }

  const makeNumLiteral = (tok) => {
    if (tok.numKind === 'Decimal') return AST.decimalLiteral(tok.value);
    if (tok.numKind === 'Float')   return AST.floatLiteral(tok.value);
    return AST.intLiteral(tok.value );
  };

  function expect(type, value) {
    const tok = take();
    if (tok.type !== type || (value !== undefined && tok.value !== value)) {
      throw new Error(`Expected ${type}${value ? ` '${value}'` : ''}, got ${shownToken(tok)}`);
    }
    return tok;
  }

  // ── Type parsing ─────────────────────────────────────────────────────────────

  const BUILT_IN_TYPES = new Set(['Integer', 'Text', 'Float', 'Boolean', 'List', 'Map', 'Blob']);
  // A container's `[` follows its name, unspaced: `List[Integer]`.
  const atTypeArg = (at) => tokens[at]?.type === 'LBRACKET' && !tokens[at].spaced;

  function typeLength(offset) {
    if (tokens[offset]?.type === 'AT' && tokens[offset + 1]?.type === 'IDENT') return 1 + typeLength(offset + 1);
    // A parenthesized type: a shape (\`(Integer, k: Text)\`) or a function type (\`(…) -> (…)\`).
    if (tokens[offset]?.type === 'LPAREN') {
      let len = groupLength(offset);
      if (len === 0) return 0;
      if (tokens[offset + len]?.type === '->') {
        const ret = tokens[offset + len + 1];
        // Its reply: \`self\`, \`.\` (silent), or a shape.
        if ((ret?.type === 'KEYWORD' && ret.value === 'self') || ret?.type === 'DOT') len += 2;
        else if (ret?.type === 'LPAREN') { const out = groupLength(offset + len + 1); if (out > 0) len += 1 + out; }
      }
      return len + unionSuffixLength(offset + len);
    }
    if (tokens[offset]?.type !== 'IDENT') return 0;
    let len = 1;
    while (tokens[offset+len]?.type === 'DCOLON' && tokens[offset+len+1]?.type === 'IDENT') len += 2;
    // Its params, one or more, each a type: \`List[Integer]\`, \`Map[Text, Integer]\`.
    if (atTypeArg(offset + len)) {
      let at = offset + len + 1;
      for (let inner = typeLength(at); inner > 0; inner = typeLength(at)) {
        at += inner;
        if (tokens[at]?.type === 'RBRACKET') { len = at + 1 - offset; break; }
        if (tokens[at]?.type !== 'COMMA') break;
        at++;
      }
    }
    return len + unionSuffixLength(offset + len);
  }

  // The tokens a type's union suffix takes at \`at\`: \`| Type\` or \`| null\`, repeatable.
  function unionSuffixLength(at) {
    const offset = at;
    let len = 0;
    while (true) {
      const after = offset + len;
      if (tokens[after]?.type !== 'PIPE') break;
      const nxt = tokens[after+1];
      if (nxt?.type === 'KEYWORD' && nxt.value === 'null') { len += 2; continue; }
      if (nxt?.type === 'IDENT' || nxt?.type === 'AT') {
        const inner = typeLength(after + 1);
        if (inner > 0) { len += 1 + inner; continue; }
      }
      // A parenthesized member: a tuple, a structure, or a function type \`(…) -> (…)\`.
      if (nxt?.type === 'LPAREN') {
        let inner = groupLength(after + 1);
        if (inner > 0 && tokens[after + 1 + inner]?.type === '->' && tokens[after + 2 + inner]?.type === 'LPAREN') {
          const out = groupLength(after + 2 + inner);
          if (out > 0) inner += 1 + out;
        }
        if (inner > 0) { len += 1 + inner; continue; }
      }
      break;
    }
    return len;
  }

  // The tokens a bracketed group takes, \`(\` to its \`)\`; 0 if it doesn't close.
  function groupLength(at) {
    let depth = 0;
    for (let i = at; i < tokens.length; i++) {
      if (tokens[i].type === 'LPAREN') depth++;
      else if (tokens[i].type === 'RPAREN' && --depth === 0) return i - at + 1;
      else if (tokens[i].type === 'EOF') return 0;
    }
    return 0;
  }

  // Parse a single non-union type: a base name with optional `[<type>]` or `::Member`.
  // The atomic form excludes union pipes; parseType wraps this with union handling.
  // The type grammar builds a type tree (src/type_tree.js); `parseType` gives its
  // text, which the AST holds for now.
  // A generic's params, as many as it takes: a List one, its element; a Map two, its key and its
  // value (notes/map-and-collection-literals-2026-12-26.md, "The type"). Any other name takes one.
  const typeArgs = (name, args) => {
    const n = GENERIC_ARITY[name] ?? 1;
    if (args.length !== n) {
      const shown = `${name}[${args.map(renderType).join(', ')}]`;
      throw new Error(name === 'Map' ? `'${shown}': a Map takes two types, its key's and its value's: 'Map[K, V]'`
        : `'${shown}': a ${name} takes one type`);
    }
    return args;
  };
  function parseAtomicType() {
    if (peek().type === 'LPAREN' || ctorProfileAhead(pos)) {
      return parseParenType();
    }
    // A public class is `@Name` as a type too.
    if (peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT') {
      take();
      const name = '@' + take().value;
      typeNamesRead?.push(name);
      return TT.name([name]);
    }
    const tok = take();
    if (tok.type !== 'IDENT')
      throw new Error(`Expected type name, got ${shownToken(tok)}`);
    // \`T?\` is \`T | null\`. The lexer reads a name's \`?\` as part of it (\`empty?\`); a type's
    // name is capitalized, and after a type argument the \`?\` stands alone: \`List[Text]?\`.
    const orNull = (node) => TT.union(node, TT.null());
    const nullable = (name) => /^[A-Z].*\?$/.test(name);
    let typeName = tok.value;
    let q = false;
    if (nullable(typeName)) { typeName = typeName.slice(0, -1); q = true; }
    if (!q && atTypeArg(pos)) {
      take(); // [
      typeNamesRead?.push(typeName);
      // Inside the brackets is the argument's own type: an arrow there is its own, not a
      // header's (parseHeaderReturn).
      const headerReturn = inHeaderReturn;
      inHeaderReturn = false;
      const args = [];
      try {
        args.push(parseTypeNode());
        while (peek().type === 'COMMA') { take(); args.push(parseTypeNode()); }
      } finally { inHeaderReturn = headerReturn; }
      expect('RBRACKET');
      const of = TT.of(typeName, typeArgs(typeName, args));
      if (peek().type === 'QUESTION' && !peek().spaced) { take(); return orNull(of); }
      return of;
    }
    if (q) {
      typeNamesRead?.push(typeName);
      return orNull(BARE_GENERICS[typeName]?.() ?? TT.name([typeName]));
    }
    // A bare \`List\` holds any element, \`List[Anything?]\`; a bare \`Map\` any key and value,
    // \`Map[Anything, Anything?]\`.
    if (BARE_GENERICS[typeName]) return BARE_GENERICS[typeName]();
    if (peek().type === 'DOT' && tokens[pos+1]?.type === 'IDENT') {
      throw new Error(`Unexpected '.' in type '${typeName}.${tokens[pos+1].value}'`);
    }
    // A type reached through an actor — `Svc::Point`, `Class::X`, `A::B::X`.
    const path = [typeName];
    while (peek().type === 'DCOLON' && tokens[pos+1]?.type === 'IDENT') {
      take(); // ::
      path.push(take().value);
    }
    const last = path[path.length - 1];
    if (path.length > 1 && nullable(last)) path[path.length - 1] = last.slice(0, -1);
    typeNamesRead?.push(path.join('::'));
    return path.length > 1 && nullable(last) ? orNull(TT.name(path)) : TT.name(path);
  }

  // Consume an `&Type` token at the current position and continue parsing
  // the rest of the type (`of <inner>`, member access, unions). The `&Type`
  // form arrives as a single AMPERSAND_IDENT token from the lexer; we
  // re-inject the captured name as an IDENT so parseType can handle the
  // remainder uniformly. The swap is undone afterwards: a parse that
  // backtracks must find the token stream as it was.
  function consumeAmpersandTypeForParam() {
    const at = pos;
    const ampTok = peek();
    if (ampTok.type !== 'AMPERSAND_IDENT') {
      throw new Error(`Expected &Type, got ${ampTok.type}`);
    }
    tokens[at] = { ...ampTok, type: 'IDENT' };
    try { return parseType(); } finally { tokens[at] = ampTok; }
  }
  function consumeAmpersandTypeNode() {
    const at = pos;
    const ampTok = peek();
    tokens[at] = { ...ampTok, type: 'IDENT' };
    try { return parseTypeNode(); } finally { tokens[at] = ampTok; }
  }

  // The last type `parseType` read, as a tree: a param keeps it (`typeNode`).
  let lastTypeNode = null;
  function parseType() {
    const node = parseTypeNode();
    lastTypeNode = node;
    return renderType(node);
  }

  function parseTypeNode() {
    let result = parseAtomicType();
    // Union suffix: greedily consumes any number of `| Type` and `| null` segments.
    while (peek().type === 'PIPE') {
      const nxt = tokens[pos + 1];
      if (nxt?.type === 'KEYWORD' && nxt.value === 'null') {
        take(); // |
        take(); // null
        result = TT.union(result, TT.null());
        continue;
      }
      // Any type: a name, a public class, or a parenthesized one (a tuple, a structure, a
      // function type) or a constructor profile.
      if (nxt?.type === 'IDENT' || (nxt?.type === 'AT' && tokens[pos + 2]?.type === 'IDENT') || nxt?.type === 'LPAREN' || ctorProfileAhead(pos + 1)) {
        take(); // |
        const member = parseAtomicType(false);
        result = TT.union(result, member);
        continue;
      }
      break;
    }
    return result;
  }

  function parseParenType() {
    const headerReturn = inHeaderReturn;
    inHeaderReturn = false;
    try { return parseParenTypeIn(headerReturn); } finally { inHeaderReturn = headerReturn; }
  }
  function parseParenTypeIn(headerReturn) {
    // A constructor profile, `(params) -> *{ iface }`: the type of an actor with a
    // `new` (notes/actors-not-classes-2026-11-18.md).
    if (ctorProfileAhead(pos)) {
      const savedArrow = ctorArrow;
      ctorArrow = null;
      const params = parseCtorProfileParams('in a constructor profile');
      const arrow = ctorArrow;
      ctorArrow = savedArrow;
      const iface = parseInlineIface().replace(/\s*\n\s*/g, ' ');
      return TT.ctor(params.map(paramTypeEntry), iface, arrow);
    }
    // Either a function signature type: (..)->(..)
    // Or an object-shaped type: (output: Text) / (Text)
    // We look ahead to see if the first paren group is followed by '->'.
    let i = pos;
    let depth = 0;
    while (i < tokens.length) {
      if (tokens[i].type === 'LPAREN') depth++;
      else if (tokens[i].type === 'RPAREN') {
        depth--;
        if (depth === 0) break;
      }
      i++;
    }
    const after = tokens[i + 1];
    // In a header's return type the arrow opens the body: a function type there is in parens,
    // \`(x) : ((Integer) -> Integer) -> …\`.
    if (after?.type === '->' && !headerReturn) {
      return TT.fn(parseFunctionType());
    }
    return parseObjectType();
  }

  function parseObjectType() {
    expect('LPAREN');
    const fields = [];
    const listOpen = pos;
    const items = listItems(listOpen, 'fields');
    while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
      if (items.take()) continue;
      expectListSeparator(listOpen, 'fields');
      if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
        // name: Type — named field (trailing colon)
        const name = take().value;
        take(); // COLON
        fields.push({ name, type: parseTypeNode() });
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'IDENT') {
        // name Type — named field (whitespace)
        const name = take().value;
        fields.push({ name, type: parseTypeNode() });
      } else if (peek().type === 'IDENT' || peek().type === 'LPAREN') {
        // Unnamed type: a name, or a shape or function type in parens
        fields.push({ name: null, type: parseTypeNode() });
      } else {
        throw new Error(`Expected type in object type, got ${shownToken(peek())}`);
      }
    }
    expect('RPAREN');
    return TT.shape(fields);
  }

  // A function type's inputs, the optional ones bracketed in the one shape: required
  // positional, [optional positional], required named, [optional named]
  // (notes/optional-params-2026-12-04.md).
  function parseFunctionType() {
    expect('LPAREN');
    const inputs = [];
    const listOpen = pos;
    const items = listItems(listOpen, 'inputs');
    // 0 required positional, 1 its group, 2 required named, 3 its group.
    let stage = 0;
    const shapeError = () => new Error(`A function type's inputs go required positional, [optional positional], required named, [optional named] (line ${peek().line})`);
    const input = (optional) => {
      // An unnamed one in parens: a shape, or a function's type (\`(() -> (Integer)) -> (Integer)\`).
      if (peek().type === 'LPAREN') return { type: parseTypeNode(), ...(optional && { optional }) };
      if (peek().type !== 'IDENT') throw new Error('Expected identifier or type in function type input');
      if (tokens[pos + 1]?.type === 'COLON') {
        // name: Type — named field (trailing colon)
        const name = take().value;
        take(); // COLON
        return { name, type: parseTypeNode(), ...(optional && { optional }) };
      }
      if (tokens[pos + 1]?.type === 'IDENT') {
        // name Type — named field (whitespace)
        const name = take().value;
        return { name, type: parseTypeNode(), ...(optional && { optional }) };
      }
      // Unnamed type
      return { type: parseTypeNode(), ...(optional && { optional }) };
    };
    while (peek().type !== 'RPAREN') {
      if (items.take()) continue;
      expectListSeparator(listOpen, 'inputs');
      if (peek().type === 'LBRACKET') {
        take();
        const group = [];
        while (peek().type !== 'RBRACKET') {
          if (peek().type === 'COMMA' && group.length) { take(); continue; }
          if (peek().type === 'LBRACKET') throw new Error(`An optional group holds no group (line ${peek().line})`);
          group.push(input(true));
        }
        take(); // ]
        if (!group.length) throw new Error(`An optional group holds inputs (line ${peek().line})`);
        const named = group.map(i => i.name != null);
        if (named.some(n => n !== named[0])) throw new Error(`An optional group holds positional inputs or named ones, not both (line ${peek().line})`);
        const at = named[0] ? 3 : 1;
        if (stage >= at) throw shapeError();
        stage = at;
        inputs.push(...group);
        continue;
      }
      const one = input(false);
      const at = one.name != null ? 2 : 0;
      if (stage > at) throw shapeError();
      stage = at;
      inputs.push(one);
    }
    expect('RPAREN');
    inSignature++;
    const arrow = expect('->').value;
    inSignature--;
    // Silent output `=> .` — a fire-and-forget signature with no reply, distinct
    // from void `-> ()` (an empty reply). Mirrors the silent body terminator used
    // by function definitions. Nothing can be read from it, so it's always `=>`.
    if (peek().type === 'DOT') {
      if (arrow !== '=>') throw new Error(`'${arrow} .' has nothing to read — a silent function is '=> .'`);
      take();
      return { ...AST.functionType(inputs, [], true), arrow };
    }
    // `=> self`: writes, and yields its own receiver. `-> self` is the identity
    // function. Like `.`, `self` stands alone.
    if (peek().type === 'KEYWORD' && peek().value === 'self') {
      if (arrow === '~>') throw new Error("'~> self' has nothing to read — write '=> self', or '-> self' if it's the identity function");
      take();
      return { ...AST.functionType(inputs, []), returnsSelf: true, arrow };
    }
    const parseOutputs = () => {
      expect('LPAREN');
      const outputs = [];
      const listOpen = pos;
      const items = listItems(listOpen, 'outputs');
      while (peek().type !== 'RPAREN') {
        if (items.take()) continue;
        expectListSeparator(listOpen, 'outputs');
        if (peek().type === 'IDENT') {
          const name = peek().value;
          if (tokens[pos + 1]?.type === 'COLON') {
            // name: Type — named field (trailing colon)
            take(); // name
            take(); // COLON
            const type = parseTypeNode();
            outputs.push({ name, type });
          } else if (tokens[pos + 1]?.type === 'IDENT') {
            // name Type — named field (whitespace)
            take(); // name
            const type = parseTypeNode();
            outputs.push({ name, type });
          } else {
            // Unnamed type
            const type = parseTypeNode();
            outputs.push({ type });
          }
        } else {
          throw new Error('Expected identifier or type in function type output');
        }
      }
      expect('RPAREN');
      return outputs;
    };
    const outputs = parseOutputs();
    // `-> (Integer) | (Text)`: what comes back depends on the path.
    const alternatives = [outputs];
    while (peek().type === 'PIPE' && tokens[pos + 1]?.type === 'LPAREN') {
      take();
      alternatives.push(parseOutputs());
    }
    const shapes = alternatives.length > 1 ? { alternatives } : {};
    // `=> (Integer) | self`: some paths yield a value and others the receiver.
    if (peek().type === 'PIPE' && tokens[pos + 1]?.type === 'KEYWORD' && tokens[pos + 1].value === 'self') {
      take();
      take();
      return { ...AST.functionType(inputs, outputs), ...shapes, orSelf: true, arrow };
    }
    return { ...AST.functionType(inputs, outputs), ...shapes, arrow };
  }

  function getFunctionLiteralSignature(fnNode, slot = null) {
    if (fnNode.type !== 'Function') return null;
    // Its reply's type: written after its body (`-> x : T`) or in its header (`(…) : T ->`); with
    // none, the slot's it fills (`=> self`, `=> .`, `=> ()`).
    const written = fnNode.returnType ?? fnNode.declaredReturn;
    const returnType = written ?? (slot && replyText(slot));
    if (returnType == null) {
      throw new Error('Function signature requires explicit return annotation');
    }
    const inputs = fnNode.params.map(p => {
      if (p.type == null) throw new Error('Function signature requires typed parameters');
      // Positional params ignore names
      if (p.positional === true) return `${p.type}`;
      // Named params require name + type
      return `${p.name}: ${p.type}`;
    }).join(', ');
    if (written == null) return `(${inputs}) -> ${returnType}`;
    const out = (typeof returnType === 'string' && returnType.startsWith('(') && returnType.endsWith(')'))
      ? returnType.slice(1, -1)
      : returnType;
    return `(${inputs}) -> (${out})`;
  }

  // A function type's reply, as written (`Integer` of `(f: (Integer) => (Integer)) -> (Integer)`):
  // what follows its own arrow, the last at its top level, in its parens. Null if there's none.
  function replyTypeText(typeName) {
    const m = replyText(typeName)?.match(/^\((.*)\)$/);
    return m ? m[1] : null;
  }

  // A function type's reply as written, whatever it is (`(Integer)`, `self`, `.`, `()`): what follows
  // its own arrow, the last at its top level. Null if there's none.
  function replyText(typeName) {
    let depth = 0, at = -1;
    for (let i = 0; i < typeName.length; i++) {
      const c = typeName[i];
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) depth--;
      else if (depth === 0 && '-=~'.includes(c) && typeName[i + 1] === '>') at = i + 2;
    }
    return at < 0 ? null : typeName.slice(at).trim();
  }

  function checkFunctionSignature(fnSig, rhsExpr) {
    // A value is judged against the type by its own (src/validate.js checkFunctionTypeClauses), as
    // a function-typed param's arg is (src/assignable.js clauseFits): a param it can do without
    // need not be given. Here a lambda's params and reply are asked for their types, and a List
    // written is refused, the empty overload being written '()'.
    if (rhsExpr.type === 'Function') { getFunctionLiteralSignature(rhsExpr, fnSig); return; }
    if (rhsExpr.type !== 'ListLiteral') return;
    throw new Error(`function signature mismatch: expected ${fnSig}, got a List, which isn't a function${!rhsExpr.elements?.length ? ": the empty overload is '()'" : ''}`);
  }

  function peekPastNewlines(from) {
    let i = from ?? pos;
    while (i < tokens.length && tokens[i].type === 'NEWLINE') i++;
    return i;
  }

  function appendTrailingBlocks(args, allowNewlines) {
    const blocks = [];
    while (true) {
      const lookPos = allowNewlines ? peekPastNewlines() : pos;
      if (tokens[lookPos]?.type === 'LPAREN' && isParenFunctionStart(lookPos)) {
        // Parens trailing block: (params) -> body
        if (allowNewlines) { while (peek().type === 'NEWLINE') consume(); }
        blocks.push(parseFunction());
      } else if (tokens[lookPos]?.type === 'IDENT' && (tokens[lookPos + 1]?.type === '->' || typePatternParamAhead(lookPos))) {
        // Bare-param trailing block: name -> body, or a lone type pattern
        if (allowNewlines) { while (peek().type === 'NEWLINE') consume(); }
        blocks.push(parseFunction());
      } else {
        break;
      }
    }
    if (blocks.length === 0) return;
    const last = args[args.length - 1];
    if (last?.type === 'NamedArgsBag') {
      args.splice(args.length - 1, 0, ...blocks);
    } else {
      args.push(...blocks);
    }
  }

  function checkFunctionArgs(args, calleeName) {
    const slots = functionParamSlots.get(calleeName);
    if (!slots) return;
    const positional = args.filter(a => a.type !== 'NamedArgsBag');
    const namedBag = args.find(a => a.type === 'NamedArgsBag');
    for (const slot of slots) {
      const arg = typeof slot === 'number' ? positional[slot] : namedBag?.fields[slot];
      if (arg?.type === 'Identifier') {
        throw new Error(`'${calleeName}' parameter '${slot}' is a function — use &${arg.name} to pass by reference`);
      }
    }
  }

  // A grant to a function whose params aren't known here (the actor's own, one declared later)
  // is checked where grants are lowered (src/entry_grants.js).
  function checkRefArgs(args, calleeName) {
    const slots = refParamSlots.get(calleeName);
    const positional = args.filter(a => a.type !== 'NamedArgsBag');
    const namedBag = args.find(a => a.type === 'NamedArgsBag');
    if (!slots && !paramsKnown.has(calleeName)) return;
    if (!slots) {
      // No ref params — disallow RefArg
      for (const arg of positional) {
        if (arg.type === 'RefArg') throw new Error(`Cannot pass *${arg.name} to non-ref parameter`);
      }
      if (namedBag) {
        for (const [key, val] of Object.entries(namedBag.fields)) {
          if (val.type === 'RefArg') throw new Error(`Cannot pass *${val.name} to non-ref parameter '${key}'`);
        }
      }
      return;
    }
    for (let i = 0; i < positional.length; i++) {
      // An entry's grant is checked against its param where it's lowered (src/entry_grants.js).
      if (positional[i].type === 'EntryGrant') continue;
      if (slots.has(i) && positional[i].type !== 'RefArg') {
        throw new Error(`Parameter ${i} is ref — grant write capability using *`);
      }
      if (!slots.has(i) && positional[i].type === 'RefArg') {
        throw new Error(`Cannot pass *${positional[i].name} to non-ref parameter`);
      }
    }
    if (namedBag) {
      for (const [key, val] of Object.entries(namedBag.fields)) {
        if (slots.has(key) && val.type !== 'RefArg') {
          throw new Error(`Parameter '${key}' is ref — grant write capability using *`);
        }
        if (!slots.has(key) && val.type === 'RefArg') {
          throw new Error(`Cannot pass *${val.name} to non-ref parameter '${key}'`);
        }
      }
    }
  }

  // `*Type(args)`: a cell's construction. Its callee names a type.
  function parseCellConstruction(typeName) {
    const call = parseForwardCall(typeName);
    call.callee.cellType = true;
    return call;
  }

  function parseForwardCall(name) {
    const args = parseCallArgs();
    appendTrailingBlocks(args, true);
    checkFunctionArgs(args, name);
    checkRefArgs(args, name);
    return AST.functionCallExpr(AST.identifier(name), args);
  }

  // A named-arg key is an IDENT or KEYWORD followed by COLON. Accepting
  // KEYWORDs as keys lets HTML manifest slots like `:type` (collides with
  // the `type` keyword) be reachable from call sites — `input(type: "text")`.
  // The COLON gate ensures this only fires in named-arg position, where
  // bare keywords have no other meaning.
  function isNamedArgKey() {
    const t = peek().type;
    return (t === 'IDENT' || t === 'KEYWORD') && tokens[pos + 1]?.type === 'COLON';
  }

  // An arg's value, with the `as T` it may carry (`f(x as T)`): x as T, as a bind's.
  function parseArgValue() {
    const expr = parseExpr();
    if (isTypeAttestation()) expr.attestedAs = consumeTypeAttestation();
    return expr;
  }

  function parseCallArgs() {
    expect('LPAREN');
    const _prevBare = bareFuncAllowed;
    bareFuncAllowed = true;
    const args = [];
    const namedArgs = {};
    let hasNamed = false;
    const listOpen = pos;
    const items = listItems(listOpen, 'args');
    while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
      if (items.take()) continue;
      expectListSeparator(listOpen, 'args');
      if (isNamedArgKey()) {
        const key = take().value;
        take();
        if (Object.hasOwn(namedArgs, key)) throw new Error(`'${key}' is named twice`);
        namedArgs[key] = parseArgValue();
        hasNamed = true;
      } else {
        args.push(parseArgValue());
      }
    }
    expect('RPAREN');
    bareFuncAllowed = _prevBare;
    if (hasNamed) args.push(AST.namedArgsBag(namedArgs));
    // `f(())`: the empty tuple alone in a call's parens is its args, none
    // (notes/overloads-are-tuples-2026-12-15.md).
    if (args.length === 1 && args[0].emptyTuple) return [];
    return args;
  }

  // A namespace function's args (\`Text.size(t)\`): positional, one or more, laid out as any
  // call's.
  function parseNamespaceArgs(name) {
    const args = parseCallArgs();
    if (args.at(-1)?.type === 'NamedArgsBag') throw new Error(`'${name}' takes no named args`);
    if (!args.length) throw new Error(`'${name}' takes at least one arg`);
    return args;
  }

  function parseSendArgs() {
    expect('LPAREN');
    const _prevBare = bareFuncAllowed;
    bareFuncAllowed = true;
    const args = [];
    const listOpen = pos;
    const items = listItems(listOpen, 'args');
    while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
      if (items.take()) continue;
      expectListSeparator(listOpen, 'args');
      if (peek().type === 'SIGIL') {
        const name = take().value;
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        args.push({ name, typeName, positional: false });
      } else if (isNamedArgKey()) {
        // Named arg: key: value
        const name = take().value;
        take(); // COLON
        const expr = parseArgValue();
        args.push({ name, expr, typeName: null, positional: false });
      } else {
        const expr = parseExpr();
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        args.push({ expr, typeName, positional: true });
      }
    }
    expect('RPAREN');
    bareFuncAllowed = _prevBare;
    return args;
  }

  // Constructor profile in a coercion or file-header dependency, a function answering an actor
  // of that interface: `(params) -> *{ iface }`. `ctorProfileAhead` checks (without consuming)
  // that the `(` at `p` opens one; `parseCtorProfileParams` consumes `(params) -> *` and leaves
  // the parser at the `{`.
  function ctorProfileAhead(p) {
    // `(params) -> *{ iface }`, a function answering an actor of that interface.
    if (tokens[p]?.type !== 'LPAREN') return false;
    const close = closeOfParams(p);
    return close !== -1 && tokens[close + 1]?.type === '->' && tokens[close + 2]?.type === 'STAR' && tokens[close + 3]?.type === 'LBRACE';
  }
  function parseCtorProfileParams(where) {
    expect('LPAREN');
    const items = listItems(pos, 'params');
    skipNewlines();
    const ctorParams = [];
    let separated = true;
    while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
      if (items.take()) { separated = true; continue; }
      if (!separated) throw new Error(`Expected ',' or a newline between params ${where}, got ${shownToken(peek())}`);
      const p = parseOneParam();
      if (p === null) break;
      // A positional entry of one word is its type, as an interface's is (`(Integer, a: Integer)`):
      // a param of no name. A public class's (`(@N)`) is `@N`.
      if (p.positional && !p.rest && p.type == null && p.typeEnc === undefined && typeof p.name === 'string') {
        const { accessor, ...rest } = p;
        ctorParams.push({ ...rest, name: null, type: accessor ? `@${p.name}` : p.name });
      } else ctorParams.push(p);
      separated = false;
    }
    expect('RPAREN');
    inSignature++; ctorArrow = expect('->').value; inSignature--;
    expect('STAR');
    if (peek().type !== 'LBRACE') {
      throw new Error(`Expected '{ ... }' service interface after constructor params ${where}`);
    }
    return ctorParams;
  }

  // Checks whether an LPAREN at startPos opens a function-literal param list.
  // Heuristic: scan to the matching RPAREN at depth 0 and check whether the
  // next token is `->` or `{` — markers that unambiguously indicate a
  // function-literal body. A standalone `.` (silent terminator, not followed
  // by an IDENT — i.e. not a method call) also counts.
  // When allowNewlines is true, NEWLINEs between `)` and the body marker are
  // skipped (used in declaration contexts where a multi-line form is allowed).
  function isParenFunctionStart(startPos, allowNewlines = false) {
    const p = startPos !== undefined ? startPos : pos;
    if (tokens[p]?.type !== 'LPAREN') return false;
    let depth = 0;
    for (let i = p; i < tokens.length; i++) {
      const t = tokens[i].type;
      if (t === 'LPAREN') depth++;
      else if (t === 'RPAREN') {
        depth--;
        if (depth === 0) {
          let j = i + 1;
          // A second group binds fields of the request: `(x)(:fr) -> { … }`.
          if (tokens[j]?.type === 'LPAREN') {
            const close = closeOfParams(j);
            if (close !== -1 && ['LBRACE', '->', '-->'].includes(tokens[close + 1]?.type)) j = close + 1;
          }
          if (allowNewlines) while (tokens[j]?.type === 'NEWLINE') j++;
          const next = tokens[j];
          if (!next) return false;
          // A header's return type: after a param list's \`)\`, a \`:\` has no other meaning.
          if (next.type === '->' || next.type === '-->' || next.type === 'LBRACE' || next.type === 'COLON') return true;
          // Silent terminator: `.` with no following IDENT/KEYWORD (i.e. not
          // a method-call dot — those are followed by an identifier).
          if (next.type === 'DOT') {
            const after = tokens[j + 1]?.type;
            return after !== 'IDENT' && after !== 'KEYWORD';
          }
          return false;
        }
      } else if (t === 'EOF') return false;
    }
    return false;
  }

  // The index of the RPAREN matching the LPAREN at `p`, or -1.
  function closeOfParams(p) {
    let depth = 0;
    for (let i = p; i < tokens.length; i++) {
      const t = tokens[i].type;
      if (t === 'LPAREN') depth++;
      else if (t === 'RPAREN' && --depth === 0) return i;
      else if (t === 'EOF') return -1;
    }
    return -1;
  }

  // A paren group before a function's body (`{` or `->`): its request's fields. One
  // followed by anything else is the body's first statement (`(:a, :b) = args`).
  function requestGroupAhead() {
    if (peek().type !== 'LPAREN') return false;
    const close = closeOfParams(pos);
    const next = close === -1 ? null : tokens[close + 1]?.type;
    return next === 'LBRACE' || next === '->' || next === '-->';
  }

  // The group after a function's params that binds fields of its request
  // (notes/receiving-from-2026-11-30.md): `(:fr)` or `(fr: f)`. Only `fr`.
  function parseRequestFields(params) {
    expect('LPAREN');
    const fields = [];
    const only = "binds fields of the function's request, and the one it reads is 'fr': write '(:fr)' or '(fr: name)'";
    while (peek().type !== 'RPAREN') {
      if (fields.length) {
        if (peek().type !== 'COMMA') throw new Error(`The group after a function's params ${only}`);
        consume();
      }
      let key, name;
      if (peek().type === 'SIGIL') { key = name = take().value; }
      else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON' && tokens[pos + 2]?.type === 'IDENT') {
        key = take().value; take(); name = take().value;
      } else throw new Error(`The group after a function's params ${only}`);
      if (key !== 'fr') throw new Error(`'${key}' in the group after a function's params: it ${only}`);
      if (fields.some(f => f.key === key)) throw new Error(`'fr' is bound twice in the group after a function's params`);
      if (params.some(p => p.name === name)) throw new Error(`'${name}' is a param and the request's '${key}': name one of them differently`);
      fields.push({ key, name });
    }
    if (!fields.length) throw new Error(`The group after a function's params ${only}`);
    expect('RPAREN');
    return fields;
  }

  function parseFunctionParamsParen() {
    expect('LPAREN');
    const params = [];
    const items = listItems(pos, 'params');
    let separated = true;
    while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
      if (items.take()) { separated = true; continue; }
      if (!separated) {
        throw new Error(`Expected ',' between params, got ${shownToken(peek())}`);
      }
      separated = false;
      if (peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT') {
        throw new Error(`Cannot publish param '${tokens[pos + 1].value}' of a function — '@' marks class and file params only`);
      }
      const p = parseOneParam();
      if (!p) break;
      params.push(p);
    }
    expect('RPAREN');
    // Its request's fields, carried on the list to the function they're params of
    // (moved onto the function node by moveRequestFields).
    if (requestGroupAhead()) Object.defineProperty(params, 'requestFields', { value: parseRequestFields(params), configurable: true, enumerable: false });
    return params;
  }

  // A param default: a literal, or any expression (see
  // notes/param-default-expressions-2026-11-10.md). A literal followed by
  // more of an expression (`1 + 2`) is an expression.
  function parseDefaultValue() {
    const saved = pos;
    try {
      const lit = parseDefaultLiteral();
      if (isDefaultEnd()) return lit;
    } catch { /* not a literal */ }
    pos = saved;
    return parseExpr();
  }
  function isDefaultEnd() {
    const t = peek().type;
    return t === 'COMMA' || t === 'RPAREN' || t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'EOF' ||
      t === 'EQUALS' || t === 'GT' || t === 'PIPE';
  }
  // An untyped param takes its default's type: a literal's here, any other's once the
  // types it reads are known (typeParamsFromDefaults, src/param_defaults.js).
  function typeOfDefault(p, dv) {
    const t = inferDefaultType(dv);
    if (!t && !isLiteralDefault(dv)) p.typeFromDefault = true;
    return t;
  }

  // Shared default-value helpers for parseFunctionParams
  function parseDefaultLiteral() {
    if (peek().type === 'NUMBER') return makeNumLiteral(take());
    if (peek().type === 'MINUS' && tokens[pos + 1]?.type === 'NUMBER') {
      take(); // -
      const tok = take();
      return makeNumLiteral({ ...tok, value: '-' + tok.value });
    }
    if (peek().type === 'STRING') return AST.stringLiteral(take().value);
    if (peek().type === 'KEYWORD' && (peek().value === 'true' || peek().value === 'false')) return AST.boolLiteral(take().value === 'true');
    if (peek().type === 'KEYWORD' && peek().value === 'null') { take(); return AST.nullLiteral(); }
    if (peek().type === 'LPAREN' && tokens[pos + 1]?.type === 'RPAREN') { consume(); consume(); return AST.objectLiteral([]); }
    throw new Error(`Expected literal default value, got ${shownToken(peek())}`);
  }
  function inferDefaultType(node) {
    if (node.type === 'IntLiteral') return 'Integer';
    if (node.type === 'DecimalLiteral') return 'Decimal';
    if (node.type === 'FloatLiteral') return 'Float';
    if (node.type === 'StringLiteral') return 'Text';
    if (node.type === 'BoolLiteral') return 'Boolean';
    return null;
  }

  function parseWhileBody() {
    const body = [];
    let last = -1;
    while (peek().type !== 'RBRACE' && peek().type !== 'EOF') {
      expectStatementEnd(last, () => false);
      last = pos;
      skipNewlines();
      if (peek().type === 'RBRACE' || peek().type === 'EOF') break;
      // `use` in a loop body binds over the whole of it (src/validate.js).
      if (peek().type === 'KEYWORD' && peek().value === 'use' && isUseStatementAt(pos)) {
        body.push(...parseInnerUse());
        continue;
      }
      if (atSelfValue() && !indexSetAhead()) {
        take(); // self
        body.push({ ...AST.returnNode(selfReturnFields()), tailValue: true });
        continue;
      }
      if (isReturnKw()) {
        take();
        if (silentReturn()) { skipNewlines(); body.push(AST.silentTerminator()); break; }
        if (peek().type === 'DOT') {
          if (declCtx) throw trailingDotError();
          take(); body.push(AST.silentTerminator()); break;
        }
        body.push(AST.returnNode(parseReplyFields(true)));
        continue;
      }
      // Block-label syntax inside while body — same desugar as elsewhere.
      {
        const labeledNode = tryParseLabeledConstruct();
        if (labeledNode) {
          body.push(labeledNode.isVoid
            ? AST.exprStatement(labeledNode)
            : AST.implicitReturn(labeledNode));
          continue;
        }
      }
      if (peek().type === 'KEYWORD' && peek().value === 'repeat') {
        // Nested repeat — supported when inside an enclosing labeled scope so
        // `if cond #label` can break out of the nested loop. The recursion
        // shares the same labelStack so HASH_IDENT resolution still works.
        body.push(parseRepeatStatement());
        continue;
      }
      if (peek().type === 'KEYWORD' && peek().value === 'catch') {
        take(); // 'catch'
        body.push(AST.exprStatement(parseCatchExpr()));
        continue;
      }
      if (peek().type === 'HASH_IDENT' && labelStack.includes('#' + peek().value)) {
        // Label invocation as a statement (bare, empty parens, or value form).
        const tok = take();
        const labelName = '#' + tok.value;
        let valueExpr = null;
        if (peek().type === 'LPAREN') {
          take();
          if (peek().type !== 'RPAREN') valueExpr = parseExpr();
          expect('RPAREN');
        }
        body.push(AST.exprStatement(AST.labelInvoke(labelName, valueExpr)));
        continue;
      }
      if (peek().type === 'KEYWORD' && peek().value === 'if') {
        take(); // 'if'
        const cond = parseIfCond({ skipLines: true });
        const isLabelExit = peek().type === 'HASH_IDENT' && labelStack.includes('#' + peek().value);
        if (peek().type !== 'LBRACE' && !isReturnKw() && !isLabelExit && !atIfValue()) {
          throw new Error(`Expected '{', 'return', or label exit after if condition in while body`);
        }
        const thenBranch = parseIfBranch();
        let elseBranch = null;
        skipNewlines();
        if (peek().type === 'KEYWORD' && peek().value === 'else') {
          take(); // else
          skipNewlines();
          if (peek().type === 'KEYWORD' && peek().value === 'if') {
            take(); // if
            elseBranch = parseIfExpr();
          } else {
            elseBranch = parseIfBranch();
          }
        }
        body.push(AST.implicitReturn(AST.ifExpr(cond, thenBranch, elseBranch)));
        continue;
      }
      if (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE')) {
        const isUpdate = tokens[pos + 1]?.type === 'UPDATE', waits = !!tokens[pos + 1]?.waits;
        const name = take().value;
        // Whether it's a cell is the binding's, once names are resolved (refuseNonCellSets).
        if (isReadonlyParam(name)) throw new Error(`Cannot ${isUpdate ? 'update' : 'set'} '${name}' — '&Type' parameters are read-only; declare as '*Type' for write capability`);
        takeOp(); // SET (<-) or UPDATE (<|)
        const value = parseArgValue();
        body.push(AST.setStatement(name, value, { updateOp: isUpdate ? '<|' : undefined, waits }));
      } else if (isTypedBindStart(true)) {
        parseTypedBind(body);
      } else if (isDestructureStart()) {
        // A reply's values taken apart, as in a body.
        const stmt = peek().type === 'LBRACKET' ? parseListDestructureAssign() : parseDestructureAssign();
        for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
        body.push(stmt);
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = take().value;
        take(); // EQUALS
        declareLocal(name);
        const value = parseRHSValue(name);
        body.push(value.type === 'TypedValue'
          ? AST.assign(name, value.expr, value.typeName)
          : AST.assign(name, value));
      } else if (peek().type === 'DOLLAR_IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = take().value;
        take(); // EQUALS
        const value = parseExpr();
        body.push(AST.stateAssign(name, value));
      } else {
        pushExprOrBang(body, parseLoopCall());
      }
    }
    return body;
  }

  // A call, as a statement of a loop's body: `f(x)`, `a.b!(x)`, or a function named bare
  // (`sync!`). Any other value has nothing to go to there.
  function parseLoopCall() {
    const at = pos;
    const expr = peek().type === 'IDENT' || peek().type === 'AT' ? parseExpr() : null;
    const named = expr?.type === 'Identifier' && /[!.]$/.test(expr.name);
    if (!expr || !(named || /CallExpr$|MethodExpr$/.test(expr.type))) {
      pos = at;
      throw new Error(`Unexpected token in while body: ${shownToken(peek())}`);
    }
    return named ? AST.functionCallExpr(expr, []) : expr;
  }

  function parseRepeatStatement() {
    take(); // 'repeat'
    const next = peek();
    if (next.type !== 'KEYWORD' || (next.value !== 'while' && next.value !== 'until')) {
      throw new Error(`Expected 'while' or 'until' after 'repeat', got ${shownToken(next)}`);
    }
    const negated = next.value === 'until';
    take(); // 'while' or 'until'
    // Optional parens around condition — detect by scanning for matching ) followed by { or stmt
    let hasParen = false;
    if (peek().type === 'LPAREN') {
      let depth = 0, i = pos;
      while (i < tokens.length) {
        if (tokens[i].type === 'LPAREN') depth++;
        else if (tokens[i].type === 'RPAREN') { depth--; if (depth === 0) break; }
        i++;
      }
      const after = tokens[i + 1];
      hasParen = after && (after.type === 'LBRACE' || after.type === 'DOLLAR_IDENT' || (after.type === 'IDENT' && tokens[i + 2]?.type === 'EQUALS'));
    }
    if (hasParen) take();
    const cond = parseExpr();
    if (hasParen) expect('RPAREN');
    const empty = takeEmptyBlock();
    if (empty !== undefined) return { ...AST.whileStatement(cond, [], negated), emptyBlock: empty };
    if (peek().type === 'LBRACE') {
      // Block form
      take();
      const body = parseWhileBody();
      expect('RBRACE');
      return AST.whileStatement(cond, body, negated);
    }
    // Single-line form: repeat while/until <cond> <stmt>
    const body = [];
    if (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE')) {
      const isUpdate = tokens[pos + 1]?.type === 'UPDATE', waits = !!tokens[pos + 1]?.waits;
      const name = take().value;
      // Whether it's a cell is the binding's, once names are resolved (refuseNonCellSets).
      if (isReadonlyParam(name)) throw new Error(`Cannot ${isUpdate ? 'update' : 'set'} '${name}' — '&Type' parameters are read-only; declare as '*Type' for write capability`);
      takeOp(); // SET (<-) or UPDATE (<|)
      const value = parseArgValue();
      body.push(AST.setStatement(name, value, { updateOp: isUpdate ? '<|' : undefined, waits }));
    } else if (peek().type === 'DOLLAR_IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
      const name = take().value;
      take(); // EQUALS
      const value = parseExpr();
      body.push(AST.stateAssign(name, value));
    } else if (isTypedBindStart(true)) {
      parseTypedBind(body);
    } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
      const name = take().value;
      take(); // EQUALS
      declareLocal(name);
      const value = parseRHSValue(name);
      body.push(value.type === 'TypedValue'
        ? AST.assign(name, value.expr, value.typeName)
        : AST.assign(name, value));
    } else {
      pushExprOrBang(body, parseLoopCall());
    }
    return AST.whileStatement(cond, body, negated);
  }

  // \`lineal\`: a \`-->\` body, which runs past blank lines to its closer or the end of the file.
  function parseFunctionBody(stopToken = 'RBRACE', { implicitReplyFields = false, lineal = false } = {}) {
    const body = [];
    let last = -1;
    const atStop = () => (lineal ? atLinealEnd() : peek().type === stopToken || peek().type === 'EOF');
    while (!atStop()) {
      expectStatementEnd(last, () => peek().type === 'DOT' || (lineal && atLinealEnd()));
      last = pos;
      if (lineal) skipBlanks(); else skipNewlines();
      if (atStop()) break;
      // `use` in a block binds over the whole of it (src/validate.js).
      if (peek().type === 'KEYWORD' && peek().value === 'use' && isUseStatementAt(pos)) {
        body.push(...parseInnerUse());
        continue;
      }
      if (peek().type === 'DOT') {
        if (declCtx) throw trailingDotError();
        take();
        body.push(AST.silentTerminator());
        break;
      }
      // Block-label syntax: `#label <if|repeat|over|{}>` desugars to
      // `catch #label { construct }`. See spec §5.
      {
        const labeledNode = tryParseLabeledConstruct();
        if (labeledNode) {
          body.push(labeledNode.isVoid
            ? AST.exprStatement(labeledNode)
            : AST.implicitReturn(labeledNode));
          continue;
        }
      }
      if (atSelfValue() && !indexSetAhead()) {
        take(); // self
        body.push({ ...AST.returnNode(selfReturnFields()), tailValue: true });
      } else if (isReturnKw()) {
        take(); // 'return'
        if (silentReturn()) { skipNewlines(); body.push(AST.silentTerminator()); break; }
        if (peek().type === 'DOT') {
          if (declCtx) throw trailingDotError();
          take(); // '.'
          body.push(AST.silentTerminator());
          break;
        }
        body.push(AST.returnNode(parseReplyFields(true) ));
      } else if (peek().type === 'LPAREN' && tokens[pos + 1]?.type === 'RPAREN' && STATEMENT_ENDS.has(tokens[pos + 2]?.type)) {
        // Void marker `()` as tail expression — pushes empty Return that the
        // outer braced-body normalizer collapses to returnType = '()'.
        take(); take();
        body.push(AST.returnNode([]));
        break;
      } else if (fieldSetAhead()) {
        // `c.n <- v`, `C.count <- v`, `class::total <- v`
        body.push(parseFieldSet());
      } else if (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE')) {
        const isUpdate = tokens[pos + 1]?.type === 'UPDATE', waits = !!tokens[pos + 1]?.waits;
        const name = take().value;
        // Whether it's a cell is the binding's, once names are resolved (refuseNonCellSets).
        if (isReadonlyParam(name)) throw new Error(`Cannot ${isUpdate ? 'update' : 'set'} '${name}' — '&Type' parameters are read-only; declare as '*Type' for write capability`);
        takeOp(); // SET (<-) or UPDATE (<|)
        // Check if first arg is named (key: value)
        if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
          const args = [];
          const key = take().value; take(); // COLON
          args.push({ name: key, expr: parseExpr(), positional: false });
          while (peek().type === 'COMMA') {
            take();
            if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
              const k = take().value; take(); // COLON
              args.push({ name: k, expr: parseExpr(), positional: false });
            } else {
              args.push({ expr: parseExpr(), positional: true });
            }
          }
          body.push(AST.actorSetStatement(name, args, { updateOp: isUpdate ? '<|' : undefined, waits }));
        } else {
          const firstExpr = parseArgValue();
          if (peek().type === 'COMMA') {
            const args = [{ expr: firstExpr, positional: true }];
            while (peek().type === 'COMMA') {
              take();
              if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
                const key = take().value; take(); // COLON
                args.push({ name: key, expr: parseExpr(), positional: false });
              } else {
                args.push({ expr: parseExpr(), positional: true });
              }
            }
            body.push(AST.actorSetStatement(name, args, { updateOp: isUpdate ? '<|' : undefined, waits }));
          } else {
            body.push(AST.setStatement(name, firstExpr, { updateOp: isUpdate ? '<|' : undefined, waits }));
          }
        }
      } else if (isTypedBindStart(true)) {
        if (isRef(peek().value)) {
          throw new Error(`Cannot re-bind ref '${peek().value}' with typed assignment — use '${peek().value} <- value' to set`);
        }
        parseTypedBind(body);
      } else if (isBareTypeDeclStart()) {
        const name = take().value;
        const typeName = parseType();
        declareLocal(name);
        body.push(AST.bareTypeDecl(name, typeName));
      } else if (coreDestructureAhead()) {
        bindCoreFunctions();
      } else if (implicitReplyFields && isDestructureStart()) {
        // Ambiguous: could be destructure OR implicit return — try reply fields, check for stop
        const savedPos2 = pos;
        const fields = parseReplyFields(true);
        if (fields.length > 0 && atStop()) {
          body.push(AST.reply(fields));
        } else {
          pos = savedPos2;
          if (peek().type === 'LBRACKET') {
            const stmt = parseListDestructureAssign();
            for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
            body.push(stmt);
          } else {
            const stmt = parseDestructureAssign();
            for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
            body.push(stmt);
          }
        }
      } else if (isDestructureStart()) {
        if (peek().type === 'LBRACKET') {
          const stmt = parseListDestructureAssign();
          for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
          body.push(stmt);
        } else {
          const stmt = parseDestructureAssign();
          for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
          body.push(stmt);
        }
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = take().value;
        if (isRef(name)) {
          throw new Error(`Cannot re-bind ref '${name}' with '=' — use '${name} <- value' to set`);
        }
        take(); // EQUALS
        declareLocal(name);
        // name = *TypeName(args) — ref constructor form (prefix `*` is the
        // cell sigil; what follows must be a scalar core type with a call).
        if (peek().type === 'STAR' && tokens[pos + 1]?.type === 'IDENT') {
          take(); // *
          const typeName = parseType();
          addRef(name);
          const value = parseCellConstruction(typeName);
          // `v = *T(…)` is `v *T = T(…)`: the cell has its type.
          body.push(AST.refDecl(name, typeName, value));
        } else {
          const value = parseRHSValue(name);
          if (value.type === 'Function') {
            functionNames.add(name);
            const slots = new Set();
            value.params.forEach((p, i) => {
              if (isFunctionType(p.type)) slots.add(p.positional ? i : (p.key ?? p.name));
            });
            if (slots.size > 0) functionParamSlots.set(name, slots);
            const rSlots = new Set();
            value.params.forEach((p, i) => {
              if (p.ref) rSlots.add(p.positional ? i : (p.key ?? p.name));
            });
            if (rSlots.size > 0) refParamSlots.set(name, rSlots);
            paramsKnown.add(name);
          }
          if (value.type === 'TypedValue') {
            body.push(AST.assign(name, value.expr, value.typeName));
          } else {
            body.push(coercedToShape(AST.assign(name, value)));
          }
        }
      } else if (peek().type === 'HASH_IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = '#' + take().value;
        take(); // EQUALS
        const value = parseRHSValue(name);
        if (value.type === 'Function') {
          functionNames.add(name);
        }
        if (value.type === 'TypedValue') {
          body.push(AST.assign(name, value.expr, value.typeName));
        } else {
          body.push(AST.assign(name, value));
        }
      } else if (peek().type === 'DOLLAR_IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = take().value;
        take(); // EQUALS
        const value = parseExpr();
        body.push(AST.stateAssign(name, value));
      } else if (peek().type === 'KEYWORD' && peek().value === 'repeat') {
        body.push(parseRepeatStatement());
      } else if (implicitReplyFields) {
        // Implicit return — try reply field syntax first, fall back to expression
        const savedPos = pos;
        // A statement the reply-field syntax can't read (`v.ref...`) is an
        // expression: fall through to parseExpr below.
        let fields = [];
        try { fields = parseReplyFields(true); } catch { pos = savedPos; }
        const next = peek().type;
        const isMultiOrNamed = fields.length > 1 || (fields.length === 1 && !fields[0].positional);
        if (isMultiOrNamed && (atStop() || next === 'NEWLINE' || next === 'SEMICOLON' || (lineal && next === 'BLOCK_SEP'))) {
          // Multi-value or named implicit return — new forms only parseReplyFields handles
          body.push(AST.reply(fields));
        } else {
          // Single-value — fall back to parseExpr which correctly resolves refs, state vars, etc.
          pos = savedPos;
          const expr = parseExpr();
          let typeName = null;
          if (isTypeAttestation()) { typeName = consumeTypeAttestation(); }
          pushLine(body, expr, typeName);
        }
      } else {
        const expr = parseExpr();
        let typeName = null;
        if (isTypeAttestation()) { typeName = consumeTypeAttestation(); }
        pushLine(body, expr, typeName);
      }
    }
    return body;
  }

  // Bare params: `x ->`, or several, `a, b ->`, on one line. Names only: a typed
  // param needs the parens (notes/clause-lists-2026-11-25.md, "Arrow params").
  // A list of several is a param list only where nothing to its left owns the
  // comma: right of `=`, or a line of its own in a multi-line list.
  function bareParamsAhead(i = pos) {
    if (typePatternParamAhead(i)) return true;
    for (let j = i; ; j += 2) {
      if (tokens[j]?.type !== 'IDENT') return false;
      if (tokens[j + 1]?.type === '->' || tokens[j + 1]?.type === '-->') return true;
      if (tokens[j + 1]?.type !== 'COMMA') return false;
    }
  }
  const severalBareParamsAhead = (i = pos) => tokens[i + 1]?.type === 'COMMA' && bareParamsAhead(i);
  // A lone type pattern as the one param, as a lone name is: `Point(a, b) -> a * b`. A call is
  // never followed by `->`, so a `Name(…)` with one after its `)` is the param
  // (notes/a-type-s-block-is-a-singleton-2026-12-07.md).
  function typePatternParamAhead(i = pos) {
    const open = typePatternAt(i);
    if (open < 0) return false;
    let depth = 0;
    for (let j = open; j < tokens.length; j++) {
      const t = tokens[j].type;
      if (t === 'LPAREN') depth++;
      else if (t === 'RPAREN' && --depth === 0) return tokens[j + 1]?.type === '->' || tokens[j + 1]?.type === '-->';
    }
    return false;
  }
  function takeBareParams(type = null) {
    if (typePatternParamAhead()) {
      const tp = parseTypePattern();
      return [{ name: `__pattern${++valueParamSeq}`, type: tp.typeName, positional: true, typePattern: tp }];
    }
    const params = [{ name: take().value, type, positional: true }];
    while (peek().type === 'COMMA') { take(); params.push({ name: take().value, type, positional: true }); }
    return params;
  }

  // ── Overloads in parens: their clauses (src/clause_lists.js) ─────────────────
  // An entry is a clause when an `->` follows at its depth before it ends: at the
  // end of its line, or, in a one-line list, at its comma. `else` starts one too.
  function clauseAhead(lineMode) {
    if (atKw('else')) return true;
    for (let j = pos, depth = 0; j < tokens.length; j++) {
      const t = tokens[j].type;
      if (t === 'LPAREN' || t === 'LBRACKET' || t === 'LBRACE') depth++;
      else if (t === 'RPAREN' || t === 'RBRACKET' || t === 'RBRACE') { if (--depth < 0) return false; }
      else if (depth === 0 && t === '->') return j > pos;
      else if (depth === 0 && (t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'EOF' || (!lineMode && t === 'COMMA'))) return false;
    }
    return false;
  }
  const LITERAL_START = () => ['NUMBER', 'STRING'].includes(peek().type) || (peek().type === 'MINUS' && tokens[pos + 1]?.type === 'NUMBER')
    || (peek().type === 'KEYWORD' && ['true', 'false', 'null'].includes(peek().value));
  // `head[, head…] -> value` or `-> { block }`; `else -> value` or `else { block }`. A clause
  // keeps its params as a function's: a literal head is a param the clause matches
  // (notes/values-in-params-2026-12-04.md), a name a param, typed or not.
  function parseClause(lineMode) {
    if (atKw('else')) {
      take(); // else
      if (peek().type === '->') take();
      return { isElse: true, params: [], condition: null, body: parseClauseBody() };
    }
    const params = [];
    let condition = null;
    for (;;) {
      if (LITERAL_START()) {
        params.push(parseOneParam());
      } else if (peek().type === 'IDENT' && ['COMMA', '->'].includes(tokens[pos + 1]?.type)) {
        params.push({ name: take().value, type: null, positional: true });
      } else if (peek().type === 'LPAREN') {
        // `(n Integer)`, `(0, y)`: params, a value among them a literal head; any other
        // `( … )`, a condition.
        const save = pos;
        let ps = null;
        try { ps = parseFunctionParamsParen(); } catch { /* not params: a condition */ }
        if (ps && (ps.length || peek().type === '->') && (peek().type === '->' || peek().type === 'COMMA')) {
          params.push(...ps);
        } else {
          pos = save;
          if (condition) throw new Error('A clause has one condition: join them with `and`');
          take(); // (
          condition = parseExpr();
          expect('RPAREN');
        }
      } else {
        throw new Error(`Unexpected token in a clause's head: ${shownToken(peek())}`);
      }
      if (peek().type === 'COMMA' && lineMode) { take(); continue; }
      break;
    }
    expect('->');
    return { params, condition, isElse: false, body: parseClauseBody() };
  }
  function parseClauseBody() {
    if (peek().type !== 'LBRACE') return { expr: parseExpr() };
    take(); // {
    skipNewlines();
    const stmts = parseFunctionBody();
    expect('RBRACE');
    return { stmts };
  }
  // A clause that opens with a pattern: a literal, a condition, or `else`. A lambda's
  // params (`(n Integer) -> …`) and bare names are a clause with no pattern.
  function patternClauseAhead() {
    if (atKw('else') || LITERAL_START()) return true;
    if (peek().type !== 'LPAREN') return false;
    // Params (a lambda's, or one typed head of several on a line): a pattern when a value
    // is among them, `(0, y)`.
    const save = pos;
    try {
      const params = parseFunctionParamsParen();
      if (['->', '-->', 'COMMA', 'COLON', 'LBRACE'].includes(peek().type)) return params.some(p => p.matchValues);
    } catch { /* not params */ } finally { pos = save; }
    return true; // a condition
  }
  // The entries of the paren group whose `(` was just taken: how many, a line break or a
  // comma apart at its depth.
  function groupEntriesAhead() {
    let entries = 0, inEntry = false;
    for (let j = pos, depth = 0; j < tokens.length; j++) {
      const t = tokens[j].type;
      if (t === 'EOF') break;
      if (depth === 0 && t === 'RPAREN') break;
      if (t === 'LPAREN' || t === 'LBRACKET' || t === 'LBRACE') depth++;
      else if (t === 'RPAREN' || t === 'RBRACKET' || t === 'RBRACE') depth--;
      if (depth === 0 && (t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'COMMA')) { inEntry = false; continue; }
      if (!inEntry) { entries++; inEntry = true; }
    }
    return entries;
  }
  // The entries of the paren group whose `(` was just taken, read for clauses: whether every
  // entry is one, and whether one has a pattern (which no value has). An entry ends at a line
  // break, or a comma after its `->` (before it, on a line of its own, commas part its heads).
  function groupClausesAhead() {
    const save = pos;
    let all = true, pattern = false;
    try {
      while (pos < tokens.length && peek().type !== 'RPAREN' && peek().type !== 'EOF') {
        if (['NEWLINE', 'BLOCK_SEP', 'COMMA'].includes(peek().type)) { pos++; continue; }
        const atLineStart = ['NEWLINE', 'BLOCK_SEP'].includes(tokens[pos - 1]?.type);
        const clause = clauseAhead(atLineStart);
        if (!clause) all = false;
        else if (patternClauseAhead()) pattern = true;
        let arrow = !clause;
        for (let depth = 0; pos < tokens.length; pos++) {
          const t = tokens[pos].type;
          if (t === 'EOF' || (depth === 0 && t === 'RPAREN')) break;
          if (t === 'LPAREN' || t === 'LBRACKET' || t === 'LBRACE') depth++;
          else if (t === 'RPAREN' || t === 'RBRACKET' || t === 'RBRACE') depth--;
          else if (depth === 0 && t === '->') arrow = true;
          else if (depth === 0 && (t === 'NEWLINE' || t === 'BLOCK_SEP' || (t === 'COMMA' && (arrow || !atLineStart)))) break;
        }
      }
    } finally { pos = save; }
    return { all, pattern };
  }
  // A paren group is an overload when every entry is a clause (notes/overloads-are-tuples-2026-12-15.md),
  // and there are several or one has a pattern; an entry that's a value makes it a tuple,
  // `(() -> 1, 2)`. A pattern is never a value, so a group with one is an overload, and an
  // entry that isn't a clause is an error there. 'lone': one function alone in the group, on a
  // line of its own, which is that function.
  function clauseGroupAhead() {
    const save = pos;
    try {
      const broken = skipListBreaks();
      if (!clauseAhead(broken)) return false;
      pos = save;
      const { all, pattern } = groupClausesAhead();
      if (pattern) return true;
      if (!all) return false;
      const n = groupEntriesAhead();
      return n > 1 ? true : broken ? 'lone' : false;
    } finally { pos = save; }
  }
  // Where an empty reply `()` ends: a `()` followed by more is a value, `() |> f`.
  const STATEMENT_ENDS = new Set([undefined, 'NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE', 'RPAREN', 'RBRACKET', 'COMMA', 'SEMICOLON']);
  // `()` or `Function()` at `pos`, the whole of a bind's value: the empty overload. `() -> …`
  // is a function, and `() |> f` a pipe.
  const emptyOverloadAhead = () => (peek().type === 'LPAREN' && tokens[pos + 1]?.type === 'RPAREN' && ['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE', undefined].includes(tokens[pos + 2]?.type))
    || (peek().type === 'IDENT' && peek().value === 'Function' && tokens[pos + 1]?.type === 'LPAREN' && tokens[pos + 2]?.type === 'RPAREN');
  const takeEmptyOverload = () => { if (take().type === 'IDENT') take(); take(); };
  // A bind's value that is one function in parens, `f = ((x Integer) -> x * 2)`, or alone on
  // its line in a group, is that function: the parens (and the breaks inside them) go, and
  // the bind reads the function as written bare.
  function unwrapLoneFunction() {
    if (peek().type !== 'LPAREN') return;
    const close = closeOf(pos);
    if (close < 0 || !['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE', undefined].includes(tokens[close + 1]?.type)) return;
    pos++;
    let group;
    try { group = clauseGroupAhead(); } finally { pos--; }
    let first = pos + 1;
    while (['NEWLINE', 'BLOCK_SEP'].includes(tokens[first]?.type)) first++;
    const fnStart = isParenFunctionStart(first) || tokens[first]?.type === 'LBRACE' || bareParamsAhead(first);
    if (group === true || !fnStart) return;
    pos++;
    let entries;
    try { entries = groupEntriesAhead(); } finally { pos--; }
    if (entries !== 1) return;
    let last = close - 1;
    while (['NEWLINE', 'BLOCK_SEP'].includes(tokens[last]?.type)) last--;
    tokens.splice(last + 1, close - last);
    tokens.splice(pos, first - pos);
  }
  // A function value as a named function's clause: its body a named one's, a lambda of one
  // value replying it.
  const namedClause = (name, fn, overloadMode) => Object.assign(
    AST.functionDecl(name, fn.params, fn.body ? asNamedBody(fn.body) : [AST.reply([{ expr: fn.expr, type: null, positional: true }])], { overloadMode }),
    fn.returnType ? { returnType: fn.returnType } : {}, fn.matchesInput ? { matchesInput: true } : {},
    // Its declared reply, which types its value (an empty \`{}\` or \`[]\` among them).
    fn.declaredReturnEnc !== undefined ? { declaredReturnEnc: fn.declaredReturnEnc } : {}, fn.declaredReturn !== undefined ? { declaredReturn: fn.declaredReturn } : {},
    fn.returnsSelf ? { returnsSelf: true } : {});
  // An overload in parens bound to a name: that name's clauses, the first creating it unless
  // it's added to (`f << ( … )`).
  const clauseDecls = (name, group, mode) => group.clauses.map((fn, i) => namedClause(name, fn, i === 0 ? mode : 'append'));
  // The clauses of a paren group, up to its `)`.
  function parseClauseGroup() {
    const open = pos;
    const items = listItems(open, 'clauses');
    const clauses = [];
    while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
      if (items.take()) continue;
      expectListSeparator(open, "an overload's clauses");
      // A line of its own may be a clause of several bare heads: `0, y -> y`.
      const atLineStart = ['NEWLINE', 'BLOCK_SEP'].includes(tokens[pos - 1]?.type);
      // An overload holds only functions: a value among them makes the group a tuple, and a
      // pattern makes it an overload (notes/overloads-are-tuples-2026-12-15.md, "Entries").
      if (!clauseAhead(atLineStart)) throw new Error("Every entry of an overload is a clause: 'head -> value'");
      clauses.push(parseClause(atLineStart));
    }
    return lowerClauseList(clauses);
  }

  function parseFunction() {
    const outerDecl = declCtx;
    declCtx = null;
    try { return parseFunctionLiteral(); } finally { declCtx = outerDecl; }
  }

  // A lambda's header return type (\`(x Integer) : Text -> …\`), read after its params and put
  // on the function it parses into.
  const lambdaHeaders = [];
  function parseFunctionLiteral() {
    const depth = lambdaHeaders.length;
    try {
      const node = parseFunctionLiteralNode();
      return lambdaHeaders.length > depth ? withHeaderReturn(node, lambdaHeaders[depth]) : node;
    } finally { lambdaHeaders.length = depth; }
  }
  function parseFunctionLiteralNode() {
    const bound = boundHere();
    localScopes.push(new Set());
    refVarScopes.push(new Map());
    readonlyParamScopes.push(new Set());
    let params;
    const parenParams = peek().type === 'LPAREN';
    if (parenParams) {
      params = parseFunctionParamsParen();
      lambdaHeaders.push(parseHeaderReturn());
    } else if (bareParamsAhead()) {
      // Bare params: `x -> expr`, `a, b -> expr` (no types)
      params = takeBareParams();
    } else {
      params = []; // no-arg: { body }
    }
    for (const p of params) {
      declareLocal(p.name);
      if (p.ref) addRef(p.name); else addLocalName(p.name);
      if (p.readonly) addReadonlyParam(p.name);
    }
    let returnType = null;
    function checkStateWrites(body, rt) {
      if (rt !== '.') {
        const stateWrite = body.find(s => s.type === 'StateAssign');
        if (stateWrite) {
          throw new Error(`Cannot write to state variable '$${stateWrite.name}' from inside a function — state vars are read-only in functions`);
        }
      }
    }
    // A body: braced, \`(params) -> { ... }\` / \`e -> { ... }\` / a no-param \`{ ... }\`, the current
    // token its \`{\`; or lineal, its \`-->\`. Owns its own returnType and pops the three parse
    // scopes this function pushed.
    // A lineal body (\`-->\`, to its closer) reads as a braced one.
    const finishBracedBody = (lineal = false) => {
      if (lineal) openLineal(bound); else consume(); // --> or {
      // Empty braces standing as the body (mapLiteralAhead) are \`-> ()\`, an empty reply.
      let returnType = !lineal && tokens[pos - 1]?.emptyBody ? '()' : null;
      const body = parseFunctionBody('RBRACE', { implicitReplyFields: true, lineal });
      const isSilent = body.length > 0 && body[body.length - 1].type === 'SilentTerminator';
      if (isSilent) {
        body.pop();
        returnType = '.';
      }
      if (lineal) closeLineal(bound);
      else { skipNewlines(); expect('RBRACE'); }
      // Convert Reply nodes in braced body — same as lineal lambda conversion
      for (let i = 0; i < body.length; i++) {
        if (body[i].type === 'Reply') {
          const fields = body[i].fields;
          if (fields.length === 1 && fields[0].positional) {
            const f = fields[0];
            if (!returnType) returnType = f.type || null;
            body[i] = AST.implicitReturn(f.expr || AST.identifier(f.name ), f.type || null );
          } else {
            // Several values: each field keeps its own type, none is the reply's.
            body[i] = AST.returnNode(fields);
          }
        }
      }
      // Assignment as last statement → implicit return of assigned value
      if (!isSilent && body.length > 0) {
        const last = body[body.length - 1];
        if (last.type === 'Assign') {
          const typeName = last.typeName || null;
          body.push(AST.implicitReturn(AST.identifier(last.name), typeName));
        }
      }
      // Void return marker: trailing `Return([])` (from `-> ()` or `()` tail) →
      // collapse to returnType = '()'. Empty body (no statements) is also Void.
      // A trailing `repeat while/until …` similarly makes the function Void.
      if (!isSilent && returnType === null) {
        if (body.length === 0) {
          returnType = '()';
        } else {
          const last = body[body.length - 1];
          if (last.type === 'Return' && (!last.fields || last.fields.length === 0)) {
            body.pop();
            returnType = '()';
          } else if (last.type === 'WhileStatement') {
            returnType = '()';
          }
        }
      }
      checkStateWrites(body, returnType);
      readonlyParamScopes.pop();
      refVarScopes.pop();
      localScopes.pop();
      return AST.functionNode(params, body, { returnType });
    };
    // Explicit `->` body marker (everything except no-arg `{ ... }` lambdas).
    if (peek().type === '->') {
      take(); // ->
      // Silent body: `-> .`
      if (peek().type === 'DOT') {
        take();
        returnType = '.';
        readonlyParamScopes.pop();
        refVarScopes.pop();
        localScopes.pop();
        return AST.functionNode(params, [], { returnType });
      }
      // An empty silent body: `-> ...`.
      if (peek().type === 'ELLIPSIS' && STATEMENT_ENDS.has(tokens[pos + 1]?.type)) {
        take();
        returnType = '.';
        readonlyParamScopes.pop();
        refVarScopes.pop();
        localScopes.pop();
        return AST.functionNode(params, [], { returnType });
      }
      // Void body: `-> ()` (empty reply, distinct from silent)
      if (peek().type === 'LPAREN' && tokens[pos + 1]?.type === 'RPAREN' && STATEMENT_ENDS.has(tokens[pos + 2]?.type)) {
        take(); take();
        returnType = '()';
        readonlyParamScopes.pop();
        refVarScopes.pop();
        localScopes.pop();
        return AST.functionNode(params, [], { returnType });
      }
      // Arrow + block body: \`(params) -> { ... }\` / \`e -> { ... }\`; a Map literal is a value.
      // A reply declared in the header (\`() : Map[Text, Integer] -> {}\`) types empty braces as its Map.
      if (peek().type === 'LBRACE' && !mapLiteralAhead(pos, !(parenParams && lambdaHeaders.at(-1)?.type))) {
        return finishBracedBody();
      }
      // \`-> once { ... }\`: the body's reads go out as plain reads, whoever asked, and a \`$sub\`
      // or \`$sub.\` to it is unhandled (notes/reactive-reads-2026-12-04.md).
      if (peek().type === 'KEYWORD' && peek().value === 'once' && tokens[pos + 1]?.type === 'LBRACE') {
        take(); // once
        const fn = finishBracedBody();
        fn.once = true;
        return fn;
      }
      // Set/Update statement body: `(x) -> name <- expr .` (silent set).
      // Mirrors Path 2b of the PIPE-form below.
      if (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE') && isRef(tokens[pos].value)) {
        const isUpdate = tokens[pos + 1]?.type === 'UPDATE', waits = !!tokens[pos + 1]?.waits;
        const name = take().value;
        take(); // SET or UPDATE
        const firstExpr = parseExpr();
        if (peek().type === 'COMMA') {
          const setArgs = [{ expr: firstExpr, positional: true }];
          while (peek().type === 'COMMA') {
            take();
            if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
              const key = take().value; take();
              setArgs.push({ name: key, expr: parseExpr(), positional: false });
            } else {
              setArgs.push({ expr: parseExpr(), positional: true });
            }
          }
          const body = [AST.actorSetStatement(name, setArgs, { updateOp: isUpdate ? '<|' : undefined, waits })];
          skipNewlines();
          if (peek().type === 'DOT') { take(); returnType = '.'; }
          readonlyParamScopes.pop();
          refVarScopes.pop();
          localScopes.pop();
          return AST.functionNode(params, body, { returnType });
        }
        const body = [AST.setStatement(name, firstExpr, { updateOp: isUpdate ? '<|' : undefined, waits })];
        skipNewlines();
        if (peek().type === 'DOT') { take(); returnType = '.'; }
        readonlyParamScopes.pop();
        refVarScopes.pop();
        localScopes.pop();
        return AST.functionNode(params, body, { returnType });
      }
      if (bindAhead()) {
        const body = [parseBindStatement()];
        skipNewlines();
        if (peek().type === 'DOT') { take(); returnType = '.'; }
        readonlyParamScopes.pop();
        refVarScopes.pop();
        localScopes.pop();
        return AST.functionNode(params, body, { returnType });
      }
      const expr = parseExpr();
      skipNewlines();
      if (peek().type === 'DOT') { take(); returnType = '.'; }
      else if (isTypeAttestation() && !asClauseAhead()) { returnType = consumeTypeAttestation(); }
      else if (peek().type === 'COLON') { take(); returnType = parseType(); }
      readonlyParamScopes.pop();
      refVarScopes.pop();
      localScopes.pop();
      return AST.functionNode(params, null, { returnType, expr });
    }
    if (peek().type === '-->') return finishBracedBody(true);
    // A no-param body opens at its \`{\`; after params, a body follows \`->\`.
    if (peek().type === 'LBRACE' && !parenParams) {
      return finishBracedBody();
    }
    throw new Error(`Expected '->' or '-->' after the params, got ${shownBody(peek())}`);
  }

  // Empty braces opening here, taken whole as an empty block: where they open (a \`loc\`, as every
  // line is held, so it's no part of the program's shape), or undefined.
  function takeEmptyBlock() {
    if (!peek().emptyBraces) return undefined;
    const open = take();
    open.emptyBlock = true;
    while (BLANK_TOKENS.has(peek().type)) take();
    expect('RBRACE');
    return { loc: { line: open.line } };
  }

  function parseIfBranch() {
    const empty = takeEmptyBlock();
    if (empty !== undefined) return { ...AST.ifBranch({ body: [] }), emptyBlock: empty };
    if (peek().type === 'LBRACE' && !mapLiteralAhead()) {
      consume(); // {
      skipNewlines();
      const body = parseFunctionBody();
      expect('RBRACE');
      return AST.ifBranch({ body });
    }
    if (isReturnKw()) {
      take(); // return
      return AST.ifBranch({ body: [AST.returnNode(parseReplyFields(true))] });
    }
    // A conditional's value is spread where it's placed, outside it
    // (notes/several-values-take-the-spread-2026-12-28.md).
    if (peek().type === 'ELLIPSIS') throw new Error(`An 'if' branch's value takes no '...': the spread goes outside the conditional, '...if (c) a() else b()' (line ${peek().line})`);
    const expr = parseExpr();
    // Label invocation is non-returning control flow, not a value-bearing expr.
    // Wrap as body-form so block codegen emits a real `break <label>;` rather
    // than threading it through the tmpVar path used for IfExpr branches.
    if (expr.type === 'LabelInvoke') {
      return AST.ifBranch({ body: [AST.exprStatement(expr)] });
    }
    let typeName = null;
    if (isTypeAttestation()) {
      typeName = consumeTypeAttestation();
    }
    // The branch `if c { v }` makes: `if (c) v` is the same branch, spelled without braces.
    return AST.ifBranch({ body: [AST.implicitReturn(expr, typeName)] });
  }

  // An `if`'s condition ends at a `)` closing a group that opens it, at a `{`, or at
  // the end of the line: `if (c) v`, `if c { v }`. Nothing else ends it, and the
  // group ends it there: `if (a + b) * 2 > c x` fails at `*`.
  function parseIfCond({ skipLines = false } = {}) {
    const start = pos;
    const _prevBare = bareFuncAllowed;
    bareFuncAllowed = false;
    try {
      const cond = parseExpr();
      const lineEnds = skipLines && peek().type === 'NEWLINE';
      if (skipLines) skipNewlines();
      if (peek().type === 'LBRACE' || lineEnds) return cond;
      if (tokens[start]?.type !== 'LPAREN') throw new Error("An 'if' condition ends at a ')' closing a group that opens it, at a '{', or at the end of the line: 'if (cond) value'");
      pos = start;
      take(); // (
      skipNewlines();
      const group = parseExpr();
      skipNewlines();
      expect('RPAREN');
      if (skipLines) skipNewlines();
      return group;
    } finally {
      bareFuncAllowed = _prevBare;
    }
  }

  // After an `if` statement's condition: a value on its line, `if (c) a else b`, not a write
  // (`if (c) n <- v`, a statement of its own) nor the next line's statement.
  function atIfValue() {
    if (tokens[pos - 1]?.type === 'NEWLINE' || ['NEWLINE', 'BLOCK_SEP', 'EOF'].includes(peek().type)) return false;
    return !(peek().type === 'IDENT' && ['SET', 'UPDATE'].includes(tokens[pos + 1]?.type));
  }

  function parseIfExpr() {
    const cond = parseIfCond();
    const thenBranch = parseIfBranch();
    skipNewlines();
    let elseBranch = null;
    if (peek().type === 'KEYWORD' && peek().value === 'else') {
      take(); // else
      if (peek().type === 'KEYWORD' && peek().value === 'if') {
        take(); // if — else-if chain
        elseBranch = parseIfExpr();
      } else {
        elseBranch = parseIfBranch();
      }
    }

    // Compile error: branch type mismatch (only when both have explicit annotations)
    const attested = (b) => (b?.type === 'IfBranch' && b.body?.length === 1 ? b.body[0].typeName ?? null : null);
    const thenType = attested(thenBranch);
    const elseType = attested(elseBranch);
    if (thenType && elseType && thenType !== elseType) {
      throw new Error(`Branch type mismatch: '${thenType}' vs '${elseType}'`);
    }

    return AST.ifExpr(cond, thenBranch, elseBranch);
  }

  function requireFunctionRef(fn, opName = 'over') {
    if (fn?.type === 'Identifier') {
      throw new Error(`'${opName}' requires a function reference — use &${fn.name}`);
    }
  }

  function parseReduceExpr() {
    if (peek().type === 'LPAREN') {
      // Delimited form: reduce(args...) [trailing-block]
      const args = parseCallArgs();
      appendTrailingBlocks(args, true);
      // Disambiguate by arg count:
      //   3 args          → initial, collection, fn
      //   2 args+trailing → initial, collection, fn=trailing (already in args)
      //   2 args          → collection, fn (no initial)
      //   1 arg+trailing  → collection, fn=trailing (already in args)
      if (args.length === 3) {
        requireFunctionRef(args[2], 'reduce');
        return AST.reduceExpr(args[0], args[1], args[2]);
      } else if (args.length === 2) {
        requireFunctionRef(args[1], 'reduce');
        return AST.reduceExpr(null, args[0], args[1]);
      } else {
        throw new Error("'reduce' requires at least a collection and a function");
      }
    } else {
      // Lineal form: reduce [initial,] collection[,] fn
      // Parse first expression with IDENT+fn-start disambiguation
      let expr1;
      if (peek().type === 'IDENT' && tokens[pos+1]?.type === 'LPAREN' && isParenFunctionStart(pos+1)) {
        expr1 = AST.identifier(take().value );
      } else {
        expr1 = parseExpr();
      }
      if (peek().type !== 'COMMA') {
        // reduce collection (fn) — trailing block only
        const trailingArgs = [];
        appendTrailingBlocks(trailingArgs, true);
        if (trailingArgs.length === 0) throw new Error("'reduce' requires a function argument");
        requireFunctionRef(trailingArgs[0], 'reduce');
        return AST.reduceExpr(null, expr1, trailingArgs[0]);
      }
      expect('COMMA');
      // Have a comma — check if there's a second comma (3-arg form with explicit fn ref)
      let expr2;
      if (peek().type === 'IDENT' && tokens[pos+1]?.type === 'LPAREN' && isParenFunctionStart(pos+1)) {
        expr2 = AST.identifier(take().value );
      } else {
        expr2 = parseExpr();
      }
      if (peek().type === 'COMMA') {
        // reduce initial, collection, &fn
        expect('COMMA');
        const fn = parsePrimary();
        requireFunctionRef(fn, 'reduce');
        return AST.reduceExpr(expr1, expr2, fn);
      }
      // reduce initial, collection (fn) OR reduce collection, &fn
      const trailingArgs = [];
      appendTrailingBlocks(trailingArgs, true);
      if (trailingArgs.length > 0) {
        // reduce initial, collection (fn)
        requireFunctionRef(trailingArgs[0], 'reduce');
        return AST.reduceExpr(expr1, expr2, trailingArgs[0]);
      }
      // No trailing block after second expr — must be: reduce collection, &fn
      // expr1 = collection, expr2 = fn (already consumed)
      requireFunctionRef(expr2, 'reduce');
      return AST.reduceExpr(null, expr1, expr2);
    }
  }

  function parseOverExpr() {
    if (peek().type === 'LPAREN') {
      // Delimited form: over(collection, fn) or over(collection) trailing-block
      const args = parseCallArgs();
      appendTrailingBlocks(args, true);
      requireFunctionRef(args[1]);
      return AST.overExpr(args[0], args[1] );
    } else {
      // No-paren form: over collection, fn  OR  over collection [trailing-block]
      const collection = parseExpr();
      if (peek().type === 'COMMA') {
        take();
        const fn = parsePrimary();
        requireFunctionRef(fn);
        return AST.overExpr(collection, fn);
      }
      // Trailing block (delimited or lineal)
      const trailingArgs = [];
      appendTrailingBlocks(trailingArgs, true);
      if (trailingArgs.length === 0) throw new Error("'over' requires a function argument");
      requireFunctionRef(trailingArgs[0]);
      return AST.overExpr(collection, trailingArgs[0]);
    }
  }

  // `sub subject, handler` in the forms `over` takes: `sub(subject, fn)`,
  // `sub(subject) block`, `sub subject, fn`, `sub subject block`. The subject is
  // what is subscribed to, written as it's read or called: a name, `c.x`, `@pub`,
  // `#priv`, or a call with the subscription's args, `c.pub(p: 1)`. The handler is
  // a function (its params bind each delivery, any subset of it, none included)
  // or a reference to one, `&f`. Quiet, it sends `$sub.`: nothing comes back now, and
  // the first delivery is the first change. Unparenthesised, `sub... subject, fn`, a
  // space after the ellipsis; in parens, the ellipsis follows them, as a call's
  // silent form: `sub(subject, fn)...`.
  function parseSubExpr() {
    let subject, handler;
    const quiet = peek().type === 'ELLIPSIS' && !!take();
    if (quiet && peek().type === 'LPAREN' && !peek().spaced) throw new Error("'sub...' is followed by a space: 'sub... subject, fn', or in parens 'sub(subject, fn)...'");
    if (!quiet && peek().type === 'LPAREN') {
      const args = parseCallArgs();
      appendTrailingBlocks(args, true);
      if (args.length !== 2 || args.some(a => a?.type === 'NamedArgsBag')) throw new Error("'sub' takes what it subscribes to and a function");
      [subject, handler] = args;
      if (peek().type === 'ELLIPSIS') {
        take();
        return subscribeOf(subject, handler, true);
      }
    } else {
      // `sub *p, …`: the cell `p` itself, where `p` holds an actor (src/validate.js
      // lowerPointerWrites).
      const cell = peek().type === 'STAR' && ['AT', 'IDENT'].includes(tokens[pos + 1]?.type) ? !!take() : false;
      if (quiet && peek().type === 'LPAREN' && groupHoldsComma(pos)) {
        throw new Error("'sub...' takes no parens around what it subscribes to and its function: write 'sub(subject, fn)...'");
      }
      subject = parseExpr();
      if (cell) {
        if (subject?.type !== 'RefRead' && subject?.type !== 'Identifier') throw new Error("'sub *' takes the name of a cell");
        subject = AST.refArg(subject.name);
      }
      if (peek().type === 'COMMA') {
        take();
        handler = parsePrimary();
      } else {
        const trailing = [];
        appendTrailingBlocks(trailing, true);
        if (trailing.length === 0) throw new Error("'sub' requires a function argument");
        handler = trailing[0];
      }
    }
    return subscribeOf(subject, handler, quiet);
  }

  // Whether the parens opening at `at` hold a comma of their own, not one nested deeper.
  function groupHoldsComma(at) {
    let depth = 0;
    for (let k = at; k < tokens.length; k++) {
      const t = tokens[k].type;
      if (t === 'LPAREN' || t === 'LBRACKET' || t === 'LBRACE') depth++;
      else if (t === 'RPAREN' || t === 'RBRACKET' || t === 'RBRACE') { if (--depth === 0) return false; }
      else if (t === 'COMMA' && depth === 1) return true;
    }
    return false;
  }

  function subscribeOf(subject, handler, quiet) {
    requireFunctionRef(handler, 'sub');
    // A call's args are the subscription's, in the shape a send takes.
    let target = subject;
    let subArgs = [];
    if (subject?.type === 'DotCallExpr') {
      target = AST.dotAccessExpr(subject.object, subject.method);
      subArgs = subject.args;
    } else if (subject?.type === 'FunctionCallExpr') {
      target = subject.callee;
      subArgs = subject.args.flatMap(a => (a?.type === 'NamedArgsBag'
        ? Object.entries(a.fields).map(([name, expr]) => ({ name, expr, typeName: null, positional: false }))
        : [{ expr: a, typeName: null, positional: true }]));
    }
    if (handler?.type === 'FnRef') return AST.subscribeCall(target, [], [], subArgs, handler, quiet);
    if (handler?.type !== 'Function') throw new Error("'sub' takes a function or a function reference ('&f')");
    const body = Array.isArray(handler.body) ? handler.body : [AST.exprStatement(handler.expr)];
    return AST.subscribeCall(target, handler.params || [], body, subArgs, null, quiet);
  }

  // `<Name … />` constructs the class `Name`; `<@Name … />` the public class `@Name`, as
  // `@Name(…)` does.
  function parseXmlConstructor() {
    take(); // <
    const name = peek().type === 'AT' ? (take(), `@${take().value}`) : take().value;
    const attrs = {};
    // Parse attributes until /> or >
    while (peek().type !== 'EOF') {
      // Self-closing: />
      if (peek().type === 'SLASH' && tokens[pos + 1]?.type === 'GT') {
        take(); take(); // / >
        break;
      }
      if (peek().type === 'NEWLINE') { consume(); continue; }
      // Attribute: name="value" or name={expr}
      if (atClass() || atBase()) tokens[pos] = { ...tokens[pos], type: 'IDENT' };
      if (peek().type !== 'IDENT') {
        throw new Error(`Expected attribute name or '/>' in XML tag <${name}>, got ${shownToken(peek())}`);
      }
      const attrName = take().value;
      expect('EQUALS');
      let attrValue;
      if (peek().type === 'STRING') {
        attrValue = AST.stringLiteral(take().value);
      } else if (peek().type === 'LBRACE') {
        consume(); // {
        attrValue = parseExpr();
        expect('RBRACE');
      } else {
        throw new Error(`Expected string or {expression} for attribute '${attrName}' in <${name}>, got ${peek().type}`);
      }
      if (Object.hasOwn(attrs, attrName)) throw new Error(`'${attrName}' is named twice in <${name}>`);
      attrs[attrName] = attrValue;
    }
    // Desugar to FunctionCallExpr with NamedArgsBag
    const callee = AST.identifier(name);
    const args = Object.keys(attrs).length > 0
      ? [AST.namedArgsBag(attrs)]
      : [];
    const node = AST.functionCallExpr(callee, args);
    node.xmlConstructor = true; // flag for validation
    return node;
  }

  // Block-label syntax: `#label <construct>` (and optionally `end #label`)
  // desugars to `catch #label { <construct> }`. Section 5 of CATCH.md.
  //
  // Returns an AST node (or array of nodes) wrapped in a CatchExpr if the
  // current position starts with HASH_IDENT followed by a block-bearing
  // construct. Returns null otherwise.
  //
  // The optional `end #label` suffix is consumed and validated against the
  // opening label name. Mismatch is a parse error.
  function tryParseLabeledConstruct() {
    if (peek().type !== 'HASH_IDENT') return null;
    const labelName = '#' + peek().value;
    // An already-active label is either a (possibly value-carrying) invocation
    // or a shadowing attempt — let the surrounding code handle it.
    if (labelStack.includes(labelName)) return null;
    const next = tokens[pos + 1];
    const isBlockKeyword = next?.type === 'KEYWORD' &&
      (next.value === 'over' || next.value === 'repeat' || next.value === 'if');
    const isBlockBrace = next?.type === 'LBRACE';
    if (!isBlockKeyword && !isBlockBrace) return null;
    take(); // HASH_IDENT
    labelStack.push(labelName);
    let body;
    let empty;
    try {
      if (isBlockBrace && (empty = takeEmptyBlock()) !== undefined) {
        body = [];
      } else if (isBlockBrace) {
        // `#label { body }` — body is parsed exactly like a catch body.
        consume(); // LBRACE
        body = parseFunctionBody('RBRACE');
        skipNewlines();
        expect('RBRACE');
      } else {
        // `#label <if|repeat|over ...>` — parse the construct as a single
        // statement and place it inside the catch's body.
        body = [parseLabeledStatement(next.value)];
      }
    } finally {
      labelStack.pop();
    }
    // Optional \`end #label\`, the label as a lineal body's closer names its binding.
    skipNewlines();
    const lc = closerAt();
    if (lc && lc.label.startsWith('#')) {
      if (lc.label !== labelName) throw new Error(`'end ${lc.label}' does not match opening ${labelName}`);
      for (let k = 0; k < lc.length; k++) take();
    }
    // Determine isVoid by inspecting collected invocations (mirrors parseCatchExpr).
    const invokes = collectLabelInvokesForLabel(body, labelName);
    const hasValue = invokes.some(li => li.valueExpr);
    const hasVoid = invokes.some(li => !li.valueExpr);
    if (hasValue && hasVoid) {
      throw new Error(`Inconsistent ${labelName}: cannot mix void and value invocations`);
    }
    return { ...AST.catchExpr(labelName, body, { isVoid: !hasValue }), ...(empty !== undefined && { emptyBlock: empty }) };
  }

  // Parse a single statement for use as the body of a labeled construct.
  // Reuses existing parsers but wraps the result in the form parseFunctionBody
  // would produce (Implicit/ExprStatement) so codegen sees a uniform body.
  function parseLabeledStatement(kw) {
    if (kw === 'repeat') {
      return parseRepeatStatement();
    }
    if (kw === 'if' || kw === 'over') {
      const expr = parseExpr();
      return AST.implicitReturn(expr);
    }
    throw new Error(`Internal: unexpected labeled-construct keyword '${kw}'`);
  }

  function parseCatchExpr() {
    // 'catch' keyword has just been consumed by parsePrimary's tok-consume.
    if (peek().type !== 'HASH_IDENT') {
      throw new Error(`Expected #label after 'catch', got ${shownToken(peek())}`);
    }
    const labelTok = take();
    const labelName = '#' + labelTok.value;
    if (labelStack.includes(labelName)) {
      throw new Error(`${labelName} shadows outer ${labelName}`);
    }
    const empty = takeEmptyBlock();
    labelStack.push(labelName);
    let body = [];
    if (empty === undefined) {
      expect('LBRACE');
      try {
        body = parseFunctionBody('RBRACE');
      } finally {
        labelStack.pop();
      }
      skipNewlines();
      expect('RBRACE');
    } else labelStack.pop();
    // Determine void vs value mode by scanning LabelInvoke nodes that target
    // this catch. Mode consistency (§3.3): if any invocation carries a value,
    // all invocations and the fall-through must.
    const invokes = collectLabelInvokesForLabel(body, labelName);
    const hasValue = invokes.some(li => li.valueExpr);
    const hasVoid = invokes.some(li => !li.valueExpr);
    if (hasValue && hasVoid) {
      throw new Error(`Inconsistent ${labelName}: cannot mix void and value invocations`);
    }
    return { ...AST.catchExpr(labelName, body, { isVoid: !hasValue }), ...(empty !== undefined && { emptyBlock: empty }) };
  }

  // Walk a body subtree and return every LabelInvoke targeting `labelName`,
  // skipping over any nested `catch` block that *shadows* this label (would
  // be a parse-time error today, but the walk is shadow-safe so future
  // relaxations won't silently miss-match).
  function collectLabelInvokesForLabel(body, labelName) {
    const out = [];
    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.type === 'CatchExpr' && node.label === labelName) return; // shadowed
      if (node.type === 'LabelInvoke' && node.label === labelName) { out.push(node); return; }
      for (const k in node) {
        if (k === 'type') continue;
        walk(node[k]);
      }
    }
    walk(body);
    return out;
  }

  // `class`: the class of the running actor, as a receiver (`class.count`,
  // `class::total`), a constructor (`class(args)`) or a value. `self::class` is the
  // same (the token stream folds it, see foldSelfClass). src/singleton_classes.js
  // resolves it. See notes/class-scope-and-inheritance-2026-11-16.md.
  const atClass = (at = pos) => tokens[at]?.type === 'KEYWORD' && tokens[at].value === 'class';
  // A receiver for `.` or `::`: a name, a public class's `@C`, or `class`.
  const receiverEnd = () => atPublicName() ? pos + 2
    : peek().type === 'IDENT' || atClass() ? pos + 1 : -1;
  function consumeReceiver() {
    if (atPublicName()) { take(); return '@' + take().value; }
    if (atClass()) { take(); return CLASS_SELF; }
    return take().value;
  }
  // `class.field <- v`, `C.field <- v`, `C::field <- v`: the receiver's name
  // and the field. After `::` the field is a protected one.
  const atPublicName = () => peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT';
  // `c[k] <- v`, `c[k].a <- v`: a chain through a cell's value with an entry in it,
  // written by its type's `set […]` (src/type_namespaces.js).
  // `self[k] <- v` too: the actor's own entry, written by its `set @[…]`.
  const atSelfKeyword = () => peek().type === 'KEYWORD' && peek().value === 'self';
  const indexSetAhead = () => {
    if ((peek().type !== 'IDENT' && !atSelfKeyword()) || tokens[pos + 1]?.type !== 'LBRACKET' || tokens[pos + 1].spaced) return false;
    let k = pos + 1;
    while (true) {
      if (tokens[k]?.type === 'LBRACKET' && !tokens[k].spaced) {
        let depth = 0;
        for (; k < tokens.length; k++) {
          const t = tokens[k].type;
          if (t === 'LBRACKET') depth++;
          else if (t === 'RBRACKET' && --depth === 0) break;
          else if (t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'EOF') return false;
        }
        k++;
      } else if (tokens[k]?.type === 'DOT' && tokens[k + 1]?.type === 'IDENT') k += 2;
      else return tokens[k]?.type === 'SET';
    }
  };
  const fieldSetAhead = () => {
    if (atBase()) return baseSetAhead();
    if (indexSetAhead()) return true;
    const at = receiverEnd();
    if (!(at >= 0 && (tokens[at]?.type === 'DOT' || tokens[at]?.type === 'DCOLON') && tokens[at + 1]?.type === 'IDENT')) return false;
    // `x.a.b <- v`: a chain of dotted names on a cell.
    let end = at + 2;
    while (tokens[at]?.type === 'DOT' && tokens[end]?.type === 'DOT' && tokens[end + 1]?.type === 'IDENT') end += 2;
    return tokens[end]?.type === 'SET' || tokens[end]?.type === 'UPDATE';
  };
  function parseFieldSet() {
    if (atBase()) return parseBaseSet();
    if (indexSetAhead()) {
      const self = atSelfKeyword();
      const objectName = take().value;
      const path = [];
      while (peek().type !== 'SET') {
        if (peek().type === 'DOT') { take(); path.push(take().value); continue; }
        take(); // [
        path.push({ key: parseExpr() });
        expect('RBRACKET');
      }
      const waits = !!takeOp().waits; // <- or <--
      return { type: 'IndexSet', objectName, path, value: parseExpr(), ...(self && { self: true }), ...(waits && { waits: true }) };
    }
    const objName = consumeReceiver();
    const isProtected = take().type === 'DCOLON';
    const fieldName = take().value;
    const path = [fieldName];
    while (!isProtected && peek().type === 'DOT') { take(); path.push(take().value); }
    const isUpdate = peek().type === 'UPDATE', waits = !!peek().waits;
    takeOp(); // SET (<-) or UPDATE (<|)
    // `x.f <- v`, or args as a call's: `x.f <- v, k: w`, `x.f <- a: 1, b: "s"`.
    const arg = () => {
      if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
        const name = take().value; take(); // COLON
        return { name, expr: parseExpr(), positional: false };
      }
      return { expr: parseExpr(), positional: true };
    };
    const args = [arg()];
    while (peek().type === 'COMMA') { take(); args.push(arg()); }
    const sole = args.length === 1 && args[0].positional;
    const set = AST.actorFieldSet(objName, fieldName, sole ? args[0].expr : null, { updateOp: isUpdate ? '<|' : undefined, waits });
    if (!sole) set.args = args;
    if (path.length > 1) set.path = path;
    if (isProtected) set.protected = true;
    return set;
  }
  // `C::name`, `@C::name`, `class::name` with no call after it: a protected member,
  // which src/singleton_classes.js resolves. (`C::X(…)` may be a type's construction or
  // a protected function's call, so it's settled there too.)
  const qualifiedAhead = () => {
    const at = atPublicName() ? pos + 2 : peek().type === 'IDENT' || atClass() ? pos + 1 : -1;
    return at >= 0 && tokens[at]?.type === 'DCOLON' && tokens[at + 1]?.type === 'IDENT';
  };

  // `base::name`, `base.name`, `base[T]::name`: the parent layer's definition of a
  // name, in the same actor. src/base_layers.js resolves it. `base` and `base[T]`
  // are valid only before `::` or `.`.
  const atBase = (at = pos) => tokens[at]?.type === 'KEYWORD' && tokens[at].value === 'base';
  // Where a `base` / `base[T]` receiver ends, or -1.
  const baseEnd = (at = pos) => {
    if (!atBase(at)) return -1;
    if (tokens[at + 1]?.type !== 'LBRACKET') return at + 1;
    const n = tokens[at + 2]?.type === 'AT' ? at + 3 : at + 2;
    return tokens[n]?.type === 'IDENT' && tokens[n + 1]?.type === 'RBRACKET' ? n + 2 : -1;
  };
  const BASE_NOT_A_VALUE = "'base' names the parent layer, which isn't a value: write 'base::name' (protected) or 'base.name' (public), or 'base[Parent]::name'";
  function parseBaseReceiver() {
    const end = baseEnd();
    if (end < 0) throw new Error(BASE_NOT_A_VALUE);
    take(); // base
    let layer = null;
    if (peek().type === 'LBRACKET') {
      take();
      const sigil = peek().type === 'AT' ? (take(), '@') : '';
      layer = sigil + expect('IDENT').value;
      expect('RBRACKET');
    }
    const sep = peek().type;
    if ((sep !== 'DCOLON' && sep !== 'DOT') || tokens[pos + 1]?.type !== 'IDENT') throw new Error(BASE_NOT_A_VALUE);
    take();
    return { layer, name: take().value, isPublic: sep === 'DOT' };
  }
  function parseBase() {
    const { layer, name, isPublic } = parseBaseReceiver();
    if (peek().type === 'LPAREN') return { type: 'BaseCall', layer, name, isPublic, args: parseCallArgs() };
    return { type: 'BaseMember', layer, name, isPublic };
  }
  // `super`, `super(args)`, `super[A](args)`: the current constructor or function, one
  // layer up (notes/super-2026-11-19.md). Bare `super` passes the args as received
  // (`args: null`). src/super_calls.js lowers it.
  const atSuper = (at = pos) => tokens[at]?.type === 'KEYWORD' && tokens[at].value === 'super';
  function parseSuper() {
    const tok = take(); // super
    let layer = null;
    if (peek().type === 'LBRACKET' && !peek().spaced) {
      take();
      const sigil = peek().type === 'AT' ? (take(), '@') : '';
      layer = sigil + expect('IDENT').value;
      expect('RBRACKET');
    }
    const next = peek();
    if (next.type === 'DOT' || next.type === 'DCOLON' || next.type === 'EQUALS' || next.type === 'SET' || next.type === 'UPDATE') {
      throw new Error(`Unexpected token in expression: ${shownToken(next)}`);
    }
    const args = next.type === 'LPAREN' ? parseCallArgs() : null;
    return { type: 'SuperCall', layer, args, ...(tok.line !== undefined && { loc: { line: tok.line } }) };
  }
  // `base::total <- v`, `base.count <| f`.
  const baseSetAhead = () => {
    const at = baseEnd();
    return at >= 0 && (tokens[at]?.type === 'DOT' || tokens[at]?.type === 'DCOLON') && tokens[at + 1]?.type === 'IDENT'
      && (tokens[at + 2]?.type === 'SET' || tokens[at + 2]?.type === 'UPDATE');
  };
  function parseBaseSet() {
    const { layer, name, isPublic } = parseBaseReceiver();
    const op = take();
    const updateOp = op.type === 'UPDATE' ? '<|' : undefined;
    return { type: 'BaseSet', layer, name, isPublic, value: parseExpr(), ...(updateOp && { updateOp }), ...(op.waits && { waits: true }) };
  }

  // An element's attr block with Brevity in it (`<div class="a" @c *Text = "x" …>`),
  // parsed as an actor body by swapping the token stream. An attribute may be named
  // `class`, which is otherwise reserved.
  function parseAttrBlock(source) {
    const savedTokens = tokens;
    const savedPos = pos;
    tokens = tokenizeApart(source).map((t, i, ts) => t.type === 'KEYWORD' && (t.value === 'class' || t.value === 'base')
      && ts[i + 1]?.type === 'EQUALS' && ts[i - 1]?.type !== 'AT' ? { ...t, type: 'IDENT' } : t);
    pos = 0;
    const savedInAttrBlock = inAttrBlock;
    inAttrBlock = true;
    try {
      return parseActorBody(() => peek().type === 'EOF');
    } finally {
      tokens = savedTokens;
      pos = savedPos;
      inAttrBlock = savedInAttrBlock;
    }
  }

  // A Map literal opens here (notes/map-and-collection-literals-2026-12-26.md, "The literal"):
  // empty braces, or braces whose first expression \`=>\` follows. No body has \`=>\` there.
  const MAP_KEY_ENDS = new Set(['NEWLINE', 'BLOCK_SEP', 'COMMA', 'EQUALS', 'SET', 'UPDATE', 'COLON', '-->', 'EOF']);
  // Where a function's body stands (\`body\`), empty braces are an empty body, replying \`()\` (or
  // nothing, for a silent name): an empty Map there has no type to take. Elsewhere they're the
  // empty Map, typed by its slot.
  // Empty braces an \`as\` follows (\`{} as Map[K, V]\`): the Map it types, wherever they stand.
  function typedAfter(at) {
    let j = at + 1;
    while (BLANK_TOKENS.has(tokens[j]?.type)) j++;
    const after = tokens[j + 1];
    return after?.type === 'KEYWORD' && after.value === 'as';
  }
  function mapLiteralAhead(at = pos, body = false) {
    if (tokens[at]?.type !== 'LBRACE') return false;
    if (tokens[at].emptyBraces && body && !typedAfter(at)) { tokens[at].emptyBody = true; return false; }
    if (tokens[at].emptyBraces) return true;
    let i = at + 1;
    while (BLANK_TOKENS.has(tokens[i]?.type)) i++;
    for (let depth = 0; i < tokens.length; i++) {
      const t = tokens[i].type;
      // A name then a type (\`f! () => (Integer) = …\`, \`n Integer = …\`), its sigil's too
      // (\`g *() => (Integer) = …\`, \`s &Text = …\`): a typed name, no key. A \`*\` set apart from
      // what follows is a product (\`a * b => …\`).
      const prev = tokens[i - 1]?.type === 'BANG' ? tokens[i - 2] : tokens[i - 1];
      const next = tokens[i + 1];
      const sigilType = (t === 'STAR' && ['IDENT', 'LPAREN'].includes(next?.type) && next.start === tokens[i].start + 1)
        || t === 'AMPERSAND_IDENT';
      if (depth === 0 && prev?.type === 'IDENT' && (t === 'IDENT' || sigilType || (t === 'LPAREN' && tokens[i].spaced))) return false;
      if (t === 'LPAREN' || t === 'LBRACKET' || t === 'LBRACE') { depth++; continue; }
      if (t === 'RPAREN' || t === 'RBRACKET' || t === 'RBRACE') { if (--depth < 0) return false; continue; }
      if (depth > 0) continue;
      if (t === '->') return tokens[i].value === '=>';
      if (MAP_KEY_ENDS.has(t)) return false;
    }
    return false;
  }
  // \`{ k => v, … }\`, its entries in order; \`{}\`, the empty Map. A key is any expression, read
  // with no bare-param function (\`k => v\` is an entry).
  function parseMapLiteral() {
    const open = expect('LBRACE');
    const entries = [];
    if (open.emptyBraces) open.emptyMap = true;
    const listOpen = pos;
    while (peek().type !== 'RBRACE' && peek().type !== 'EOF') {
      if (skipListBreaks()) continue;
      expectListSeparator(listOpen, 'Map entries');
      if (peek().type === 'COMMA') { expectItemBeforeComma(listOpen, 'Map entries'); consume(); continue; }
      const prevBare = bareFuncAllowed;
      bareFuncAllowed = false;
      let key;
      try { key = parseExpr(); } finally { bareFuncAllowed = prevBare; }
      const arrow = peek();
      if (arrow.type !== '->' || arrow.value !== '=>') throw new Error(`A Map's entry is 'key => value', got ${shownToken(arrow)} after its key (line ${arrow.line})`);
      inSignature++;
      try { take(); } finally { inSignature--; }
      skipNewlines();
      entries.push({ key, value: parseExpr() });
    }
    expect('RBRACE');
    return { ...AST.mapLiteral(entries), ...(open.line !== undefined && { loc: { line: open.line } }) };
  }

  // A body that is a Map literal, its reply: \`@m = { "a" => 1 }\`, \`as\` typing it.
  function mapLiteralBody() {
    return { ...AST.reply(parseReplyFields(true)), tailValue: true };
  }

  function parsePrimary() {
    // The value a `|>` pipes in, where splicePipedValue put it.
    if (peek().type === 'PIPED_VALUE') return take().value;
    // `once(expr)`: the reads written in it go out as plain reads, whoever asked
    // (notes/reactive-reads-2026-12-04.md). It is the expression, marked `onceRead`, so every
    // pass reads it as it is written. `once { … }` is a function's body (`-> once { … }`).
    if (peek().type === 'KEYWORD' && peek().value === 'once') {
      take(); // once
      if (peek().type !== 'LPAREN') throw new Error(`'once' takes what it reads in parens, 'once(x)', or is a function's body, '-> once { … }'; got ${shownToken(peek())}`);
      take(); // (
      skipNewlines();
      const expr = parseExpr();
      skipNewlines();
      expect('RPAREN');
      return Object.assign(expr, { onceRead: true });
    }
    // `...v`: v's stored fields, read as they are (src/spread_reads.js). A call's args and a
    // reply's fields take their own `...` before an expression is parsed.
    if (peek().type === 'ELLIPSIS') {
      const tok = take();
      return { type: 'SpreadRead', expr: parsePrimary(), ...(tok.line !== undefined && { loc: { line: tok.line } }) };
    }
    // A call of a destructured core function is that type's: `after(…)` is `Text.after(…)`.
    if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'LPAREN' && !isKnownLocal(peek().value)) {
      const alias = coreAlias(peek().value);
      if (alias) {
        tokens[pos] = { ...tokens[pos], value: alias.type };
        spliceTokens(pos + 1, [{ type: 'DOT' }, { type: 'IDENT', value: alias.method }]);
      }
    }
    // `use("source")` is an expression: the dependency the host supplies. Any other
    // `use` reached here is a statement in an inner scope (the file's own are read
    // as declarations, parseActorBodyIn), or a source with no parens.
    if (peek().type === 'KEYWORD' && peek().value === 'use' && (tokens[afterUse(pos)]?.type !== 'LPAREN' || isUseStatementAt(pos))) {
      const prev = tokens[pos - 1];
      const atStatement = !prev || ['NEWLINE', 'BLOCK_SEP', 'LBRACE'].includes(prev.type);
      const src = tokens[pos + 1];
      if (!atStatement && (src?.type === 'STRING' || src?.type === 'IDENT')) {
        throw new Error(`'use' in an expression takes its source in parens: write 'use(${JSON.stringify(src.value)})'`);
      }
      throw new Error(USE_INNER_MSG);
    }
    // `new(args)` in a singleton constructs its class (src/singleton_classes.js).
    if (peek().type === 'KEYWORD' && peek().value === 'new' && tokens[pos + 1]?.type === 'LPAREN') {
      tokens[pos] = { ...tokens[pos], type: 'IDENT' };
    }
    // Block-label expression: `#label <if|repeat|over|{}>` desugars to
    // `catch #label { construct }`. See spec §5/§7. Detected here so the form
    // works in expression contexts (RHS of assign, function arg, etc).
    if (peek().type === 'HASH_IDENT' && !labelStack.includes('#' + peek().value)) {
      const next = tokens[pos + 1];
      const isBlockKeyword = next?.type === 'KEYWORD' &&
        (next.value === 'over' || next.value === 'repeat' || next.value === 'if');
      const isBlockBrace = next?.type === 'LBRACE';
      if (isBlockKeyword || isBlockBrace) {
        return tryParseLabeledConstruct();
      }
    }
    // Label invocation — must be checked before the generic HASH_IDENT path
    // below, because a label invocation is a control-flow leaf, not a value
    // identifier, and never participates in postfix calls/subscripts.
    if (peek().type === 'HASH_IDENT' && labelStack.includes('#' + peek().value)) {
      const tok = take();
      const labelName = '#' + tok.value;
      // Bare `#label`, empty `#label()`, or value-carrying `#label(expr)`.
      if (peek().type === 'LPAREN') {
        consume(); // LPAREN
        if (peek().type === 'RPAREN') {
          take();
          return AST.labelInvoke(labelName);
        }
        const valueExpr = parseExpr();
        expect('RPAREN');
        return AST.labelInvoke(labelName, valueExpr);
      }
      return AST.labelInvoke(labelName);
    }
    // Function literal: (params) -> expr, (params) -> { body } or (params) -->. Gated by
    // bareFuncAllowed so `if (a) -> branch` still parses `(a)` as the cond.
    if (bareFuncAllowed && peek().type === 'LPAREN' && isParenFunctionStart()) {
      return parseFunction();
    }
    // Bare-param: name -> expr (single generic param). Suppressed in
    // contexts where a trailing `->` belongs to an outer construct.
    if (bareFuncAllowed && peek().type === 'IDENT' && (tokens[pos + 1]?.type === '->' || typePatternParamAhead())) {
      return parseFunction();
    }
    // Several bare params right of `=`: `add = a, b -> a + b`.
    if (bareFuncAllowed && tokens[pos - 1]?.type === 'EQUALS' && severalBareParamsAhead()) {
      return parseFunction();
    }
    if (mapLiteralAhead()) return parseMapLiteral();
    // \`Map()\`, the empty Map.
    if (peek().type === 'IDENT' && peek().value === 'Map' && !isKnownLocal('Map') && tokens[pos + 1]?.type === 'LPAREN' && tokens[pos + 2]?.type === 'RPAREN') {
      const tok = take(); take(); take();
      return { ...AST.mapLiteral([]), ...(tok.line !== undefined && { loc: { line: tok.line } }) };
    }
    // \`List()\`, the empty List, as \`[]\` is.
    if (peek().type === 'IDENT' && peek().value === 'List' && !isKnownLocal('List') && tokens[pos + 1]?.type === 'LPAREN' && tokens[pos + 2]?.type === 'RPAREN') {
      const tok = take(); take(); take();
      return { ...AST.listLiteral([]), ...(tok.line !== undefined && { loc: { line: tok.line } }) };
    }
    if (peek().type === 'LBRACE') {
      return parseFunction(); // no-arg function
    }

    // ── HTML literal: <tag>content</tag> ───────────────────────────────
    if (peek().type === 'HTML_LITERAL') {
      return AST.htmlLiteral(take().value);
    }

    // ── HTML constructor: <tag>text{{expr}}more</tag> → DomConstructor ───
    if (peek().type === 'HTML_CONSTRUCTOR') {
      const tok = take();
      if (tok.bvBlock !== undefined) {
        // Element with @decl or other Brevity attrs — parse the attr block as
        // an actor body (token-stream swap) and return AnonymousHtmlActor.
        // liftReactiveElements will merge the inner refs/closures into the
        // parent actor and replace this node with a DomConstructor.
        const { children, textOnly } = domContent(tok);
        const node = AST.anonymousHtmlActor(tok.tag, parseAttrBlock(tok.bvBlock), children);
        if (textOnly) node.textOnly = true;
        return node;
      }
      return domElement(tok);
    }

    // ── XML constructor: <Name attr="val" attr2={expr} />, <@Name … /> ──
    if (peek().type === 'LT' && (tokens[pos + 1]?.type === 'IDENT' || (tokens[pos + 1]?.type === 'AT' && tokens[pos + 2]?.type === 'IDENT'))) {
      return parseXmlConstructor();
    }

    // A type reached through an actor: `A::X(…)`, `A::B::X(…)`. A type is not
    // a value, so the path must be followed by its construction.
    let qualified = null;
    if (qualifiedAhead()) {
      const path = [consumeReceiver()];
      while (peek().type === 'DCOLON' && tokens[pos + 1]?.type === 'IDENT') { take(); path.push(take().value); }
      if (peek().type !== 'LPAREN') {
        // A member reached through classes, \`A::B::k\`, each a member of the one before
        // (src/singleton_classes.js checks who may reach it); then any \`.member\`.
        qualified = path.slice(1).reduce((object, name) => ({ type: 'QualifiedMember', object, name }), AST.identifier(path[0]));
      } else {
        const args = parseCallArgs();
        return { type: 'TypeConstruction', typeName: path[path.length - 1], qualifier: path.slice(0, -1), args };
      }
    }
    let result;
    if (qualified) {
      result = qualified;
    } else if (peek().type === 'KEYWORD' && peek().value === 'use') {
      result = parseUseExpr();
    } else if (atClass()) {
      take();
      result = AST.identifier(CLASS_SELF);
    } else if (atBase()) {
      result = parseBase();
    } else if (atSuper()) {
      result = parseSuper();
    } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'LPAREN' && !functionNames.has(tokens[pos].value) && !isKnownLocal(tokens[pos].value)) {
      const name = take().value;
      result = parseForwardCall(name);
    } else if (peek().type === 'STAR' && tokens[pos + 1]?.type === 'IDENT') {
      // *name — call-site write-capability grant on a ref cell.
      // Mirrors the *Type sigil in param position. Caller must own the cell.
      // Per notes/capability-sigils-2026-05-06.md.
      take(); // *
      const name = take().value;
      // \`*c[k]\`: an actor's entry, granted (src/entry_grants.js).
      if (peek().type === 'LBRACKET' && !peek().spaced) {
        consume(); // [
        const key = parseExpr();
        expect('RBRACKET');
        result = { type: 'EntryGrant', object: name, key, write: true };
      } else if (!isRef(name)) {
        throw new Error(`Cannot grant write capability — '${name}' is not a ref cell`);
      } else {
        result = AST.refArg(name);
      }
    } else {
      const tok = take();
      if (tok.type === 'LPAREN') {
        // Grouped expression. `(expr)?` is the presence-check operator —
        // returns Boolean. The required parens prevent collision with
        // `?`-suffixed predicate field names. Slice 11 of
        // types-implementation-plan-2026-04-27.
        const _prevBare = bareFuncAllowed;
        bareFuncAllowed = true;
        let inner;
        const group = peek().type === 'RPAREN' ? null : clauseGroupAhead();
        if (peek().type === 'RPAREN') {
          // `()`: the empty tuple, which is the empty overload.
          inner = Object.assign(AST.objectConstructor([]), { emptyTuple: true });
        } else if (group === true) {
          inner = parseClauseGroup();
        } else if (group === 'lone') {
          skipListBreaks();
          inner = severalBareParamsAhead() ? parseFunction() : parseExpr();
          skipListBreaks();
        } else {
          const items = listItems(pos, 'items');
          items.take();
          if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
            // A tuple led by a named field: \`(k: 1)\`, \`(k: 1, j: 2)\` (notes/tuple-is-a-form-2026-12-07.md).
            inner = parseInlineObject([], items);
          } else {
            inner = bindAhead() ? { type: 'BindExpr', bind: parseBindStatement() } : parseExpr();
            // \`(x as T)\`: the \`as\` is the grouped value's.
            if (isTypeAttestation()) inner.attestedAs = consumeTypeAttestation();
            // A comma or a line break after it: the parens build a tuple, \`(1, k: 2)\`; \`(x)\`
            // is \`x\`.
            const comma = peek().type === 'COMMA';
            const broke = inner.type === 'BindExpr' ? skipListBreaks() : items.takeAll();
            if (broke && inner.type !== 'BindExpr' && (comma || peek().type !== 'RPAREN')) {
              const type = inner.attestedAs ?? null;
              delete inner.attestedAs;
              inner = parseInlineObject([{ positional: true, expr: inner, type }], items);
            } else if (inner.type === 'SpreadRead') {
              // \`(...a)\`: a tuple of a's fields.
              inner = AST.objectConstructor([spreadEntry({ positional: true, expr: inner, type: null })]);
            }
          }
        }
        bareFuncAllowed = _prevBare;
        expect('RPAREN');
        if (peek().type === 'QUESTION') {
          take();
          result = AST.presenceCheck(inner);
        } else {
          result = inner;
        }
      } else if (tok.type === 'IDENT') {
        result = isRef(tok.value)
          ? AST.refRead(tok.value )
          : AST.identifier(tok.value );
      } else if (tok.type === 'NUMBER') {
        result = makeNumLiteral(tok);
      } else if (tok.type === 'STRING') {
        result = AST.stringLiteral(tok.value );
      } else if (tok.type === 'INTERP_STRING') {
        result = buildInterpolatedString(tok.parts);
      } else if (tok.type === 'LBRACKET') {
        const elements = [];
        const listOpen = pos;
        const items = listItems(listOpen, 'list elements');
        while (peek().type !== 'RBRACKET' && peek().type !== 'EOF') {
          if (items.take()) continue;
          expectListSeparator(listOpen, 'list elements');
          // A line of its own may be a function of several bare params: `a, b -> a + b`.
          const atLineStart = ['NEWLINE', 'BLOCK_SEP'].includes(tokens[pos - 1]?.type);
          elements.push(atLineStart && severalBareParamsAhead() ? parseFunction() : parseExpr());
        }
        expect('RBRACKET');
        result = AST.listLiteral(elements);
      } else if (tok.type === 'REGEX') {
        result = AST.regexLiteral(tok.pattern, tok.flags);
      } else if (tok.type === 'DISCARD') {
        // `_` in an update's args keeps that field (src/type_namespaces.js); nowhere else.
        result = { type: 'KeepArg' };
      } else if (tok.type === 'KEYWORD' && tok.value === 'null') {
        result = AST.nullLiteral();
      } else if (tok.type === 'KEYWORD' && (tok.value === 'true' || tok.value === 'false')) {
        result = AST.boolLiteral(tok.value === 'true' );
      } else if (tok.type === 'KEYWORD' && tok.value === 'if') {
        result = parseIfExpr();
      } else if (tok.type === 'KEYWORD' && tok.value === 'over') {
        result = parseOverExpr();
      } else if (tok.type === 'KEYWORD' && tok.value === 'sub') {
        result = parseSubExpr();
      } else if (tok.type === 'KEYWORD' && tok.value === 'reduce') {
        result = parseReduceExpr();
      } else if (tok.type === 'KEYWORD' && tok.value === 'catch') {
        result = parseCatchExpr();
      } else if (tok.type === 'AMPERSAND_IDENT') {
        // \`&c[k]\`: an actor's entry, granted for reads (src/entry_grants.js).
        if (peek().type === 'LBRACKET' && !peek().spaced) {
          consume(); // [
          const key = parseExpr();
          expect('RBRACKET');
          result = { type: 'EntryGrant', object: tok.value, key, write: false };
        } else if (peek().type === 'DOT' && !peek().spaced && tokens[pos + 1]?.type === 'IDENT') {
          // \`&svc.foo\`: a member's function, the prefix taking the whole path
          // (notes/zero-arity-calls-2026-11-06.md; lowered by lowerBareMemberCalls).
          take(); // .
          result = { type: 'MemberFnRef', object: tok.value, member: take().value };
        } else if (isRef(tok.value)) {
          throw new Error(`Cannot pass ref cell '${tok.value}' with '&${tok.value}' — use '*${tok.value}' to grant write capability`);
        } else {
          result = AST.fnRef(tok.value );
        }
      } else if (tok.type === 'DOLLAR_IDENT') {
        result = AST.stateVar(tok.value );
      } else if (tok.type === 'HASH_IDENT') {
        // A private cell (\`#t *Integer = 3\`, in a body) is read as its value, as \`@name\` is.
        const name = '#' + tok.value;
        result = isRef(name) ? AST.refRead(name) : AST.identifier(name);
      } else if (tok.type === 'AT' && peek().type === 'IDENT') {
        // @pub as a primary expression. If @name matches a public ref cell
        // (addRef('@name') was called), produce RefRead('@name') so template
        // interpolations and expressions react to the underlying cell.
        // Otherwise it's a reference to a public handler (Identifier).
        const name = '@' + take().value;
        result = isRef(name) ? AST.refRead(name) : AST.identifier(name);
      } else if (tok.type === 'KEYWORD' && tok.value === 'self') {
        // `self` as a value: the actor's own address, `#<:>`.
        result = AST.selfValue();
      } else {
        throw new Error(`Unexpected token in expression: ${shownToken(tok)}`);
      }
    }
    // `File[Lines]("./columns")`: a construction given the type of what it holds
    // (notes/file-views-and-codecs-2026-11-27.md): a type in the brackets, then the args. Anything
    // else in them is a key, so `x[0]` and `xs[List.size(ks) - 1]` stay subscripts.
    let contentType = null;
    if (result.type === 'Identifier' && peek().type === 'LBRACKET' && !peek().spaced
      && tokens[pos + 1]?.type === 'IDENT' && /^[A-Z]/.test(tokens[pos + 1].value)) {
      const at = pos;
      consume(); // [
      let type = null;
      try { type = parseType(); } catch { type = null; }
      if (type !== null && peek().type === 'RBRACKET' && tokens[pos + 1]?.type === 'LPAREN' && !tokens[pos + 1].spaced) {
        consume(); // ]
        contentType = type;
      } else if (type !== null && peek().type === 'RBRACKET' && /^[A-Z]/.test(result.name)) {
        throw new Error(`'${result.name}[${type}]' is a construction: its args follow, '${result.name}[${type}](…)'`);
      } else {
        pos = at;
      }
    }
    while (peek().type === 'LPAREN') {
      const args = parseCallArgs();
      appendTrailingBlocks(args, false);
      if (result.type === 'Identifier') {
        checkFunctionArgs(args, result.name);
        checkRefArgs(args, result.name);
      }
      result = AST.functionCallExpr(result, args);
      if (contentType !== null) { result.contentType = contentType; contentType = null; }
    }
    // Subscript: `expr[k]`, the `[` glued to expr. A literal number or text reads an
    // Tuple's part; any other key is an expression, read by the receiver's `[]`
    // (src/type_namespaces.js; notes/bracket-access-2026-11-30.md). It follows a name, a
    // call, a member or another subscript: `board[i].label`, `d.c["k"]`.
    const subscripts = () => {
      while (peek().type === 'LBRACKET' && !peek().spaced) {
        consume(); // [
        const literal = (peek().type === 'NUMBER' || peek().type === 'STRING') && tokens[pos + 1]?.type === 'RBRACKET';
        if (literal) {
          const keyTok = take();
          expect('RBRACKET');
          result = keyTok.type === 'NUMBER' ? AST.indexExpr(result, { index: keyTok.value }) : AST.indexExpr(result, { key: keyTok.value });
        } else {
          if (peek().type === 'RBRACKET') throw new Error(`Expected a key in '[…]'`);
          const key = parseArgValue();
          expect('RBRACKET');
          result = { ...AST.indexExpr(result), expr: key };
        }
      }
    };
    subscripts();
    // Dot-call: expr.method(args), expr.method!(args), or dot-access: expr.property
    // A member may be named by a keyword (\`t.update!(…)\`, \`xs.reduce(…)\`): the lexer makes it a name.
    // `x.#name` / `x.@name` after a call (the lexer catches them after a name).
    while (peek().type === 'DOT' && tokens[pos + 1]?.type === 'IDENT') {
      take(); // DOT
      let method = expect('IDENT').value;
      if (peek().type === 'BANG') {
        take(); // !
        method += '!';
      }
      const cleanMethod = method.endsWith('!') ? method.slice(0, -1) : method;
      const isBang = method.endsWith('!');
      // `&Type` parameters forbid bang-suffixed (mutating) methods.
      if (isBang && result.type === 'Identifier' && isReadonlyParam(result.name)) {
        throw new Error(`Cannot call mutating method '.${cleanMethod}!' on read-only parameter '${result.name}'`);
      }
      if (result.type === 'Identifier' && result.name === 'Text' && !isBang && TEXT_METHODS.has(cleanMethod) && peek().type === 'LPAREN') {
        const args = parseNamespaceArgs(`${result.name}.${cleanMethod}`);
        const [minArgs, maxArgs] = TEXT_METHODS.get(cleanMethod).arity;
        if (args.length < minArgs || args.length > maxArgs) {
          throw new Error(`'${cleanMethod}' takes ${minArgs === maxArgs ? minArgs : `${minArgs} to ${maxArgs}`} arguments, got ${args.length}`);
        }
        // `Text.size(x)` keeps the subject type it was written for, which validation checks.
        result = cleanMethod === 'size' ? Object.assign(AST.sizeExpr(args[0]), { of: 'Text' }) : AST.textMethodExpr(cleanMethod, args);
      } else if (result.type === 'Identifier' && result.name === 'Blob' && !isBang && BLOB_METHODS.has(cleanMethod) && peek().type === 'LPAREN') {
        const args = parseNamespaceArgs(`${result.name}.${cleanMethod}`);
        result = AST.blobMethodExpr(cleanMethod, args);
      } else if (result.type === 'Identifier' && result.name === 'List' && !isBang && cleanMethod === 'sort' && peek().type === 'LPAREN') {
        // `List.sort(xs)`, natural order; with a function, by it: a key (one param)
        // or a comparator (two), as a trailing block or `&f`. Stable.
        const args = parseCallArgs();
        appendTrailingBlocks(args, true);
        if (args.length === 1) result = AST.listMethodExpr('sort', args);
        else {
          if (args.length !== 2) throw new Error("'sort' takes a list, and a function to sort it by");
          requireFunctionRef(args[1], 'sort');
          const fn = args[1];
          // A reference's params are counted by its type (src/typing.js).
          result = { type: 'SortByExpr', list: args[0], fn, byKey: fn.type === 'Function' ? sortsByKey((fn.params || []).length) : null };
        }
      } else if (result.type === 'Identifier' && result.name === 'List' && !isBang && LIST_FUNCTIONS.has(cleanMethod) && peek().type === 'LPAREN') {
        result = parseListFunction(cleanMethod);
      } else if (result.type === 'Identifier' && result.name === 'List' && !isBang && LIST_METHODS.has(cleanMethod) && peek().type === 'LPAREN') {
        const args = parseNamespaceArgs(`${result.name}.${cleanMethod}`);
        result = AST.listMethodExpr(cleanMethod, args);
      } else if (result.type === 'RefRead' && refType(result.name)?.startsWith('List') && LIST_METHODS.has(cleanMethod) && !LIST_METHODS.get(cleanMethod).noReceiver) {
        assertBangValidRef('List', cleanMethod, isBang, LIST_METHODS);
        const info = LIST_METHODS.get(cleanMethod);
        const args = [result];
        if (info.arity[0] > 1 && peek().type === 'LPAREN') {
          consume(); // LPAREN
          args.push(parseArgValue());
          while (peek().type === 'COMMA') { consume(); args.push(parseArgValue()); }
          expect('RPAREN');
        }
        result = AST.listMethodExpr(cleanMethod, args, { bang: isBang });
      } else if (result.type === 'Identifier' && result.name === 'Map' && !isBang && mapFunction(cleanMethod) && peek().type === 'LPAREN') {
        const args = parseNamespaceArgs(`Map.${cleanMethod}`);
        const [min, max] = MAP_METHODS.get(cleanMethod).arity;
        if (args.length < min || args.length > max) throw new Error(`'Map.${cleanMethod}' takes ${min === max ? min : `${min} to ${max}`} arguments, got ${args.length}`);
        result = AST.mapMethodExpr(cleanMethod, args);
      } else if (result.type === 'RefRead' && refType(result.name)?.startsWith('Map') && mapFunction(cleanMethod)) {
        // A \`*Map\` cell's function: the cell is its first arg; one that gives a new Map writes it
        // back in its \`!\` form.
        assertBangValidRef('Map', cleanMethod, isBang, MAP_METHODS);
        const [min, max] = MAP_METHODS.get(cleanMethod).arity;
        const args = [result];
        if (min > 1) {
          expect('LPAREN');
          args.push(parseArgValue());
          while (peek().type === 'COMMA') { consume(); args.push(parseArgValue()); }
          expect('RPAREN');
        }
        if (args.length < min || args.length > max) throw new Error(`'${result.name}.${cleanMethod}' takes ${min - 1 === max - 1 ? min - 1 : `${min - 1} to ${max - 1}`} arguments, got ${args.length - 1}`);
        result = AST.mapMethodExpr(cleanMethod, args, { bang: isBang });
      } else if (result.type === 'RefRead' && refType(result.name) === 'Blob' && BLOB_METHODS.has(cleanMethod)) {
        assertBangValidRef('Blob', cleanMethod, isBang, BLOB_METHODS);
        const info = BLOB_METHODS.get(cleanMethod);
        const args = [result];
        if (info.arity[0] > 1 && peek().type === 'LPAREN') {
          consume(); // LPAREN
          args.push(parseArgValue());
          while (peek().type === 'COMMA') { consume(); args.push(parseArgValue()); }
          expect('RPAREN');
        }
        result = AST.blobMethodExpr(cleanMethod, args, { bang: isBang });
      } else if (result.type === 'RefRead' && refType(result.name) === 'GraphemeText' && GRAPHEME_TEXT_METHODS.has(cleanMethod)) {
        assertBangValidRef('GraphemeText', cleanMethod, isBang, GRAPHEME_TEXT_METHODS);
        const info = GRAPHEME_TEXT_METHODS.get(cleanMethod);
        const args = [result];
        if (info.arity[0] > 1 && peek().type === 'LPAREN') {
          consume(); // LPAREN
          args.push(parseArgValue());
          while (peek().type === 'COMMA') { consume(); args.push(parseArgValue()); }
          expect('RPAREN');
        }
        result = cleanMethod === 'size' ? AST.sizeExpr(result) : AST.graphemeTextMethodExpr(cleanMethod, args, { bang: isBang });
      } else if (result.type === 'RefRead' && TEXT_METHODS.has(cleanMethod)) {
        assertBangValidRef('Text', cleanMethod, isBang, TEXT_METHODS);
        const info = TEXT_METHODS.get(cleanMethod);
        const args = [result];
        if (info.arity[0] > 1 && peek().type === 'LPAREN') {
          consume(); // LPAREN
          args.push(parseArgValue());
          while (peek().type === 'COMMA') { consume(); args.push(parseArgValue()); }
          expect('RPAREN');
        }
        result = cleanMethod === 'size' ? AST.sizeExpr(result) : AST.textMethodExpr(cleanMethod, args, { bang: isBang });
      } else if (result.type === 'Identifier' && (result.name === 'Math' || result.name === 'Integer' || result.name === 'Float' || result.name === 'Decimal') && MATH_METHODS.has(cleanMethod) && (peek().type === 'LPAREN' || MATH_METHODS.get(cleanMethod).arity[0] === 0)) {
        // Math.method(args), Integer/Float/Decimal.to_*() — functional syntax
        const info = MATH_METHODS.get(cleanMethod);
        if (info.arity[0] === 0 && peek().type !== 'LPAREN') {
          // 0-arity constant: Math.pi, Math.e
          result = AST.mathMethodExpr(cleanMethod, []);
        } else {
          const args = parseNamespaceArgs(`${result.name}.${cleanMethod}`);
          result = AST.mathMethodExpr(cleanMethod, args);
        }
      } else if (result.type === 'RefRead' && MATH_METHODS.has(cleanMethod)) {
        // refvar.method() — dot-method on numeric ref cell
        const info = MATH_METHODS.get(cleanMethod);
        const args = [result];
        if (info.arity[0] > 1 && peek().type === 'LPAREN') {
          consume(); // LPAREN
          args.push(parseArgValue());
          while (peek().type === 'COMMA') { consume(); args.push(parseArgValue()); }
          expect('RPAREN');
        }
        result = AST.mathMethodExpr(cleanMethod, args);
      } else if (peek().type === 'LPAREN') {
        const args = parseSendArgs();
        result = AST.dotCallExpr(result, method, args);
      } else if (method.endsWith('!') || (result.type === 'DotCallExpr' && result.method?.endsWith('!'))) {
        // Parens are optional on a call with no args. A `!` member is always a
        // call, and a member of a `!` call's reply is a member of an actor.
        result = AST.dotCallExpr(result, method, []);
      } else {
        result = AST.dotAccessExpr(result, method);
      }
      subscripts();
    }
    // `call...` — fire-and-forget. A call site never writes a silent name's dot:
    // the ellipsis stands for it. `sfn...` and `sfn(a)...` call `sfn.`,
    // `x.sfn...` and `x.sfn(a)...` call `x.sfn.`. A bang name keeps its `!`
    // (`x.m!...`). `elidedDot` lets validation drop the dot again for a
    // foreign function its doc makes silent under a plain name.
    // After anything else, a \`...\` is the next value's spread (\`if (c) ...a()\`), not this one's.
    const fafOf = (r) => ['Identifier', 'RefRead', 'DotAccessExpr', 'FunctionCallExpr', 'DotCallExpr'].includes(r.type);
    if (peek().type === 'ELLIPSIS' && fafOf(result)) {
      take();
      const silent = (name) => name.endsWith('!') ? name : name + '.';
      if (result.type === 'Identifier' || result.type === 'RefRead') {
        result = AST.functionCallExpr(AST.identifier(silent(result.name)), []);
        if (!result.callee.name.endsWith('!')) result.elidedDot = true;
      } else if (result.type === 'DotAccessExpr') {
        result = AST.dotCallExpr(result.object, silent(result.property), []);
        if (!result.method.endsWith('!')) result.elidedDot = true;
      } else if (result.type === 'FunctionCallExpr' || result.type === 'DotCallExpr') {
        const name = result.type === 'DotCallExpr' ? result.method : result.callee?.type === 'Identifier' ? result.callee.name : null;
        if (name?.endsWith('.')) {
          const plain = name.slice(0, -1);
          throw new Error(result.args?.length
            ? `A call never writes the silent dot — write '${plain}(…)...'`
            : `A call never writes the silent dot — write '${plain}...'`);
        }
        if (name && !name.endsWith('!')) {
          if (result.type === 'DotCallExpr') result.method = name + '.';
          else result.callee = AST.identifier(name + '.');
          result.elidedDot = true;
        }
      } else {
        throw new Error(`'...' (fire-and-forget) follows a call or a silent name`);
      }
      result.faf = true;
    }
    return result;
  }

  const CMP_OPS = new Map([
    ['EQ','==='],['NEQ','!=='],['GT','>'],['LT','<'],['GTE','>='],['LTE','<='],
  ]);


  // Unary minus binds tighter than `*` and looser than `^`: `-2 ^ 2` is
  // `-(2 ^ 2)`. On a literal it folds, so `-1` is a literal wherever one may be.
  function parseExpExpr() {
    // `!b`: its operand's negation, as `not` is, binding to the operand alone
    // (`!a == b` is `(!a) == b`). A `!` ending a name (`bump!`) is the name's.
    if (peek().type === 'BANG') {
      take(); // !
      const operand = parseExpExpr();
      return boolIf('not', operand, AST.boolLiteral(false), AST.boolLiteral(true));
    }
    if (peek().type === 'MINUS') {
      take(); // -
      const operand = parseExpExpr();
      if (['IntLiteral', 'FloatLiteral', 'DecimalLiteral'].includes(operand.type) && typeof operand.value === 'string') {
        return { ...operand, value: operand.value.startsWith('-') ? operand.value.slice(1) : `-${operand.value}` };
      }
      return AST.binaryExpr('-', AST.intLiteral('0'), operand);
    }
    let base = parsePrimary();
    if (peek().type === 'POWER') {
      takeOp();
      return AST.binaryExpr('**', base, parseExpExpr());
    }
    return base;
  }

  function parseMulExpr() {
    let left = parseExpExpr();
    while (['STAR', 'SLASH', 'PERCENT'].includes(peek().type)) {
      const op = takeOp().value;
      left = AST.binaryExpr(op, left, parseExpExpr());
    }
    return left;
  }

  function parseAddExpr() {
    let left = parseMulExpr();
    while (['PLUS', 'MINUS'].includes(peek().type)) {
      const op = takeOp().value;
      left = AST.binaryExpr(op, left, parseMulExpr());
    }
    return left;
  }

  // `<-` and `<|` as expressions. A write's left side is a cell and its right side
  // a whole expression that stops at the next write, so chains stay on the target:
  // `a <- b <- c` is `(a <- b) <- c`. Right after a write operator a further write
  // continues the chain (SetChain); anywhere else it opens a SetExpr. Statement
  // forms parse their own target, then reach this through their right side.
  const atWriteOp = () => peek().type === 'SET' || peek().type === 'UPDATE';
  function parseExpr() {
    const inWriteRhs = tokens[pos - 1]?.type === 'SET' || tokens[pos - 1]?.type === 'UPDATE';
    if (!inWriteRhs && peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE')) {
      const name = take().value;
      // Whether it's a cell is the binding's, once names are resolved (refuseNonCellSets).
      if (isReadonlyParam(name)) throw new Error(`Cannot set '${name}' — '&Type' parameters are read-only; declare as '*Type' for write capability`);
      const op = takeOp();
      const updateOp = op.type === 'UPDATE' ? '<|' : undefined;
      return { type: 'SetExpr', name, value: parseExpr(), updateOp, ...(op.waits && { waits: true }) };
    }
    const value = parsePipeExpr();
    if (!atWriteOp()) return value;
    if (!inWriteRhs) throw new Error("The left side of '<-' must be a cell");
    const rest = [];
    while (atWriteOp()) {
      const op = takeOp();
      const updateOp = op.type === 'UPDATE' ? '<|' : undefined;
      rest.push({ value: parsePipeExpr(), updateOp, ...(op.waits && { waits: true }) });
    }
    return { type: 'SetChain', first: value, rest };
  }

  // ── A core type's functions, destructured: `:after, size: textSize = Text` ──
  // A name bound so calls that type's function: `after(t, "x")` is
  // `Text.after(t, "x")`. It belongs to the scope it's declared in; at file level,
  // to every actor of the file.
  const CORE_FUNCTIONS = { Text: TEXT_METHODS, List: new Set([...LIST_METHODS.keys(), ...LIST_FUNCTIONS]), Blob: BLOB_METHODS };
  const coreAliases = new Map();
  const coreAlias = (name) => {
    const a = coreAliases.get(name);
    return a && localScopes.includes(a.scope) ? a : null;
  };
  function coreDestructureAhead() {
    let j = pos;
    for (;;) {
      if (tokens[j]?.type === 'SIGIL') j++;
      else if (tokens[j]?.type === 'IDENT' && tokens[j + 1]?.type === 'COLON' && tokens[j + 2]?.type === 'IDENT') j += 3;
      else return false;
      if (tokens[j]?.type !== 'COMMA') break;
      j++;
    }
    return tokens[j]?.type === 'EQUALS' && tokens[j + 1]?.type === 'IDENT' && !!CORE_FUNCTIONS[tokens[j + 1].value]
      && !['DOT', 'LPAREN', 'DCOLON'].includes(tokens[j + 2]?.type);
  }
  // `List.map`, `filter`, `find`, `sum`, in the shape of `over`: the list, then the
  // function, given in the parens or as a trailing block. Each is the `over` or
  // `reduce` it means, so every target runs it as those:
  //   map(xs) f      over(xs) f, whose value is used (settleUnusedMaps)
  //   filter(xs) f   List.flatten(over(xs) (x) -> if (f(x)) [x] else [])
  //   find(xs) f     List.first(filter(xs) f): the first match, or null
  //   sum(xs)        reduce 0, xs (a, b) -> a + b
  function parseListFunction(name) {
    const args = parseCallArgs();
    if (name === 'sum') {
      if (args.length !== 1) throw new Error(`'sum' takes a list of numbers, and no function`);
      return AST.reduceExpr(AST.intLiteral('0'), args[0],
        AST.functionNode([{ name: '__sum', type: null, positional: true }, { name: '__n', type: null, positional: true }], null,
          { expr: AST.binaryExpr('+', AST.identifier('__sum'), AST.identifier('__n')) }));
    }
    appendTrailingBlocks(args, true);
    if (args.length !== 2) throw new Error(`'${name}' takes a list and a function`);
    const [list, fn] = args;
    requireFunctionRef(fn, name);
    if (name === 'map') return { ...AST.overExpr(list, fn), mustUse: true };
    // The predicate, kept: `(x) -> if (test) [x] else []`, a literal's test inlined.
    let keep;
    const each = (x, test) => AST.ifExpr(test, AST.ifBranch({ expr: AST.listLiteral([AST.identifier(x)]) }), AST.ifBranch({ expr: AST.listLiteral([]) }));
    // Its params are `over`'s: the element, and its index when it takes two.
    if (fn.type === 'Function' && [1, 2].includes((fn.params || []).length)) {
      const x = fn.params[0].name;
      if (fn.expr) keep = AST.functionNode(fn.params, null, { expr: each(x, fn.expr) });
      else {
        const body = [...(fn.body || [])];
        const tail = body.pop();
        if (tail?.type !== 'ImplicitReturn' && tail?.type !== 'Reply') throw new Error(`'${name}''s function ends in its test`);
        const test = tail.type === 'Reply' ? tail.fields[0].expr ?? AST.identifier(tail.fields[0].name) : tail.expr;
        keep = AST.functionNode(fn.params, [...body, AST.implicitReturn(each(x, test))]);
      }
    } else {
      // A call's value is its reply's one value, which a typed bind takes.
      const callee = fn.type === 'FnRef' ? AST.identifier(fn.name) : fn;
      keep = AST.functionNode([{ name: '__x', type: null, positional: true }], [
        AST.assign('__keep', AST.functionCallExpr(callee, [AST.identifier('__x')]), 'Boolean'),
        AST.implicitReturn(each('__x', AST.identifier('__keep'))),
      ]);
    }
    const kept = AST.listMethodExpr('flatten', [AST.overExpr(list, keep)]);
    // `find`'s element, or null when none is found (src/type_infer.js).
    return name === 'find' ? { ...AST.listMethodExpr('first', [kept]), found: true } : kept;
  }

  function bindCoreFunctions() {
    const items = [];
    for (;;) {
      if (peek().type === 'SIGIL') { const n = take().value; items.push([n, n]); }
      else { const method = take().value; take(); /* : */ items.push([method, take().value]); }
      if (peek().type !== 'COMMA') break;
      take(); // ,
    }
    expect('EQUALS');
    const type = take().value;
    for (const [method, local] of items) {
      if (!CORE_FUNCTIONS[type].has(method)) throw new Error(`${type} has no function '${method}'`);
      if (KEYWORDS.has(local)) throw new Error(`'${local}' is a keyword: bind ${type}'s '${method}' under another name, '${method}: other = ${type}'`);
      const was = coreAlias(local);
      if (was || functionNames.has(local)) {
        throw new Error(`'${local}' is declared twice${was ? ` (${was.type}'s and ${type}'s)` : ''}: rename one, '${method}: other = ${type}'`);
      }
      coreAliases.set(local, { type, method, scope: currentScope() });
    }
  }

  // `v |> f(a)` is `f(v, a)`: the lowest binary operator, left-associative
  // (notes/pipe-and-clause-lists-settled-2026-11-26.md). The right side is a call or
  // a bare callee. The value goes in as the call's first argument, by a token that
  // stands for it, so every call form reads it as any argument: `f(v, a)`, `f(v)`.
  // A line may start with `|>`, continuing the one before.
  const atPipe = () => {
    if (peek().type === 'PIPE_FWD') return true;
    let k = pos;
    while (tokens[k]?.type === 'NEWLINE') k++;
    return k > pos && tokens[k]?.type === 'PIPE_FWD';
  };
  const closeOf = (open) => {
    const [o, c] = tokens[open].type === 'LPAREN' ? ['LPAREN', 'RPAREN'] : ['LBRACKET', 'RBRACKET'];
    for (let j = open, depth = 0; j < tokens.length; j++) {
      if (tokens[j].type === o) depth++;
      else if (tokens[j].type === c && --depth === 0) return j;
      else if (tokens[j].type === 'EOF') return -1;
    }
    return -1;
  };
  // Splices the piped value into the callee at `pos`: after the `(` of its last call,
  // or as `(value)` after a bare name. False when what follows isn't a callee. \`pipe\` is the
  // \`|>\` token it's for: read again (a parse that backtracks, \`if (c) (v |> f)\`), its value
  // takes the place of the one spliced before, never a second.
  function splicePipedValue(value, pipe) {
    let j = pos;
    // `v |> &f`: the function `&f` names, called as `f` is.
    if (tokens[j]?.type === 'AMPERSAND_IDENT' && !['LPAREN', 'DOT', 'LBRACKET'].includes(tokens[j + 1]?.type)) tokens[j] = { ...tokens[j], type: 'IDENT' };
    if (tokens[j]?.type === 'AT') j++;
    if (tokens[j]?.type !== 'IDENT' && !(tokens[j]?.type === 'KEYWORD' && ['self', 'base', 'class'].includes(tokens[j].value))) return false;
    j++;
    let lastCall = -1;
    for (;;) {
      const t = tokens[j]?.type;
      if ((t === 'DOT' || t === 'DCOLON') && tokens[j + 1]?.type === 'IDENT') { j += 2; lastCall = -1; continue; }
      if (t === 'LPAREN' || (t === 'LBRACKET' && !tokens[j].spaced)) {
        const close = closeOf(j);
        if (close < 0) return false;
        lastCall = t === 'LPAREN' ? j : -1;
        j = close + 1;
        continue;
      }
      break;
    }
    if (lastCall >= 0 && tokens[lastCall + 1]?.type === 'PIPED_VALUE' && tokens[lastCall + 1].pipe === pipe) {
      tokens[lastCall + 1].value = value;
      return true;
    }
    const piped = { type: 'PIPED_VALUE', value, pipe };
    if (lastCall >= 0) spliceTokens(lastCall + 1, tokens[lastCall + 1].type === 'RPAREN' ? [piped] : [piped, { type: 'COMMA' }]);
    else spliceTokens(j, [{ type: 'LPAREN' }, piped, { type: 'RPAREN' }]);
    return true;
  }
  // The pipe's left side, spread where it's several values, else placed as itself: a term too
  // (notes/several-values-take-the-spread-2026-12-28.md; src/placed_spreads.js).
  const pipedArg = (value) => ({ type: 'SpreadRead', expr: value, piped: true });
  function parsePipeExpr() {
    let left = parseOrExpr();
    while (atPipe()) {
      while (peek().type === 'NEWLINE') take();
      const pipe = peek();
      takeOp(); // |>
      // Into an overload written in parens: it's called with the value (settleClauseCalls).
      if (peek().type === 'LPAREN') {
        const fn = parsePrimary();
        if (fn.type !== 'Function') throw new Error("The right of '|>' is a call or a function: 'v |> f(a)', 'v |> f' or 'v |> (head -> value, …)'");
        left = { ...AST.functionCallExpr(fn, left.emptyTuple ? [] : [pipedArg(left)]), ...(fn.matchesInput && { matchesInput: true }) };
        continue;
      }
      if (!splicePipedValue(left.emptyTuple ? left : pipedArg(left), pipe)) throw new Error("The right of '|>' is a call or a function: 'v |> f(a)' or 'v |> f'");
      left = parsePrimary();
    }
    return left;
  }

  // `and`, `or`, `not` on Booleans, loosest of all: `not` below comparison
  // (`not a == b` is `not (a == b)`), `and` below `not`, `or` below `and`. Each is
  // the `if` it means, so it short-circuits on every target; `boolOp` keeps the
  // operator for the Boolean check (src/validate.js).
  const atKw = (w) => peek().type === 'KEYWORD' && peek().value === w;
  const boolIf = (op, cond, then, otherwise) => ({
    ...AST.ifExpr(cond, AST.ifBranch({ expr: then }), AST.ifBranch({ expr: otherwise })),
    boolOp: op,
  });
  function parseOrExpr() {
    let left = parseAndExpr();
    while (atKw('or')) {
      takeOp(); // or
      const right = parseAndExpr();
      left = boolIf('or', left, AST.boolLiteral(true), right);
    }
    return left;
  }
  function parseAndExpr() {
    let left = parseNotExpr();
    while (atKw('and')) {
      takeOp(); // and
      const right = parseNotExpr();
      left = boolIf('and', left, right, AST.boolLiteral(false));
    }
    return left;
  }
  function parseNotExpr() {
    if (!atKw('not')) return parseValueExpr();
    take(); // not
    const operand = parseNotExpr();
    return boolIf('not', operand, AST.boolLiteral(false), AST.boolLiteral(true));
  }

  // \`asHere\`: an \`as\` after the operand is its own (the right of a \`??\`).
  function parseValueExpr(asHere = false) {
    let left = parseAddExpr();
    // >> prepend operator. Right-associative; checked before CMP_OPS so the
    // GT GT pair isn't mis-parsed as comparison `>` followed by an unexpected
    // `>`. Statement-level only — pushExprOrBang desugars to SetStatement;
    // validate.js rejects any leftover BinaryExpr('>>') as a sub-expression.
    if (peekIsPrepend()) {
      consumeOverloadOp();
      return AST.binaryExpr('>>', left, parseValueExpr());
    }
    if (CMP_OPS.has(peek().type)) {
      const tok = takeOp();
      left = AST.binaryExpr(CMP_OPS.get(tok.type), left, parseAddExpr());
    }
    // \`as\` binds tighter than \`??\`, looser than arithmetic and comparison: \`a + b as T ?? d\` is
    // \`((a + b) as T) ?? d\`, coerce then default. With no \`??\` after it, a whole value's \`as\`
    // is its statement's (a bind, a return), left for it to read.
    if (isTypeAttestation()) {
      const at = pos;
      const t = consumeTypeAttestation();
      if (asHere || peek().type === 'NULL_COALESCE') left.attestedAs = t;
      else pos = at;
    }
    // Slice 11 of types-implementation-plan-2026-04-27: `??` fallback.
    // Right-associative — `a ?? b ?? c` is `a ?? (b ?? c)`.
    if (peek().type === 'NULL_COALESCE') {
      takeOp();
      left = AST.binaryExpr('??', left, parseValueExpr(true));
    }
    return left;
  }

  // Check for type attestation: `as Type` only, a public class's included (`as @Box`)
  function isTypeAttestation() {
    return peek().type === 'KEYWORD' && peek().value === 'as' &&
           (
             tokens[pos + 1]?.type === 'IDENT' ||
             tokens[pos + 1]?.type === 'LPAREN' ||
             (tokens[pos + 1]?.type === 'AT' && tokens[pos + 2]?.type === 'IDENT')
           );
  }

  // Consume type attestation (`as Type`) and return the type
  function consumeTypeAttestation() {
    take(); // 'as'
    return parseType();
  }

  function parseSigilWithType() {
    const name = take().value; // SIGIL
    let typeName = null;
    if (isTypeAttestation()) {
      typeName = consumeTypeAttestation();
    }
    return { name, type: typeName };
  }

  // `self` as a return value: the whole reply (`return self`), or one slot of
  // several (`return (self, n)`, `return (me: self, n: n)`). A slot is a
  // `SelfValue` expression: `#<>` in `re`, a bare `@` in `ty`.
  const atSelfValue = () => peek().type === 'KEYWORD' && peek().value === 'self' &&
    !(tokens[pos + 1]?.type === 'KEYWORD' && tokens[pos + 1]?.value === 'as');
  const selfReturnFields = () => [{ selfReturn: true, positional: true, expr: AST.selfValue(), type: null }];
  const isSelfSlot = (f) => f.positional && f.expr?.type === 'SelfValue' && !f.selfReturn;

  function parseReplyFields(sameLine = false) {
    // `return unhandled`: the clause declines, and the next that takes the call is tried
    // (src/declines.js). It is the whole reply.
    if (peek().type === 'IDENT' && peek().value === 'unhandled' && REPLY_LIST_ENDS.has(tokens[pos + 1]?.type ?? 'EOF')) {
      take(); // unhandled
      return [{ positional: true, expr: { type: 'Decline' }, type: null }];
    }
    if (atSelfValue() && tokens[pos + 1]?.type !== 'COMMA') {
      take(); // self
      return selfReturnFields();
    }
    // \`-> m = n + 1\`: a bind on the arrow's line is the whole reply, its value.
    if (sameLine && bindAhead()) return [{ expr: { type: 'BindExpr', bind: parseBindStatement() }, type: null, positional: true }];
    const fields = parseReplyFieldList(sameLine);
    // `(self)` alone is the whole reply, as `self` is.
    if (fields.length === 1 && isSelfSlot(fields[0]) && !fields[0].type) return selfReturnFields();
    return fields;
  }

  const REPLY_LIST_ENDS = new Set(['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE', 'RPAREN', 'RBRACKET', 'SEMICOLON']);
  const parenListEndsReply = () => {
    const close = closeOf(pos);
    const after = tokens[close + 1];
    return close < 0 || REPLY_LIST_ENDS.has(after?.type) || (after?.type === 'KEYWORD' && ['as', 'else', 'end'].includes(after.value));
  };
  // A paren group at `pos` that is an overload, its entries clauses.
  const atClauseGroup = () => { pos++; try { return !!clauseGroupAhead(); } finally { pos--; } };
  function parseReplyFieldList(sameLine) {
    const fields = [];
    // \`-> (m = n + 1) * 2\`: a bind in parens is a value, not a field list.
    // A paren group the reply goes on past (`return () |> f`), or an overload, is a value.
    const hasParen = peek().type === 'LPAREN' && !bindAheadAt(pos + 1) && parenListEndsReply() && !atClauseGroup();
    if (hasParen) take();
    const listOpen = pos;
    const items = hasParen && listItems(listOpen, 'reply fields');
    // Fields are separated by a comma or a line break; a field directly after
    // another, on the same line, ends the list.
    let separated = 0;
    let closed = false;
    while (true) {
      const before = pos;
      if (hasParen || !sameLine) skipNewlines();
      if (hasParen && peek().type === 'RPAREN') { consume(); closed = true; break; }
      if (peek().type === 'COMMA') {
        if (items) items.comma();
        else { expectItemBeforeComma(listOpen, 'reply fields'); consume(); }
        separated = fields.length;
        continue;
      }
      if (items) items.take();
      if (fields.length > separated && pos === before) break;
      separated = fields.length;
      if (REPLY_LIST_ENDS.has(peek().type) || (peek().type === 'KEYWORD' && (peek().value === 'else' || peek().value === 'end'))) break;
      if (peek().type === 'SIGIL') {
        const { name, type: fieldType } = parseSigilWithType();
        fields.push({ sigil: name, type: fieldType, ref: isRef(name) });
      } else if ((peek().type === 'IDENT' || peek().type === 'KEYWORD') && tokens[pos + 1]?.type === 'COLON') {
        // key: expr [as Type]
        const key = take().value;
        take(); // COLON
        const value = atSelfValue() ? (take(), AST.selfValue()) : parseExpr();
        let fieldType = null;
        if (isTypeAttestation()) fieldType = consumeTypeAttestation();
        fields.push({ key, value, type: fieldType, ...(fieldType && { asserted: true }) });
      } else if (peek().type === 'ELLIPSIS') {
        // `...t`, a name's values; `...two()`, `...if (c) a() else b()`, an expression's
        // (notes/several-values-take-the-spread-2026-12-28.md).
        const line = take().line;
        const bare = peek().type === 'IDENT' && !['LPAREN', 'DOT', 'LBRACKET', 'ELLIPSIS', 'BANG'].includes(tokens[pos + 1]?.type);
        if (bare) {
          const name = take().value;
          let typeName = null;
          if (isTypeAttestation()) typeName = consumeTypeAttestation();
          fields.push({ spread: true, name, type: typeName, ...(line !== undefined && { loc: { line } }) });
        } else {
          fields.push({ spread: true, expr: parseExpr(), type: null, ...(line !== undefined && { loc: { line } }) });
        }
      } else if (atSelfValue()) {
        take(); // self
        fields.push({ expr: AST.selfValue(), type: null, positional: true });
      } else {
        // A positional field is an expression [as Type]; a lone name is the name's field.
        const bare = peek().type === 'IDENT';
        const expr = parseExpr();
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        // \`a as T\`: the field is asserted T, checked as it runs.
        const asserted = typeName ? { asserted: true } : {};
        if (bare && (expr.type === 'Identifier' || expr.type === 'RefRead')) fields.push({ name: expr.name, ...(typeName && { type: typeName }), positional: true, ...asserted });
        else if (expr.type === 'StateVar') fields.push({ expr, type: typeName, positional: true, name: '$' + expr.name, ...asserted });
        else fields.push({ expr, type: typeName, positional: true, ...asserted });
      }
    }
    if (hasParen && !closed) expect('RPAREN');
    // Post-paren type attestation: ->(expr) as Type
    if (hasParen && fields.length === 1 && isTypeAttestation()) {
      fields[0].type = consumeTypeAttestation();
    }
    // A lineal reply ends at a blank line or the end of the file, or, in a \`-->\` body, its closer.
    if (!sameLine && !hasParen) {
      const t = peek().type;
      let k = pos;
      while (tokens[k]?.type === 'NEWLINE') k++;
      if (t !== 'BLOCK_SEP' && t !== 'EOF' && !(linealOpen.length && closerAt(k))) {
        throw new Error(`Lineal -> must be terminated by a blank line or the end of the file; got ${t} '${peek().value || ''}'`);
      }
    }
    return fields;
  }

  // A type pattern at \`i\` (notes/type-patterns-2026-12-06.md): a type's name, qualified or not,
  // its \`(\` straight after: \`Point(x, y)\`, \`Svc::Point(x, _)\`. The index of its \`(\`, or -1.
  function typePatternAt(i) {
    if (tokens[i]?.type !== 'IDENT' || !/^[A-Z]/.test(tokens[i].value)) return -1;
    let j = i + 1;
    while (tokens[j]?.type === 'DCOLON' && tokens[j + 1]?.type === 'IDENT') j += 2;
    return tokens[j]?.type === 'LPAREN' ? j : -1;
  }
  // A type applied to a pattern opens a value of the type: its name, and its items as any
  // destructure's are.
  function parseTypePattern() {
    const parts = [take().value];
    while (peek().type === 'DCOLON') { take(); parts.push(expect('IDENT').value); }
    expect('LPAREN');
    const pattern = parseDestructureItems(true);
    expect('RPAREN');
    return { typeName: parts.join('::'), pattern };
  }
  // A type pattern on the left of a bind: \`Point(x, y) = p\`.
  function typePatternBindAhead() {
    const open = typePatternAt(pos);
    if (open < 0) return false;
    let depth = 0;
    for (let i = open; i < tokens.length; i++) {
      if (tokens[i].type === 'LPAREN') depth++;
      else if (tokens[i].type === 'RPAREN' && --depth === 0) return tokens[i + 1]?.type === 'EQUALS';
      else if (tokens[i].type === 'NEWLINE' || tokens[i].type === 'EOF') return false;
    }
    return false;
  }

  function parseDestructureAssign() {
    // A type pattern: the destructure of a value of its type (lowerTypePatterns).
    if (typePatternBindAhead()) {
      const { typeName, pattern } = parseTypePattern();
      expect('EQUALS');
      return { ...AST.destructureAssign(pattern, parseDestructureSource()), patternType: typeName };
    }
    const paren = peek().type === 'LPAREN';
    if (paren) consume(); // (
    const pattern = parseDestructureItems(paren);
    if (paren) expect('RPAREN');
    expect('EQUALS');
    // A tuple held whole, \`...t = v\` (notes/tuple-is-no-type-2026-12-23.md), \`v\` any value a
    // bind takes: one written out is bound as it is; any other is the destructure of its rest
    // alone, all of it, a value of no parts its one slot.
    if (!paren && pattern.length === 1 && pattern[0].rest) {
      const v = parseRHSValue(pattern[0].name);
      if (v.type === 'ObjectLiteral' || v.type === 'ObjectConstructor') return { ...AST.assign(pattern[0].name, v), holdsTuple: true };
      return { ...AST.destructureAssign(pattern, v), holdsTuple: true };
    }
    const stmt = AST.destructureAssign(pattern, parseDestructureSource());
    // A cell item is a cell from here on; its value, read before, sees the names as they were.
    for (const q of pattern) if (q.cell) { declareLocal(q.name); addRef(q.name, q.type); }
    return stmt;
  }

  // A cell item of a destructure at \`i\`, \`@name *Type\`, \`name *Type\` or \`#name *Type\`: its
  // length in tokens, or 0. Each is what it would be on a line of its own.
  function cellItemLength(i) {
    const n = tokens[i]?.type === 'AT' && tokens[i + 1]?.type === 'IDENT' ? 2
      : tokens[i]?.type === 'IDENT' || tokens[i]?.type === 'HASH_IDENT' ? 1 : 0;
    if (n === 0 || tokens[i + n]?.type !== 'STAR') return 0;
    const t = typeLength(i + n + 1);
    return t > 0 ? n + 1 + t : 0;
  }
  // A destructure whose items declare cells: \`@offset *Integer, n = 0, 5\`. Its items are cells,
  // names (typed or not) and \`_\`, one a cell at least, to an \`=\`.
  function cellDestructureAhead() {
    let i = pos, items = 0, cells = 0;
    while (true) {
      const c = cellItemLength(i);
      if (c > 0) { cells++; i += c; }
      else if (tokens[i]?.type === 'DISCARD') i++;
      else if (tokens[i]?.type === 'IDENT') i += 1 + typeLength(i + 1);
      else return false;
      items++;
      if (tokens[i]?.type === 'COMMA') { i++; continue; }
      return tokens[i]?.type === 'EQUALS' && items > 1 && cells > 0;
    }
  }

  // A destructure's items, to its \`)\` (\`paren\`) or its \`=\`: names, typed or not, keys, \`_\` and \`...\`.
  function parseDestructureItems(paren) {
    const pattern = [];
    let positionalIdx = 0;
    // In parens, a list (listItems).
    const items = paren && listItems(pos, 'names');
    if (items) items.takeAll();

    while (true) {
      if (paren && peek().type === 'RPAREN') break;
      if (!paren && peek().type === 'EQUALS') break;

      if (cellItemLength(pos) > 0) {
        // A cell: \`@name *Type\`, \`name *Type\`, \`#name *Type\`, declared once the source is read.
        const sigil = peek().type === 'AT' ? (take(), '@') : peek().type === 'HASH_IDENT' ? '#' : '';
        const name = sigil + take().value;
        take(); // *
        const type = parseType();
        pattern.push({ positional: true, name, idx: positionalIdx++, type, cell: true, shown: `${name} *${typeof type === 'string' ? type : '…'}` });
      } else if (peek().type === 'SIGIL') {
        // \`:name\` binds the local \`name\`: a keyword can't be one (\`over: n = …\` can).
        if (KEYWORDS.has(peek().value)) throw keywordNameError(peek().value, 'a local', peek().line, `take it under another name, '${peek().value}: other'`);
        const name = take().value;
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        else if (peek().type === 'IDENT') typeName = parseType();
        pattern.push({ named: true, name, type: typeName });
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
        // key-mapped: key: local [Type]  OR  named: key: Type  OR  key: _  (discard)
        const first = take().value;
        take(); // COLON
        if (isLoneNameAfterColon()) {
          // key: X — X is a type if one is in scope (named field, typed),
          // else the local the field binds to (resolved after parsing: see
          // resolveLoneNames)
          pattern.push({ named: true, name: first, type: take().value, typeOrLocal: true });
        } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'IDENT') {
          // key: local Type
          const localName = take().value;
          pattern.push({ key: first, name: localName, type: parseType() });
        } else if (peek().type === 'IDENT') {
          // key: Type — a qualified, union or `of` type
          pattern.push({ named: true, name: first, type: parseType() });
        } else if (peek().type === 'DISCARD') {
          // `key: _` — consumes the key so a trailing `...` skips it. Only
          // meaningful for DI-namespace destructuring; ignored by object
          // destructure since positional alignment doesn't apply.
          take();
          pattern.push({ key: first, discard: true });
        } else {
          // key: (no local name, no type — just named)
          pattern.push({ named: true, name: first, type: null });
        }
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'IDENT') {
        // typed positional: a Type
        const name = take().value;
        const type = parseType();
        pattern.push({ positional: true, name, idx: positionalIdx++, type });
      } else if (peek().type === 'DISCARD') {
        take(); // _
        pattern.push({ discard: true, idx: positionalIdx++ });
      } else if (peek().type === 'ELLIPSIS' && tokens[pos + 1]?.type === 'IDENT') {
        // A named rest: \`:k, ...rest = a\` binds the fields not named, positionals included.
        take();
        pattern.push({ rest: true, name: take().value });
      } else if (peek().type === 'ELLIPSIS') {
        // Spread marker for DI-namespace destructuring: `(...) = HTML`.
        // Valid only when the RHS is a DI dep; validator enforces that.
        take();
        pattern.push({ spread: true });
      } else if (peek().type === 'IDENT') {
        const name = take().value;
        pattern.push({ positional: true, name, idx: positionalIdx++, type: null });
      } else {
        break;
      }

      if (items) {
        const comma = peek().type === 'COMMA';
        if (!items.takeAll()) break;
        if (comma && peek().type === 'RPAREN') throw new Error(`Expected a name after ',' in a destructure, got ${shownToken(peek())}`);
      } else if (peek().type === 'COMMA') {
        take();
        if (peek().type === 'EQUALS') {
          throw new Error(`Expected a name after ',' in a destructure, got ${shownToken(peek())}`);
        }
      } else {
        break;
      }
    }
    return pattern;
  }

  // What a destructure binds from, after its \`=\`.
  function parseDestructureSource() {
    // Inline object literal: `1 : Integer, 2 : Integer` or `key: "v" : Text, ...`
    let source;
    if (peek().type === 'NUMBER' || peek().type === 'STRING' || peek().type === 'INTERP_STRING' ||
        (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON')) {
      source = parseInlineObject();
    } else if (atParenObject()) {
      // In parens, as bare.
      expect('LPAREN');
      const items = listItems(pos, 'items');
      items.takeAll();
      source = parseInlineObject([], items);
      expect('RPAREN');
    } else {
      // Disable bare-form here so `:a, :b = args -> result: a` keeps its
      // trailing `-> result: a` for the surrounding lineal reply, rather
      // than being eaten as `args -> result` (a function literal).
      const _prevBare = bareFuncAllowed;
      bareFuncAllowed = false;
      source = parseExpr(); // identifier or function call
      bareFuncAllowed = _prevBare;
      // A comma after it: the value is a bare Tuple, led by that expression.
      if (peek().type === 'COMMA') {
        let type = null;
        if (isTypeAttestation()) type = consumeTypeAttestation();
        consume();
        source = parseInlineObject([{ positional: true, expr: source, type }]);
      }
    }
    return source;
  }

  function parseInlineObject(args = [], items = null) {
    // Parses `1 as Integer, n + 0, key: "v" as Text, ...` into an ObjectConstructor node; `args`,
    // the items already read before a comma. `...a` spreads a tuple's fields into it. In parens,
    // `items` is their list (listItems), its items separated by commas or by line breaks.
    while (true) {
      if (items && peek().type === 'RPAREN') break;
      if (peek().type === 'ELLIPSIS') {
        take();
        args.push({ spread: true, expr: parseExpr() });
      } else if (peek().type === 'NUMBER') {
        const numTok = take();
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        args.push({ positional: true, expr: makeNumLiteral(numTok), type: typeName });
      } else if (peek().type === 'STRING' || peek().type === 'INTERP_STRING') {
        const expr = consumeStringExpr();
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        args.push({ positional: true, expr, type: typeName });
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
        const key = take().value;
        take(); // COLON
        const expr = parseExpr();
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        args.push({ key, expr, type: typeName });
      } else {
        // Any other expression, positional. (Bare functions stay off, as for a lone value.)
        const _prevBare = bareFuncAllowed;
        bareFuncAllowed = false;
        const expr = parseExpr();
        bareFuncAllowed = _prevBare;
        let typeName = null;
        if (isTypeAttestation()) typeName = consumeTypeAttestation();
        args.push({ positional: true, expr, type: typeName });
      }
      if (items) { if (!items.takeAll()) break; continue; }
      if (peek().type === 'COMMA') { expectItemBeforeComma(undefined, 'the list'); consume(); } else { break; }
    }
    // A first item read before the comma as a value may be a spread.
    return AST.objectConstructor(args.map(spreadEntry));
  }

  // \`...a\` read as a value, as a tuple's entry: a spread of its fields.
  function spreadEntry(a) {
    return a.positional && a.expr?.type === 'SpreadRead' && !a.type ? { spread: true, expr: a.expr.expr } : a;
  }

  function parseListDestructureAssign() {
    expect('LBRACKET');
    const pattern = [];
    const listOpen = pos;
    const items = listItems(listOpen, 'list elements');
    while (peek().type !== 'RBRACKET' && peek().type !== 'EOF') {
      if (items.take()) continue;
      expectListSeparator(listOpen, 'list elements');
      if (peek().type === 'ELLIPSIS') {
        take();
        if (peek().type === 'DISCARD') {
          take(); pattern.push({ rest: true, discard: true });
        } else {
          const name = expect('IDENT').value;
          let type = null;
          if (peek().type === 'IDENT' && tokens[pos + 1]?.type !== 'EQUALS') { type = parseType(); }
          pattern.push({ rest: true, name, type });
        }
      } else if (peek().type === 'DISCARD') {
        take(); pattern.push({ discard: true });
      } else {
        const name = take().value;
        let type = null;
        if (peek().type === 'IDENT' && tokens[pos + 1]?.type !== 'EQUALS') { type = parseType(); }
        pattern.push({ name, type });
      }
    }
    expect('RBRACKET');
    expect('EQUALS');
    return AST.listDestructure(pattern, parseExpr());
  }

  // A public cell's reader, and its setter for a value cell or an actor-reference one.
  function publicCellAccessors(op, typeName) {
    const getter = AST.functionDecl('@' + op, [], [
      AST.reply([{ type: typeName, positional: true, expr: AST.identifier('@' + op) }]),
    ]);
    // A cell's own reader: the document shows the cell (`op *Type`, or
    // `op &Type` with no setter), not a zero-arg function.
    getter.cellGetter = true;
    const baseTypes = new Set(['Integer', 'Text', 'Boolean', 'List', 'Decimal']);
    // Synthesize a setter for value cells (base types) and for actor-reference
    // cells (any union member equal to `Self`). The address-not-value argument:
    // an actor-ref cell holds an address, and rebinding it has no compound-value
    // invariants to break — same as a primitive cell.
    const refsSelf = typeof typeName === 'string' &&
      typeName.split('|').some(m => m.trim() === 'class');
    if (baseTypes.has(typeName) || refsSelf) {
      const setter = AST.functionDecl('set@' + op,
        [{ name: '_v', type: typeName, positional: true }],
        [Object.assign(AST.setStatement('@' + op, AST.identifier('_v')), { setter: true }), AST.silentTerminator()],
      );
      // `$sub` to a cell is not a declared handler — it's an implicit
      // affordance on every non-silent public surface, dispatched generically
      // from the receive loop. Synthesizing it here would pollute the class
      // method set and the actor function list.
      return [getter, setter];
    }
    return [getter];
  }

  // In a type's block, `@a, b = …`: the names its `@`s mark, with the `@`s taken out of the
  // tokens; null when what's ahead isn't such a destructure.
  function publishedDestructure() {
    if (peek().type !== 'AT' || tokens[pos + 1]?.type !== 'IDENT') return null;
    let comma = false;
    let depth = 0;
    let i = pos;
    for (; i < tokens.length; i++) {
      const t = tokens[i].type;
      if (['LPAREN', 'LBRACKET', 'LBRACE'].includes(t)) depth++;
      else if (['RPAREN', 'RBRACKET', 'RBRACE'].includes(t)) depth--;
      else if (depth === 0 && t === 'COMMA') comma = true;
      else if (depth === 0 && ['EQUALS', 'NEWLINE', 'BLOCK_SEP', 'EOF', '->'].includes(t)) break;
    }
    if (!comma || tokens[i]?.type !== 'EQUALS') return null;
    const names = new Set();
    for (let j = i - 1; j >= pos; j--) {
      if (tokens[j].type === 'AT' && tokens[j + 1]?.type === 'IDENT' && (j === pos || tokens[j - 1].type === 'COMMA')) {
        names.add(tokens[j + 1].value);
        tokens.splice(j, 1);
      }
    }
    return names;
  }

  function isDestructureStart() {
    if (typePatternBindAhead()) return true;
    if (cellDestructureAhead()) return true;
    const t0 = peek().type;
    const t1 = tokens[pos + 1]?.type;
    const t2 = tokens[pos + 2]?.type;
    const t3 = tokens[pos + 3]?.type;
    if (t0 === 'LBRACKET') {
      // Scan to matching ] — destructure only if followed by =
      let depth = 0, i = pos;
      while (i < tokens.length) {
        if (tokens[i].type === 'LBRACKET') depth++;
        else if (tokens[i].type === 'RBRACKET') { depth--; if (depth === 0) break; }
        i++;
      }
      return i < tokens.length && tokens[i + 1]?.type === 'EQUALS';
    }
    if (t0 === 'SIGIL') {
      // Scan forward past the destructure pattern to see if = follows
      let i = pos;
      while (i < tokens.length) {
        const t = tokens[i].type;
        if (t === 'SIGIL' || t === 'COMMA' || t === 'COLON' || t === 'DISCARD' || t === 'IDENT' || t === 'ELLIPSIS') { i++; continue; }
        break;
      }
      return tokens[i]?.type === 'EQUALS';
    }
    if (t0 === 'LPAREN') {
      if (isParenFunctionStart(pos)) return false;
      // Scan to matching ) — destructure only if followed by =
      let depth = 0, i = pos;
      while (i < tokens.length) {
        if (tokens[i].type === 'LPAREN') depth++;
        else if (tokens[i].type === 'RPAREN') { depth--; if (depth === 0) break; }
        i++;
      }
      return i < tokens.length && tokens[i + 1]?.type === 'EQUALS';
    }
    if (t0 === 'DISCARD') return true;
    // A tuple held whole: \`...t = two()\`, a destructure of its rest alone.
    if (t0 === 'ELLIPSIS' && t1 === 'IDENT' && t2 === 'EQUALS') return true;
    if (t0 === 'IDENT' && t1 === 'COMMA') {
      // Scan past comma-separated pattern to find =
      let i = pos;
      while (i < tokens.length) {
        const t = tokens[i].type;
        if (t === 'IDENT' || t === 'COMMA' || t === 'SIGIL' || t === 'COLON' || t === 'DISCARD' || t === 'ELLIPSIS') { i++; continue; }
        break;
      }
      return tokens[i]?.type === 'EQUALS';
    }
    // named: `key: X [, ...] = expr` — X is a type or a local, settled after
    // parsing (resolveLoneNames); `key: Type`; `key: local Type = expr`
    if (t0 === 'IDENT' && t1 === 'COLON' && t2 === 'IDENT') {
      if (t3 === 'IDENT') return true;
      const afterType = tokens[pos + 2 + typeLength(pos + 2)]?.type;
      if (afterType === 'EQUALS') return true;
      if (afterType === 'COMMA') {
        // Scan past multi-item pattern to find =
        let i = pos;
        while (i < tokens.length) {
          const t = tokens[i].type;
          if (t === 'IDENT' || t === 'COMMA' || t === 'SIGIL' || t === 'COLON' || t === 'DISCARD' || t === 'ELLIPSIS') { i++; continue; }
          break;
        }
        return tokens[i]?.type === 'EQUALS';
      }
    }
    // typed positional as first of multi-item: `a Type, ...`
    // (single `a Type = expr` is caught first by isTypedBindStart)
    if (t0 === 'IDENT' && t1 === 'IDENT') {
      if (tokens[pos + 1 + typeLength(pos+1)]?.type === 'COMMA') return true;
    }
    return false;
  }

  // A bind's value in parens is a Tuple when it's the whole value (its \`)\` ends the
  // bind) and it holds one: a top-level comma, or a \`key:\` or \`:name\` first. Anything
  // else in parens groups; \`(a: 1) -> …\` is a function.
  const PAREN_OBJECT_ENDS = new Set(['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE', 'SEMICOLON']);
  function atParenObject() {
    if (peek().type !== 'LPAREN') return false;
    // A group of clauses is an overload, its commas parting clauses.
    if (atClauseGroup()) return false;
    const first = tokens[pos + 1];
    let comma = false;
    let depth = 0;
    for (let i = pos; i < tokens.length; i++) {
      const t = tokens[i].type;
      if (t === 'LPAREN' || t === 'LBRACKET' || t === 'LBRACE') depth++;
      else if (t === 'RPAREN' || t === 'RBRACKET' || t === 'RBRACE') {
        if (--depth === 0) {
          if (!PAREN_OBJECT_ENDS.has(tokens[i + 1]?.type)) return false;
          return comma || first?.type === 'SIGIL' || (first?.type === 'IDENT' && tokens[pos + 2]?.type === 'COLON');
        }
      } else if (t === 'COMMA' && depth === 1) comma = true;
      else if (t === 'EOF') return false;
    }
    return false;
  }

  // \`(…)\` around a Tuple: what's inside, as the bare form reads it.
  // In parens, its items are a list (listItems): \`parenItems\`, taken by the parseRHSValue it
  // calls, and by no other.
  let parenItems = null;
  function parseParenObject() {
    expect('LPAREN');
    const items = listItems(pos, 'items');
    items.takeAll();
    parenItems = items;
    const value = parseRHSValue();
    items.takeAll();
    expect('RPAREN');
    return value;
  }

  function parseRHSValue(name = null) {
    // Parses the RHS of a plain assign (name = ...). Returns the value node. \`name\` is the
    // binding's, which a lineal function's closer names.
    if (name) bindingAt = { name, pos };
    const items = parenItems;
    parenItems = null;
    // The separator after the first item: whether there is one.
    const separated = () => (items ? items.takeAll() : peek().type === 'COMMA' && (consume(), true));
    // Detects object literals: sigil-start, or expr followed by COMMA, or key-value pattern.
    if (atParenObject()) return parseParenObject();
    if (peek().type === 'SIGIL') {
      return parseRHSObjectLiteral(null, items);
    }
    const value = parseExpr();
    let firstType = null;
    if (isTypeAttestation()) {
      firstType = consumeTypeAttestation();
      value.attestedAs = firstType;
    }
    // Check for key-value: IDENT was the key, COLON follows (non-type)
    if (peek().type === 'COLON' && value.type === 'Identifier' && firstType === null) {
      take(); // COLON
      const kvExpr = parseExpr();
      let kvType = null;
      if (isTypeAttestation()) {
        kvType = consumeTypeAttestation();
      }
      const firstElem = { key: value.name, expr: kvExpr, type: kvType };
      if (separated()) return parseRHSObjectLiteral(firstElem, items);
      // Single key-value → 1-element named object
      return AST.objectLiteral([firstElem]);
    }
    // Check for COMMA → object literal
    if (separated()) return parseRHSObjectLiteral({ positional: true, expr: value, type: firstType }, items);
    // Single typed value with no comma: promote to TypedValue for caller to emit a declared bind
    if (firstType !== null) {
      return AST.typedValue(value, firstType);
    }
    return value;
  }

  function parseRHSObjectElem() {
    if (peek().type === 'ELLIPSIS') {
      take();
      return { spread: true, expr: parseExpr() };
    }
    if (peek().type === 'SIGIL') {
      const name = take().value;
      // :name → named field, var name = key name
      return { key: name, expr: AST.identifier(name), type: null };
    }
    // IDENT as Type → positional typed variable
    if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'KEYWORD' && tokens[pos + 1]?.value === 'as') {
      const name = take().value;
      const typeName = consumeTypeAttestation();
      return { positional: true, expr: AST.identifier(name), type: typeName, asserted: true };
    }
    // IDENT COLON → key-value (k: expr [as Type])
    if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
      const key = take().value;
      take(); // COLON
      const expr = parseExpr();
      let typeName = null;
      if (isTypeAttestation()) {
        typeName = consumeTypeAttestation();
      }
      return { key, expr, type: typeName };
    }
    // Any other value is positional, as the first is: `(n, n + 1)`.
    const expr = parseExpr();
    let typeName = null;
    if (isTypeAttestation()) typeName = consumeTypeAttestation();
    return { positional: true, expr, type: typeName };
  }

  function isRHSObjectLiteralTerminator() {
    const t = peek().type;
    return t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'EOF' || t === 'RBRACE' || t === 'RPAREN';
  }

  function parseRHSObjectLiteral(firstElem, items = null) {
    // firstElem: already-parsed first element (or null if starting fresh). In parens, `items`
    // is their list, its separator after firstElem taken.
    const args = firstElem ? [firstElem] : [];
    if (items) {
      while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
        const elem = parseRHSObjectElem();
        if (elem === null) break;
        args.push(elem);
        if (!items.takeAll()) break;
      }
      return AST.objectLiteral(args.map(spreadEntry));
    }
    while (true) {
      if (isRHSObjectLiteralTerminator()) break;
      if (peek().type === 'COMMA') { expectItemBeforeComma(undefined, 'the list'); consume(); continue; }
      // An element follows a comma.
      if (args.length && tokens[pos - 1]?.type !== 'COMMA') throw new Error(`Expected ',' between elements, got ${shownToken(peek())}`);
      const elem = parseRHSObjectElem();
      if (elem === null) break;
      args.push(elem);
    }
    return AST.objectLiteral(args.map(spreadEntry));
  }

  function parseTypedBind(body, { onEmptyClauses = null, onGroup = null } = {}) {
    // name Type = expr   — typed assignment (whitespace between name and type)
    // name *Type = expr  — ref declaration (prefix `*` is the cell sigil)
    const nameTok = take();
    const name = nameTok.type === 'HASH_IDENT' ? '#' + nameTok.value : nameTok.value;
    const isRefDecl = peek().type === 'STAR';
    if (isRefDecl) take(); // *
    const typeName = parseType();
    if (!isRefDecl && isRef(name)) {
      throw new Error(`Cannot re-bind ref '${name}' with typed assignment — use '${name} <- value' to set`);
    }
    take(); // EQUALS
    declareLocal(name);
    if (isRefDecl) addRef(name, typeName);
    // `f (Integer) -> (Text) = ()` (or `= Function()`): the empty overload, typed
    // by its declaration, which `f << …` appends to.
    if (!isRefDecl && typeof typeName === 'string' && topLevelArrow(typeName) && emptyOverloadAhead()) {
      takeEmptyOverload();
      functionNames.add(name);
      if (onEmptyClauses) onEmptyClauses(name, typeName);
      else body.push(AST.assign(name, Object.assign(AST.functionNode([], []), { emptyOverload: true, declaredType: typeName })));
      return;
    }
    let value = parseExpr();
    // At file level, an overload in parens bound to a typed name is its clauses, as one bound
    // untyped is, checked as one against the type (src/validate.js).
    if (!isRefDecl && onGroup && value.clauseList && typeof typeName === 'string' && topLevelArrow(typeName)) {
      functionNames.add(name);
      onGroup(name, value, typeName);
      return;
    }
    // A user type takes a bare-comma RHS — `p Point = 1, 2`
    // becomes a ObjectLiteral that the post-parse pass coerces into
    // `Point(1, 2)`. Slice 9 of types-implementation-plan-2026-04-27.
    // Only kicks in when the next token is COMMA — typed RHS with a
    // single value still parses normally.
    const isBuiltinTypeName = typeof typeName === 'string' && (
      BUILT_IN_TYPES.has(typeName) ||
      typeName === 'Anything' || typeName === 'Decimal' ||
      typeName === 'null' || typeName === 'Function'
    );
    const looksLikeUserType = typeof typeName === 'string' &&
      !/[ [|(]/.test(typeName) &&
      !/[-=~]>/.test(typeName) &&
      !isBuiltinTypeName;
    if (looksLikeUserType) {
      // Check for type annotation after value (wraps in single-element ObjectLiteral)
      let firstType = null;
      if (isTypeAttestation()) {
        firstType = consumeTypeAttestation();
      }
      if (peek().type === 'COMMA') {
        const firstElem = { positional: true, expr: value, type: firstType };
        consume(); // COMMA
        value = parseRHSObjectLiteral(firstElem);
      } else if (firstType === typeName) {
        // `p Point = v as Point`: the value itself, checked at runtime.
        value.attestedAs = firstType;
      } else if (firstType !== null) {
        // Single typed value → 1-element ObjectLiteral
        value = AST.objectLiteral([{ positional: true, expr: value, type: firstType }]);
      }
    } else {
      // Consume an optional RHS type annotation and check for conflict
      if (isTypeAttestation()) {
        const rhsType = consumeTypeAttestation();
        // Allow: lhs 'T | null' with rhs 'T' (non-null value assigned to nullable var)
        // Allow: function types — RHS as-type may be the return type portion
        const baseType = typeName.endsWith(' | null') ? typeName.slice(0, -7) : null;
        const isFnType = typeof typeName === 'string' && topLevelArrow(typeName);
        if (!isFnType && rhsType !== typeName && rhsType !== baseType) {
          throw new Error(`Conflicting type declarations for '${name}': '${typeName}' vs '${rhsType}'`);
        }
        value.attestedAs = rhsType;
      }
    }
    // A string with a `{{ }}` hole is live text, never a `Text` or a cell of one.
    if (value.liveText && typeof typeName === 'string' && typeName.startsWith('&')) throw new Error(`'${name} ${typeName} = …': a live string's type is inferred — leave '${typeName}' off`);
    if (value.liveText) throw new Error(`'${name}' is declared '${isRefDecl ? '*' : ''}${typeName}', ${LIVE_DECLARED}`);
    // Compile error: if without else assigned to non-nullable type
    if (value.type === 'IfExpr' && value.else === null) {
      if (!typeName.endsWith(' | null')) {
        throw new Error(
          `if without else can return null — use '${typeName} | null' or add an else branch`,
        );
      }
    }
    if (typeof typeName === 'string' && topLevelArrow(typeName)) {
      // If the LHS declares the function type, the return-type is already
      // named there — let it flow into the literal so the signature check
      // doesn't demand a redundant in-body annotation.
      if (value.type === 'Function' && value.returnType == null && value.declaredReturn == null) {
        const out = replyTypeText(typeName);
        // An empty reply, \`()\`, is written so, as a literal's is.
        if (out !== null) value.returnType = out === '' ? '()' : out;
      }
      checkFunctionSignature(typeName, value);
    }
    if (value.type === 'Function' && typeName !== 'Function') getFunctionLiteralSignature(value, typeof typeName === 'string' && topLevelArrow(typeName) ? typeName : null);
    if (isRefDecl) {
      body.push(AST.refDecl(name, typeName, value));
    } else {
      body.push(AST.assign(name, value, typeName));
    }
  }

  // In a function body a private name takes a type too: `#t Integer = 3`.
  function isTypedBindStart(privateToo = false) {
    if (peek().type !== 'IDENT' && !(privateToo && peek().type === 'HASH_IDENT')) return false;
    // \`Point(x, y) = p\` is a type pattern's bind (isDestructureStart).
    if (typePatternBindAhead()) return false;
    let ts = pos + 1;
    // Ref-decl annotation: name *Type [...] = expr
    if (tokens[ts]?.type === 'STAR' && typeLength(ts + 1) > 0) {
      const afterRefType = ts + 1 + typeLength(ts + 1);
      return tokens[afterRefType]?.type === 'EQUALS';
    }
    if (typeLength(ts) === 0) return false;
    const afterType = ts + typeLength(ts);
    return tokens[afterType]?.type === 'EQUALS';
  }

  // A bind where a value stands: `(m = n + 1)`, an unbraced lambda's body. It evaluates to
  // what it binds (notes/what-a-bind-evaluates-to-2026-12-06.md). A cell's declaration isn't one.
  function bindAhead() {
    const t0 = peek().type;
    const t1 = tokens[pos + 1]?.type;
    if (t0 === 'IDENT' && t1 === 'EQUALS') return !isRef(peek().value);
    if (t0 === 'IDENT' && t1 !== 'STAR' && t1 !== 'COMMA' && isTypedBindStart()) return !isRef(peek().value);
    if ((t0 === 'IDENT' && t1 === 'COMMA') || t0 === 'SIGIL') return isDestructureStart();
    return false;
  }
  function bindAheadAt(at) {
    const saved = pos;
    pos = at;
    try { return bindAhead(); } finally { pos = saved; }
  }
  function parseBindStatement() {
    if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
      const name = take().value;
      take(); // EQUALS
      declareLocal(name);
      const value = parseRHSValue(name);
      return value.type === 'TypedValue' ? AST.assign(name, value.expr, value.typeName) : AST.assign(name, value);
    }
    if (peek().type === 'IDENT' && tokens[pos + 1]?.type !== 'COMMA') {
      const out = [];
      parseTypedBind(out);
      return out[0];
    }
    const stmt = parseDestructureAssign();
    for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
    return stmt;
  }

  function isBareTypeDeclStart() {
    if (peek().type !== 'IDENT') return false;
    const ts = pos + 1;
    // A name then \`(\` is a call, \`f(x)\`, not a name typed by a shape.
    if (tokens[ts]?.type === 'LPAREN') return false;
    if (typeLength(ts) === 0) return false;
    const after = tokens[ts + typeLength(ts)]?.type;
    return after !== 'EQUALS' && after !== 'COMMA';
  }

  // ── After a named param's colon (`key: …`) ────────────────────────────────
  // `key: local Type` renames; a lone `key: X` is a type or a local depending
  // on what is in scope (resolveLoneNames).
  function startsRenamedParam() {
    if (peek().type !== 'IDENT') return false;
    const next = tokens[pos + 1];
    if (next?.type === 'IDENT' || next?.type === 'AMPERSAND_IDENT') return true;
    if (next?.type === 'STAR') {
      const after = tokens[pos + 2]?.type;
      return after === 'IDENT' || after === 'COMMA' || after === 'RPAREN' || after === 'NEWLINE' || after === 'BLOCK_SEP';
    }
    return false;
  }
  function parseRenamedParam(key) {
    const name = take().value;
    if (peek().type === 'STAR') {
      take(); // *
      if (peek().type === 'IDENT') return { key, name, type: parseType(), positional: false, ref: true };
      return { key, name, type: 'Anything', positional: false, ref: true };
    }
    if (peek().type === 'AMPERSAND_IDENT') {
      return { key, name, type: consumeAmpersandTypeForParam(), positional: false, readonly: true };
    }
    return { key, name, type: parseType(), positional: false };
  }
  function isLoneNameAfterColon() {
    // \`Text?\` is a type (\`Text | null\`), never a local.
    if (peek().type !== 'IDENT' || /^[A-Z].*\?$/.test(peek().value)) return false;
    const next = tokens[pos + 1]?.type;
    return next === 'COMMA' || next === 'RPAREN' || next === 'NEWLINE' || next === 'BLOCK_SEP' ||
      next === 'EOF' || next === 'EQUALS' || next === 'GT' || next === undefined;
  }

  // One param. Every param says whether it is positional: a rest param is.
  function parseOneParam() {
    lastTypeNode = null;
    const p = parseParamForm();
    if (p && p.positional === undefined) p.positional = !!p.rest;
    // The param's type as a tree, when the type grammar read it.
    if (p && lastTypeNode && renderType(lastTypeNode) === p.type) {
      Object.defineProperty(p, 'typeNode', { value: lastTypeNode, configurable: true, enumerable: false, writable: true });
    }
    return p;
  }
  // A param as a constructor profile's tree holds it.
  const paramTypeEntry = (p) => ({
    name: p.name, ...(p.key && { key: p.key }), text: p.type,
    type: p.typeNode ?? (typeof p.type === 'string' && /^\w+$/.test(p.type) ? TT.name([p.type]) : null),
    positional: !!p.positional, ...((p.optional || p.defaultValue) && { optional: true }),
    ...(p.ref && { ref: true }), ...(p.readonly && { readonly: true }),
  });
  let valueParamSeq = 0;
  function parseParamForm() {
    // A keyword can't be a param's name; a key may be one (\`over: n Integer\`). A literal
    // one (\`true\`) is a value the clause matches, read below.
    if (peek().type === 'KEYWORD' && (!['true', 'false', 'null'].includes(peek().value) || tokens[pos + 1]?.type === 'IDENT')) throw keywordNameError(peek().value, 'a param', peek().line, `take it under another name, '${peek().value}: other'`);
    const isOneParamDelim = () => {
      const t = peek().type;
      return t === 'COMMA' || t === 'PIPE' || t === 'RPAREN' || t === 'GT' || t === 'EOF' || t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'EQUALS';
    };
    const peekIsParamType = () => {
      if (peek().type === 'LPAREN') return true; // function type: (Type) -> (Type)
      if (peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT') return true; // public class: @Name
      return peek().type === 'IDENT' && !isOneParamDelim();
    };
    // ── Default value helpers ─────────────────────────────────────────────
    const tryParseDefault = () => {
      if (peek().type !== 'EQUALS') return null;
      take(); // =
      return parseDefaultValue();
    };
    const withDefault = (param, defaultValue) => {
      if (!defaultValue) return param;
      if (!param.type) param.type = typeOfDefault(param, defaultValue);
      param.defaultValue = defaultValue;
      return param;
    };
    // ── Param forms ───────────────────────────────────────────────────────
    // A literal, or literals joined by `|`: a value the clause matches, typed by them.
    const startsLiteral = () => peek().type === 'STRING' || peek().type === 'NUMBER' || (peek().type === 'MINUS' && tokens[pos + 1]?.type === 'NUMBER')
      || (peek().type === 'KEYWORD' && ['true', 'false', 'null'].includes(peek().value));
    const valueParam = (name, positional) => {
      const line = peek().line;
      const values = [parseDefaultLiteral()];
      while (peek().type === 'PIPE') { take(); values.push(parseDefaultLiteral()); }
      const types = [...new Set(values.map(v => (v.type === 'NullLiteral' ? null : inferDefaultType(v))))];
      const named = types.filter(t => t !== null);
      if (named.length > 1) throw new Error(`A param's values are of one type, and null: here ${named.join(' and ')} (line ${line})`);
      const type = [...named, ...(types.includes(null) ? ['null'] : [])].join(' | ');
      if (peek().type === 'EQUALS') throw new Error(`A param's value is matched, so it takes no default (line ${line})`);
      return { name: name ?? `__value${++valueParamSeq}`, type, ...(positional && { positional: true }), matchValues: values };
    };
    if (startsLiteral()) return valueParam(null, true);
    if (peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT') {
      // @name … — published param: the class answers `@name` with its value.
      // Accessor name is the external one (the key for `@key: local Type`).
      take(); // AT
      const next = tokens[pos + 1]?.type;
      const p = peek().type === 'IDENT' && (next === 'RPAREN' || next === 'COMMA' || next === 'NEWLINE' || next === 'BLOCK_SEP')
        ? { name: take().value, type: null, positional: true }
        : parseOneParam();
      if (!p || p.rest) throw new Error(`Expected a param after '@'`);
      p.accessor = p.key || p.name;
      return p;
    } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
      // name: ... — named param (external label = `name`).
      const first = take().value;
      take(); // COLON
      if (startsRenamedParam()) {
        // name: local Type — the caller passes `name`, the body sees `local`
        return withDefault(parseRenamedParam(first), tryParseDefault());
      }
      if (isLoneNameAfterColon()) {
        // name: X — X is a type if one is in scope, else a local (resolved
        // after parsing: see resolveLoneNames)
        return withDefault({ name: first, type: take().value, typeOrLocal: true }, tryParseDefault());
      }
      if (ctorProfileAhead(pos)) {
        // name: (params) -> *{ iface } — typed by a constructor profile, not a cell
        return withDefault({ name: first, type: parseType() }, tryParseDefault());
      }
      if (peek().type === 'STAR' && tokens[pos + 1]?.type !== 'IDENT') {
        // name: * — named ref param (wildcard, no explicit type)
        take();
        return withDefault({ name: first, type: 'Anything', ref: true }, tryParseDefault());
      }
      if (peek().type === 'STAR') {
        // name: *Type — named ref param with explicit type
        take();
        const type = parseType();
        return withDefault({ name: first, type, ref: true }, tryParseDefault());
      }
      if (peek().type === 'AMPERSAND_IDENT') {
        // name: &Type — named read-only ref param
        const type = consumeAmpersandTypeForParam();
        return withDefault({ name: first, type, readonly: true }, tryParseDefault());
      }
      // name: literal — a value the clause matches (src/value_clauses.js)
      if (startsLiteral()) return valueParam(first, false);
      // name: Type (simple typed) | name: (no type)
      let type = null;
      if (peekIsParamType()) { type = parseType(); }
      return withDefault({ name: first, type }, tryParseDefault());
    } else if (peek().type === 'IDENT' && typePatternAt(pos) >= 0) {
      // A type pattern alone: the value's fields, the value itself unnamed (lowerTypePatterns).
      const tp = parseTypePattern();
      return withDefault({ name: `__pattern${++valueParamSeq}`, type: tp.typeName, positional: true, typePattern: tp }, tryParseDefault());
    } else if (peek().type === 'IDENT') {
      const name = take().value;
      // A type pattern in the type slot: the param's name binds the whole value, the pattern its
      // fields (notes/type-patterns-2026-12-06.md).
      if (typePatternAt(pos) >= 0) {
        const tp = parseTypePattern();
        return withDefault({ name, type: tp.typeName, positional: true, typePattern: tp }, tryParseDefault());
      }
      // (params) -> *{ iface } — typed by a constructor profile, not a cell
      if (ctorProfileAhead(pos)) {
        return withDefault({ name, type: parseType(), positional: true }, tryParseDefault());
      }
      // *Type — positional ref param with explicit type; * alone — any type
      if (peek().type === 'STAR') {
        take(); // *
        const type = tokens[pos]?.type === 'IDENT' ? parseType() : 'Anything';
        return withDefault({ name, type, positional: true, ref: true }, tryParseDefault());
      }
      // &Type — positional read-only ref param
      if (peek().type === 'AMPERSAND_IDENT') {
        const type = consumeAmpersandTypeForParam();
        return withDefault({ name, type, positional: true, readonly: true }, tryParseDefault());
      }
      let type = null;
      if (peekIsParamType()) { type = parseType(); }
      return withDefault({ name, type, positional: true }, tryParseDefault());
    } else if (peek().type === 'ELLIPSIS') {
      // A rest param is typed by what it gathers into, as a destructure's rest is by its source
      // (notes/rest-param-takes-its-type-2026-12-23.md). Gathering into a List is not built
      // (\`lists-spread-into-and-gather-from-tuples\`), so no rest param compiles.
      const line = take().line;
      const name = expect('IDENT').value;
      if (!peekIsParamType()) throw new Error(`A rest param takes its type: '...${name} List' (line ${line})`);
      throw new Error(`A rest param's gathering is not built: '...${name}' (line ${line})`);
    }
    return null;
  }

  // \`lineal\`: a \`-->\` body, read as a braced one, to its closer or the end of the file.
  function parseBody(stopToken = null, { lineal = false } = {}) {
    const braced = !!stopToken || lineal;
    // Empty braces standing as the body (mapLiteralAhead): \`() -> {}\` is \`() -> ()\`, an empty
    // reply; a silent declaration's replies nothing.
    if (stopToken === 'RBRACE' && tokens[pos - 1]?.emptyBody) {
      while (BLANK_TOKENS.has(peek().type)) take();
      return declCtx?.silent ? [] : [{ ...AST.reply([]), tailValue: true }];
    }
    localScopes.push(new Set());
    refVarScopes.push(new Map());
    readonlyParamScopes.push(new Set());
    skipNewlines();
    // A silent declaration's lineal body may be empty: a blank line right
    // after its `=` ends it (the old lone `.` used to fill this slot).
    if (!braced && declCtx?.silent && (peek().type === 'BLOCK_SEP' || peek().type === 'EOF')) {
      readonlyParamScopes.pop();
      refVarScopes.pop();
      localScopes.pop();
      return [];
    }
    if (peek().type === 'BLOCK_SEP') consume();

    const isStop = () => (lineal ? atLinealEnd() : peek().type === 'BLOCK_SEP' || peek().type === 'EOF' || (stopToken && peek().type === stopToken));
    const body = [];
    const starts = [];
    let last = -1;
    while (!isStop()) {
      expectStatementEnd(last, () => peek().type === 'DOT' || (peek().type === 'KEYWORD' && peek().value === 'end'));
      last = pos;
      if (lineal) skipBlanks(); else skipNewlines();
      if (isStop()) break;
      starts.push([body.length, peek().line]);

      // `use` in a body binds over the whole of it (src/validate.js).
      if (peek().type === 'KEYWORD' && peek().value === 'use' && isUseStatementAt(pos)) {
        body.push(...parseInnerUse());
        continue;
      }

      if (peek().type === 'DOT') {
        if (declCtx) throw trailingDotError();
        take();
        body.push(AST.silentTerminator());
        break;
      }

      if (atSelfValue() && !indexSetAhead()) {
        take(); // self
        body.push({ ...AST.reply(selfReturnFields()), tailValue: true });
        break;
      }

      // Explicit `return` statement — the value-return form.
      if (isReturnKw()) {
        take();
        if (silentReturn()) { body.push(AST.silentTerminator()); break; }
        if (peek().type === 'DOT') {
          if (declCtx) throw trailingDotError();
          take(); // `return .` — silent
          body.push(AST.silentTerminator());
          break;
        }
        const openForm = peek().type === 'NEWLINE';
        if (openForm) skipNewlines();
        body.push(AST.reply(parseReplyFields(!openForm) ));
        break;
      }

      // A function's arrow right after its params (`@get = () -> x`, `x -> x + 1`)
      // opens a one-line body: the single tail is the implicit return. With no
      // params before it, `->` opens nothing.
      if (peek().type === '->' && !braced && body.length === 0 && (['RPAREN', 'IDENT'].includes(tokens[pos - 1]?.type) || pos === headerReturnEnd)) {
        take();
        // `-> ...` is a silent function's empty body.
        if (peek().type === 'ELLIPSIS' && STATEMENT_ENDS.has(tokens[pos + 1]?.type)) {
          if (declCtx && !declCtx.silent) throw new Error(`'${declCtx.name}' replies, so its body can't be '...': an empty reply is '()'`);
          take();
          break;
        }
        if (peek().type === 'DOT') {
          if (declCtx) throw trailingDotError();
          take(); // `-> .` — silent one-liner
          body.push(AST.silentTerminator());
          break;
        }
        const openForm = peek().type === 'NEWLINE';
        if (openForm) skipNewlines();
        body.push({ ...AST.reply(parseReplyFields(!openForm)), tailValue: true });
        break;
      }

      // Block-label syntax: `#label <if|repeat|over|{}>` — desugars to
      // `catch #label { construct }`. Optional trailing `end #label` is
      // consumed and validated. See spec §5.
      {
        const labeledNode = tryParseLabeledConstruct();
        if (labeledNode) {
          body.push(labeledNode.isVoid
            ? AST.exprStatement(labeledNode)
            : AST.implicitReturn(labeledNode));
          continue;
        }
      }

      // A tail value of several values, spread: `{ ...two() }` is `{ return ...two() }`'s reply
      // (notes/several-values-take-the-spread-2026-12-28.md), as a one-line body's tail is.
      if (peek().type === 'ELLIPSIS' && !isDestructureStart() && !STATEMENT_ENDS.has(tokens[pos + 1]?.type)) {
        body.push({ ...AST.reply(parseReplyFields(true)), tailValue: true });
        continue;
      }
      // c.field <- v — silent public-field set on a child actor
      if (fieldSetAhead()) {
        body.push(parseFieldSet());
      } else if (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE')) {
        const isUpdate = tokens[pos + 1]?.type === 'UPDATE', waits = !!tokens[pos + 1]?.waits;
        const name = take().value;
        takeOp(); // SET (<-) or UPDATE (<|)
        if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
          const args = [];
          const key = take().value; take();
          args.push({ name: key, expr: parseExpr(), positional: false });
          while (peek().type === 'COMMA') {
            take();
            if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
              const k = take().value; take();
              args.push({ name: k, expr: parseExpr(), positional: false });
            } else {
              args.push({ expr: parseExpr(), positional: true });
            }
          }
          body.push(AST.actorSetStatement(name, args, { updateOp: isUpdate ? '<|' : undefined, waits }));
        } else {
          const firstExpr = parseArgValue();
          if (peek().type === 'COMMA') {
            const args = [{ expr: firstExpr, positional: true }];
            while (peek().type === 'COMMA') {
              take();
              if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
                const key = take().value; take();
                args.push({ name: key, expr: parseExpr(), positional: false });
              } else {
                args.push({ expr: parseExpr(), positional: true });
              }
            }
            body.push(AST.actorSetStatement(name, args, { updateOp: isUpdate ? '<|' : undefined, waits }));
          } else {
            body.push(AST.setStatement(name, firstExpr, { updateOp: isUpdate ? '<|' : undefined, waits }));
          }
        }
      } else if (isTypedBindStart(true)) {
        if (isRef(peek().value)) {
          throw new Error(`Cannot re-bind ref '${peek().value}' with typed assignment — use '${peek().value} <- value' to set`);
        }
        parseTypedBind(body);
      } else if (isBareTypeDeclStart()) {
        const name = take().value;
        const typeName = parseType();
        declareLocal(name);
        body.push(AST.bareTypeDecl(name, typeName));
      } else if (coreDestructureAhead()) {
        bindCoreFunctions();
      } else if (isDestructureStart()) {
        if (peek().type === 'LBRACKET') {
          const stmt = parseListDestructureAssign();
          for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
          body.push(stmt);
        } else {
          const stmt = parseDestructureAssign();
          for (const item of stmt.pattern ?? [stmt]) if (!item.discard && item.name) declareLocal(item.name);
          body.push(stmt);
        }
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'LT' && tokens[pos + 2]?.type === 'LT') {
        // Lambda overload append: fn << |params| { body }
        const name = take().value;
        consumeOverloadOp(); // <<
        const value = parseRHSValue(name);
        if (value.type !== 'Function') throw new Error(`Expected function after '${name} <<', got ${value.type}`);
        body.push(AST.assign(name, Object.assign(value, { overloadMode: 'append' })));
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = take().value;
        if (isRef(name)) {
          throw new Error(`Cannot re-bind ref '${name}' with '=' — use '${name} <- value' to set`);
        }
        take(); // EQUALS
        declareLocal(name);
        // name = () or Function(): the empty overload
        if (emptyOverloadAhead()) {
          takeEmptyOverload();
          functionNames.add(name);
          body.push(AST.assign(name, Object.assign(AST.functionNode([], []), { emptyOverload: true })));
        // name = *TypeName(args) — ref constructor form
        } else if (peek().type === 'STAR' && tokens[pos + 1]?.type === 'IDENT') {
          take(); // *
          const typeName = parseType();
          addRef(name);
          const value = parseCellConstruction(typeName);
          // `v = *T(…)` is `v *T = T(…)`: the cell has its type.
          body.push(AST.refDecl(name, typeName, value));
        } else {
          const value = parseRHSValue(name);
          if (value.type === 'Function') {
            functionNames.add(name);
            const slots = new Set();
            value.params.forEach((p, i) => {
              if (isFunctionType(p.type)) slots.add(p.positional ? i : (p.key ?? p.name));
            });
            if (slots.size > 0) functionParamSlots.set(name, slots);
            const rSlots = new Set();
            value.params.forEach((p, i) => {
              if (p.ref) rSlots.add(p.positional ? i : (p.key ?? p.name));
            });
            if (rSlots.size > 0) refParamSlots.set(name, rSlots);
            paramsKnown.add(name);
          }
          if (value.type === 'TypedValue') {
            body.push(AST.assign(name, value.expr, value.typeName));
          } else {
            body.push(coercedToShape(AST.assign(name, value)));
          }
        }
      } else if (peek().type === 'HASH_IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = '#' + take().value;
        take(); // EQUALS
        const value = parseRHSValue(name);
        if (value.type === 'Function') {
          functionNames.add(name);
        }
        if (value.type === 'TypedValue') {
          body.push(AST.assign(name, value.expr, value.typeName));
        } else {
          body.push(AST.assign(name, value));
        }
      } else if (peek().type === 'DOLLAR_IDENT' && tokens[pos + 1]?.type === 'EQUALS') {
        const name = take().value;
        take(); // EQUALS
        const value = parseExpr();
        body.push(AST.stateAssign(name, value));
      } else if (peek().type === 'KEYWORD' && peek().value === 'repeat') {
        body.push(parseRepeatStatement());
      } else if (peek().type === 'KEYWORD' && peek().value === 'catch') {
        take(); // 'catch'
        const c = parseCatchExpr();
        // Value-carrying catch wraps as ImplicitReturn so the handler reply
        // path picks up its value when the catch sits at the function tail.
        // Void catch is a pure side-effect statement.
        body.push(c.isVoid ? AST.exprStatement(c) : AST.implicitReturn(c));
      } else if (peek().type === 'HASH_IDENT' && labelStack.includes('#' + peek().value)) {
        // Label invocation as a statement (bare, empty parens, or value form).
        const tok = take();
        const labelName = '#' + tok.value;
        let valueExpr = null;
        if (peek().type === 'LPAREN') {
          take();
          if (peek().type !== 'RPAREN') valueExpr = parseExpr();
          expect('RPAREN');
        }
        body.push(AST.exprStatement(AST.labelInvoke(labelName, valueExpr)));
      } else if (peek().type === 'KEYWORD' && peek().value === 'if') {
        take(); // 'if'
        const cond = parseIfCond({ skipLines: true });
        const isLabelExit = peek().type === 'HASH_IDENT' && labelStack.includes('#' + peek().value);
        if (peek().type === 'LBRACE' || isReturnKw() || isLabelExit || atIfValue()) {
          // Block-body, single-line `return val`, single-line `#label` (label exit), or a value
          // on the condition's line: `if (c) a else b`.
          const thenBranch = parseIfBranch();
          let elseBranch = null;
          skipNewlines();
          if (peek().type === 'KEYWORD' && peek().value === 'else') {
            take(); // else
            skipNewlines();
            if (peek().type === 'KEYWORD' && peek().value === 'if') {
              take(); // if
              elseBranch = parseIfExpr();
            } else {
              elseBranch = parseIfBranch();
            }
          }
          body.push(AST.implicitReturn(AST.ifExpr(cond, thenBranch, elseBranch)));
        } else {
          const ifBody = [];
          while (peek().type !== 'NEWLINE' && peek().type !== 'BLOCK_SEP' && peek().type !== 'EOF' &&
                 peek().type !== 'DOT' &&
                 !(peek().type === '->' || (peek().type === 'KEYWORD' && peek().value === 'else'))) {
            if (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE')) {
              const isUpdate = tokens[pos + 1]?.type === 'UPDATE', waits = !!tokens[pos + 1]?.waits;
              const pName = take().value;
              // Whether it's a cell is the binding's, once names are resolved (refuseNonCellSets).
              if (isReadonlyParam(pName)) throw new Error(`Cannot ${isUpdate ? 'update' : 'set'} '${pName}' — '&Type' parameters are read-only; declare as '*Type' for write capability`);
              takeOp(); // SET (<-) or UPDATE (<|)
              ifBody.push(AST.setStatement(pName, parseExpr(), { updateOp: isUpdate ? '<|' : undefined, waits }));
            } else {
              break;
            }
          }
          // The same `if` as `if c { n <- v }`, written on one line.
          body.push(AST.implicitReturn(AST.ifExpr(cond, AST.ifBranch({ body: ifBody }), null)));
        }
      } else if (
        (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'LPAREN' || tokens[pos + 1]?.type === 'DOT' || tokens[pos + 1]?.type === 'ELLIPSIS')) ||
        (qualifiedAhead() && tokens[receiverEnd() + 2]?.type === 'LPAREN') ||
        (atClass() && (tokens[pos + 1]?.type === 'LPAREN' || tokens[pos + 1]?.type === 'DOT')) ||
        atBase() ||
        (peek().type === 'HASH_IDENT' && tokens[pos + 1]?.type === 'DOT') ||
        (peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT' && tokens[pos + 2]?.type === 'DOT')
      ) {
        // Standalone function call, dot-call, or self-handler dot-call (side effects)
        const expr = parseExpr();
        pushExprOrBang(body, expr);
      } else if (peek().type === 'KEYWORD' && (peek().value === 'over' || peek().value === 'sub')) {
        // Standalone over: run the per-element body for its side effects. A
        // subscription runs its body on each delivery.
        body.push(AST.exprStatement(parseExpr()));
      } else if (lineHasPrependOp()) {
        // Statement-level >> prepend operator (e.g. `1 >> ns` or `1 >> 2 >> ns`).
        // Lambda overload prepend is handled above via the PIPE guard; everything
        // else is the operator. pushExprOrBang desugars the BinaryExpr('>>') chain
        // into a SetStatement that concats the prepended values onto the target.
        const expr = parseExpr();
        pushExprOrBang(body, expr);
      } else {
        // In braced body, treat unrecognized tokens as implicit returns
        if (braced) {
          // Use parseReplyFields for sigils, paren-wrapped, and multi-field returns
          const t = peek().type;
          if (t === 'SIGIL' || t === 'ELLIPSIS' ||
              (t === 'LPAREN' && !isDestructureStart())) {
            body.push({ ...AST.reply(parseReplyFields(true)), lineValue: true });
          } else {
            // Single expression or comma-separated fields starting with ident/literal
            const expr = parseExpr();
            let typeName = null;
            if (isTypeAttestation()) { typeName = consumeTypeAttestation(); }
            if (peek().type === 'COMMA') {
              // Multi-field: x, :y, alias: z
              const firstField = { positional: true, expr, type: typeName };
              consume(); // COMMA
              const rest = parseReplyFields(true);
              body.push(AST.reply([firstField, ...rest] ));
            } else {
              body.push(AST.implicitReturn(expr, typeName));
            }
          }
        } else {
          // Lineal form: treat sigils, paren-wrapped, and multi-field as implicit returns
          const t = peek().type;
          if (t === 'SIGIL' || t === 'ELLIPSIS' ||
              (t === 'LPAREN' && !isDestructureStart())) {
            body.push({ ...AST.reply(parseReplyFields(true)), lineValue: true });
          } else if (t === 'IDENT' && tokens[pos + 1]?.type === 'COMMA') {
            // Multi-field implicit return starting with positional: x, :y, alias: z
            const expr = parseExpr();
            let typeName = null;
            if (isTypeAttestation()) { typeName = consumeTypeAttestation(); }
            const firstField = { positional: true, expr, type: typeName };
            consume(); // COMMA
            const rest = parseReplyFields(true);
            body.push(AST.reply([firstField, ...rest] ));
          } else if (mapLiteralAhead()) {
            // A Map literal, the body's value: \`@m = { "a" => 1 }\`.
            const expr = parseExpr();
            body.push(AST.implicitReturn(expr, isTypeAttestation() ? consumeTypeAttestation() : null));
          } else {
            throw new Error(`Unexpected token in function body: ${t} '${peek().value || ''}'`);
          }
        }
      }
    }
    oneCellEach(body, starts);
    readonlyParamScopes.pop();
    refVarScopes.pop();
    localScopes.pop();
    return body;
  }

  function parsePublicFunction(constructorBody) {
    take(); // AT
    const opTok = take();
    let op;
    if (opTok.type === 'IDENT' || opTok.type === 'KEYWORD') {
      op = opTok.value;
    } else {
      throw new Error(`Expected op name after '@', got ${shownToken(opTok)}`);
    }
    declCtx = declFor('@' + op);

    // ── Public singleton: @name = actor { body } ────────────────────────────
    // The private-singleton desugar (a hidden class, constructed once into the
    // cell) plus the published cell's getter. The actor is addressed by its
    // label: `@name` in its enclosing actor (`main @name`), not `@C/N`.
    if (tokens[pos]?.type === 'EQUALS' && isSingletonStart(pos + 1) && !scanChain(pos + 1)) {
      take(); // =
      const cls = `${op}_singleton`;
      const nested = parseSingletonMembers(cls, '@' + op);
      const classNode = AST.actor(cls, { params: [], functions: nested.functions, stateVarDecls: nested.stateVarDecls, initBody: nested.initBody, initParams: [], constructorBody: nested.constructorBody, asClauses: nested.asClauses, supertypes: [], overloadMode: 'create' });
      classNode.singletonOf = '@' + op;
      declareLocal('@' + op);
      addRef('@' + op, cls);
      if (constructorBody) constructorBody.push(AST.refDecl('@' + op, cls, AST.functionCallExpr(AST.identifier(cls), [])));
      const getter = AST.functionDecl('@' + op, [], [
        AST.reply([{ type: cls, positional: true, expr: AST.identifier('@' + op) }]),
      ]);
      return [classNode, getter];
    }

    // ── Public live text: @name = "… {{ x }} …", or @name &Text = … ───────
    // A published derived cell (notes/live-text-holes-2026-12-05.md): a function whose
    // value is the live string, so it answers a read and replays to its subscribers.
    {
      const typed = tokens[pos]?.type === 'AMPERSAND_IDENT' && tokens[pos + 1]?.type === 'EQUALS';
      const at = typed ? pos + 2 : pos + 1;
      // It starts with a string, or a name bound to live text (`@loud = @label + "!"`).
      const first = tokens[at];
      const startsLive = first?.type === 'STRING' || first?.type === 'INTERP_STRING'
        || (first?.type === 'IDENT' && liveTextNames.has(first.value))
        || (first?.type === 'AT' && tokens[at + 1]?.type === 'IDENT' && liveTextNames.has('@' + tokens[at + 1].value));
      if ((typed || tokens[pos]?.type === 'EQUALS') && startsLive) {
        const savedPos = pos;
        while (pos < at) take();
        const value = liveJoin(parseExpr(), (n) => liveTextNames.has(n));
        if (value.type === 'Function' && value.liveText && (peek().type === 'NEWLINE' || peek().type === 'EOF' || peek().type === 'RBRACE')) {
          if (typed && tokens[savedPos].value !== 'Text') throw new Error(`'@${op} &${tokens[savedPos].value} = …': a string with a '{{ }}' hole is live text, '&Text'`);
          liveTextNames.add('@' + op);
          return Object.assign(AST.functionDecl('@' + op, [], value.body), { liveText: true });
        }
        if (typed) throw new Error(`'@${op} &${tokens[savedPos].value} = …': a published '&' cell is live text, a string with a '{{ }}' hole`);
        pos = savedPos;
      }
    }

    // ── Public ref cell: @name *Type = expr ─────────────────────────────
    // Desugars to a private refDecl (state slot) plus a synthesized getter
    // (and setter, for base types). Caller receives an array of FunctionDecls.
    const isPublicRef = tokens[pos]?.type === 'STAR' &&
      tokens[pos + 1]?.type === 'IDENT';
    if (isPublicRef) {
      take(); // *
      const typeName = parseType();
      skipNewlines();
      expect('EQUALS');
      skipNewlines();
      const value = parseExpr();
      declareLocal('@' + op);
      addRef('@' + op, typeName);
      if (constructorBody) constructorBody.push(AST.refDecl('@' + op, typeName, value));
      return publicCellAccessors(op, typeName);
    }

    // ── Public constant: @name = <literal|ctor> ─────────────────────────
    // Speculative: if after `=` we see a literal or a call, treat as a
    // constant. Otherwise fall through to handler parsing. The call must
    // construct a type in scope — checked after parsing (resolveLoneNames).
    if (peek().type === 'EQUALS') {
      const savedPos = pos;
      take(); // EQUALS
      skipNewlines();
      const t = peek().type;
      // Exclude `Function(...)` — that's the empty-overload initializer form — and a lone type
      // pattern param (`Point(a, b) -> …`), a function.
      const isCtorCall = t === 'IDENT' && peek().value !== 'Function' && tokens[pos + 1]?.type === 'LPAREN' && !typePatternParamAhead();
      const isLiteral = t === 'NUMBER' || t === 'STRING' || t === 'LBRACKET' ||
        (t === 'KEYWORD' && (peek().value === 'true' || peek().value === 'false'));
      // An overload in parens, `@op = ( … )`: its clauses.
      const isClauseGroup = t === 'LPAREN' && (() => { pos++; try { return clauseGroupAhead() === true; } finally { pos--; } })();
      if (isLiteral || isCtorCall || isClauseGroup) {
        const value = parseExpr();
        // An overload bound to a public name is its clauses (src/clause_lists.js).
        if (value.type === 'Function' && value.clauseList) return clauseDecls('@' + op, value, 'create');
        const inferLitType = (v) => {
          if (!v) return null;
          if (v.type === 'IntLiteral') return 'Integer';
          if (v.type === 'StringLiteral') return 'Text';
          if (v.type === 'InterpolatedString') return 'Text';
          if (v.type === 'BoolLiteral') return 'Boolean';
          if (v.type === 'ListLiteral') return 'List';
          if (v.type === 'DecimalLiteral') return 'Decimal';
          if (v.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier') {
            return v.callee.name;
          }
          return null;
        };
        const typeName = inferLitType(value);
        if (!typeName) {
          throw new Error(`Cannot infer type for public constant '@${op}'`);
        }
        declareLocal('@' + op);
        if (constructorBody) constructorBody.push(AST.assign('@' + op, value, typeName));
        // A type's block reads its constants itself (src/type_namespaces.js).
        if (inTypeBlock) return [];
        const getter = AST.functionDecl('@' + op, [], [
          AST.reply([{ type: typeName, positional: true, expr: AST.identifier('@' + op) }]),
        ]);
        if (value.type === 'FunctionCallExpr') getter.constantCallee = typeName;
        return [getter];
      }
      pos = savedPos;
    }

    let params;
    let overloadMode = 'create';

    // ── Detect overload operator: = or << ──────────────────────────────
    // << can appear on the same line or after newline (lineal). >> is the
    // list prepend operator and no longer participates in function overloads.
    if (peekIsAppend()) {
      consumeOverloadOp();
      overloadMode = 'append';
    }

    // ── Same-line operator: = (create), or already consumed <</>>/nothing ──
    if (overloadMode === 'create' && peek().type === 'EQUALS') {
      take(); // eat the =
      unwrapLoneFunction();

      // ── () or Function(): the empty overload ───────────────────────
      if (emptyOverloadAhead()) {
        takeEmptyOverload();
        return AST.functionDecl('@' + op, [], [], { emptyOverload: true });
      }
      // ── Reject non-function values: @x = "hello", @x = 42, etc. ───
      // Public handlers always expect a function body. Valid openers:
      // LPAREN (params), STAR (constructor), `->`/`{`/`.` (no-arg bodies).
      const _t = peek().type;
      if (isReturnKw()) {
        // `@op = return expr` — `return` is not a value and no function body
        // has been opened here, so it cannot be the RHS of `=`.
        throw new Error(`'return' cannot be the right-hand side of '=' — no function body has been opened. Use '@${op} = () -> expr' or '@${op} = { return expr }'.`);
      }
      if (_t !== 'STAR' && _t !== 'LBRACE' && _t !== 'DOT' && _t !== 'LPAREN' && !typePatternParamAhead() && !scanChain()) {
        throw new Error(`'@${op}' is public — only functions can be public. Use '{', '() ->' or '(params) ->' to define a function body, or remove the '@' for a private value.`);
      }
    } else if (overloadMode !== 'create') {
      // After consuming <<, allow optional newline before the definition
      // (already consumed the operator)
    } else {
      throw new Error(`Unexpected token after '@${op}'. Use '@${op} = (params) -> { body }' or '@${op} = (params) -->'`);
    }

    // ── Parse definition body (shared for all overload modes) ──────────
    // At this point we've consumed the operator (=, <<, >>).
    // Next could be: PIPE (delimited fn), LT (constructor), NEWLINE (lineal), ->, {, .

    // A public class is never a value, so a chain of names composes here.
    const _chain = scanChain();
    if (isDelimitedClassStart() || _chain) {
      // Public constructor: @Name = (params) [->] *{ body } | @Name = [->] *{ body }
      //                     @Name = A ^ B | @Name = C^ | @Name = C ^ *{ body } | … ^ { members }
      const { params: cParams, supertypes, nested, members } = _chain ? parseComposition('@' + op) : { ...parseDelimitedClass('@' + op), members: null };
      const actorNode = { params: cParams, functions: nested.functions, stateVarDecls: nested.stateVarDecls, initBody: nested.initBody, initParams: cParams, constructorBody: nested.constructorBody, asClauses: nested.asClauses, supertypes };
      if (overloadMode !== 'create') {
        if (members) throw new Error(`'@${op}' is an overload clause, which takes no singleton layer`);
        return AST.functionDecl('@' + op, cParams, [], { overloadMode, actorDef: actorNode });
      }
      const classNode = AST.actor('@' + op, { ...actorNode, overloadMode });
      // Its singleton layer: `@C = (params) -> *{ … } ^ { members }`.
      if (members) {
        classNode.membersClass = members.actor.name;
        if (constructorBody) constructorBody.push(AST.assign(members.cell, AST.functionCallExpr(AST.identifier(members.actor.name), []), null));
        return [classNode, members.actor];
      }
      return classNode;
    } else if (typePatternParamAhead()) {
      // A lone type pattern, its one param: `@area = Point(a, b) -> a * b`.
      params = takeBareParams();
    } else if (peek().type === 'LPAREN') {
      // Parens-delimited params: (a: Integer, b: Integer) or (a Integer).
      // After `@name =`, LPAREN unambiguously opens the param list.
      params = parseFunctionParamsParen();
      // Public function params require type annotations (except rest/spread params, and
      // one typed by its default, src/param_defaults.js). A type's functions take what they're
      // given: they're called in this file, or as a message to it.
      for (const p of params) {
        if (p.type == null && !p.rest && !p.typeFromDefault && !inTypeBlock) {
          const pName = p.key ? `${p.key}: ${p.name}` : (p.name || 'param');
          throw new Error(`Public function param '${pName}' requires a type annotation`);
        }
      }
    } else if (peek().type === 'LBRACE' || peek().type === 'DOT') {
      params = []; // no params — body follows directly
    } else {
      throw new Error(`Unexpected token after '@${op} ='. Use '@${op} = (params) -> { body }' or '@${op} = (params) -->'`);
    }

    const parenHeader = tokens[pos - 1]?.type === 'RPAREN';
    const header = params.length || parenHeader ? parseHeaderReturn() : null;
    skipNewlines();
    const once = arrowBeforeBrace(parenHeader || !!header, !!header);
    // Its params are in scope in its body: a \`*\` one is written as a cell is, \`x <- v\`
    // anywhere a write may stand, as a private function's is.
    localScopes.push(new Set());
    refVarScopes.push(new Map());
    readonlyParamScopes.push(new Set());
    for (const p of params) {
      if (p.name) declareLocal(p.name);
      if (p.ref) addRef(p.name);
      if (p.readonly) addReadonlyParam(p.name);
    }
    try {
      if (peek().type === '-->') {
        return withHeaderReturn(AST.functionDecl('@' + op, params, linealMemberBody('@' + op), { overloadMode }), header);
      }
      // Delimited braced body: @op = (params) -> { body }. A declared reply types empty braces.
      if (mapLiteralAhead(pos, !header)) {
        const body = [mapLiteralBody()];
        return withHeaderReturn(AST.functionDecl('@' + op, params, body, { overloadMode }), header);
      }
      if (peek().type === 'LBRACE' && !mapLiteralAhead(pos, !header)) {
        consume(); // {
        const body = parseBody('RBRACE');
        skipNewlines();
        expect('RBRACE');
        return onceBody(withHeaderReturn(AST.functionDecl('@' + op, params, body, { overloadMode }), header), once);
      }

      const body = parseBody();
      return withHeaderReturn(AST.functionDecl('@' + op, params, body, { overloadMode }), header);
    } finally {
      readonlyParamScopes.pop();
      refVarScopes.pop();
      localScopes.pop();
    }
  }

  // parseInitBlock removed — init/$var syntax deprecated

  // `as T = …` at the start of a block entry: the block's clause. After the type, an `=`
  // on the same line or the next decides it; anything else is no clause.
  function asClauseAhead() {
    if (!(peek().type === 'KEYWORD' && peek().value === 'as')) return false;
    let i = pos + 1;
    if (tokens[i]?.type === 'BANG') i++;
    const start = i;
    let depth = 0;
    for (; i < tokens.length; i++) {
      const t = tokens[i].type;
      if (t === 'LBRACKET' || t === 'LPAREN') depth++;
      else if (t === 'RBRACKET' || t === 'RPAREN') depth--;
      else if (depth === 0 && (t === 'NEWLINE' || t === 'BLOCK_SEP' || t === 'EQUALS' || t === 'EOF')) break;
    }
    if (i === start) return false;
    while (tokens[i]?.type === 'NEWLINE') i++;
    return tokens[i]?.type === 'EQUALS';
  }

  function parseAsClause() {
    take(); // 'as'
    let negated = false;
    if (peek().type === 'BANG') {
      take(); // '!'
      negated = true;
    }
    const targetType = parseType();
    if (peek().type !== 'EQUALS') throw new Error(`Expected '=' after 'as ${negated ? '!' : ''}${targetType}'`);
    take(); // '='
    skipNewlines();
    // In a type's block, a function of the type's value: `as T = (text) -> …`.
    if (inTypeBlock) {
      const fn = parseExpr();
      if (fn?.type !== 'Function') throw new Error(`'as ${targetType}' in a type's block is a function of the type's value: write 'as ${targetType} = (v) -> …'`);
      return AST.asClause(targetType, negated, fn);
    }
    // The clause is a function of no params: `as T = () -> expr`.
    expect('LPAREN');
    expect('RPAREN');
    expect('->');
    const expr = parseExpr();
    return AST.asClause(targetType, negated, expr);
  }

  // Whether this body declares `name` further on (`name = …`, or `name` then `=` on
  // the next line). A bare `name(…)` above that can't be the same declaration, which
  // would be a duplicate, so it's a call.
  function declaredLaterInBody(name) {
    let depth = 0;
    for (let i = pos + 1; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type === 'LBRACE' || t.type === 'LPAREN' || t.type === 'LBRACKET') depth++;
      else if (t.type === 'RBRACE' || t.type === 'RPAREN' || t.type === 'RBRACKET') {
        if (--depth < 0) return false;
      } else if (depth === 0 && t.type === 'IDENT' && t.value === name && ['NEWLINE', 'BLOCK_SEP'].includes(tokens[i - 1]?.type)) {
        let j = i + 1;
        while (tokens[j]?.type === 'NEWLINE' || tokens[j]?.type === 'BLOCK_SEP') j++;
        if (tokens[j]?.type === 'EQUALS') return true;
      }
    }
    return false;
  }

  // Whether the parens opening at `open` are followed by a body opener, as in a
  // declaration missing its `=`: `@go(n: Integer) -> :n`. A call never is.
  function opensBodyAfterParens(open) {
    let depth = 0;
    for (let i = open; i < tokens.length; i++) {
      if (tokens[i].type === 'LPAREN') depth++;
      else if (tokens[i].type === 'RPAREN' && --depth === 0) {
        return ['->', 'LBRACE', 'EQUALS'].includes(tokens[i + 1]?.type);
      }
    }
    return false;
  }

  // ── Service constraint parser ──────────────────────────────────────────────
  // Parses `{ @method: (params) -> (returns), ... }`.
  // Returns { '@method': { params: [{name, type}], returns: [{name, type}] } }.
  // Lives at the top of the parse closure so constructor-param helpers below
  // can call it (used for inline `name { @method: ... }` constraints in params).
  // A bind coerced to a shape (\`x = y as { fetch () -> (Text) }\`): a claim, its value \`y\`'s, sent
  // to by the shape (notes/a-send-needs-a-shape-2026-12-29.md).
  function coercedToShape(assign) {
    if (!(peek().type === 'KEYWORD' && peek().value === 'as' && tokens[pos + 1]?.type === 'LBRACE')) return assign;
    take(); // as
    return { ...assign, interface: parseInlineIface() };
  }

  function parseServiceConstraint() {
    expect('LBRACE');
    const constraint = {};
    while (peek().type !== 'RBRACE' && peek().type !== 'EOF') {
      if (peek().type === 'NEWLINE' || peek().type === 'COMMA') { if (peek().type === 'COMMA') expectItemBeforeComma(undefined, 'the list'); consume(); continue; }
      // An entry is named: `@name` or `name`, a keyword among them (`@set`).
      const entryName = () => {
        if (peek().type !== 'IDENT' && peek().type !== 'KEYWORD') throw new Error(`Expected a name for the entry, got ${shownToken(peek())}`);
        return take().value;
      };
      let methodName;
      if (peek().type === 'AT') {
        take();
        methodName = '@' + entryName();
      } else {
        methodName = entryName();
      }
      expect('LPAREN');
      const params = [];
      const listOpen = pos;
      const items = listItems(listOpen, 'params');
      while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
        if (items.take()) continue;
        expectListSeparator(listOpen, 'params');
          const pName = expect('IDENT').value;
        let pType = null;
        if (peek().type === 'COLON') {
          take();
          if (peek().type === 'IDENT') pType = take().value;
        } else if (peek().type === 'IDENT') {
          // positional `name Type`
          pType = take().value;
        }
        params.push({ name: pName, type: pType });
      }
      expect('RPAREN');
      let returns = null;
      // `[->] (returns)` or `[->] .` (silent); the arrow is optional.
      if (peek().type === '->' && peek().value === '->') take();
      if (peek().type === 'DOT') {
        take();
      } else if (peek().type === 'LPAREN') {
        expect('LPAREN');
        returns = [];
        const listOpen = pos;
        const items = listItems(listOpen, 'returns');
        while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
          if (items.take()) continue;
          expectListSeparator(listOpen, 'returns');
          const rName = expect('IDENT').value;
          let rType = null;
          if (peek().type === 'COLON') {
            take();
            if (peek().type === 'IDENT') rType = take().value;
          } else if (peek().type === 'IDENT') {
            rType = take().value;
          }
          returns.push({ name: rName, type: rType });
        }
        expect('RPAREN');
      }
      if (!['NEWLINE', 'COMMA', 'RBRACE'].includes(peek().type)) throw new Error(`Unexpected ${shownToken(peek())} after '${methodName}' in an interface`);
      constraint[methodName] = { params, returns };
    }
    expect('RBRACE');
    return constraint;
  }

  // ── Constructor `(params) -> *{...}` form helpers ─────────────────────────────
  // Parse a constructor's `(params)`; caller has consumed `(`. Consumes through `)`.
  // A constructor's params are a function's, and a param may also be an
  // actor reference given its interface: `name { @method: … }`.
  function parseConstructorParenParams() {
    const cParams = [];
    const items = listItems(pos, 'params');
    skipNewlines();
    let separated = true;
    while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
      if (items.take()) { separated = true; continue; }
      if (!separated) {
        throw new Error(`Expected ',' or a newline between params, got ${shownToken(peek())}`);
      }
      separated = false;
      if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'LBRACE') {
        const name = take().value;
        const constraint = parseServiceConstraint();
        cParams.push({ name, type: 'Anything', positional: true, ref: true, constraint });
        continue;
      }
      const p = parseOneParam();
      if (!p) break;
      cParams.push(p);
    }
    skipNewlines();
    expect('RPAREN');
    return cParams;
  }

  // The body after a constructor's \`->\` or a no-param \`*\`: \`{ … }\`. An empty one is legal.
  function parseConstructorBody(op) {
    if (peek().type !== 'LBRACE') throw new Error(`Expected '{' for the body of '${op}', got ${shownToken(peek())}`);
    take();
    const nested = parseActorBody(() => peek().type === 'RBRACE');
    skipNewlines();
    expect('RBRACE');
    hoistNested(nested, op);
    return nested;
  }

  // A header's return type, after the params and before \`{\` or \`->\`: \`(t Text) : Text { … }\`,
  // \`() : self\` for the receiver (notes/return-types-in-the-header-2026-11-25.md). After a
  // param list's \`)\` a \`:\` has no other meaning.
  let inHeaderReturn = false;
  // Where the last header return ended: a lineal body's \`->\` may follow it (parseBody).
  let headerReturnEnd = -1;
  function parseHeaderReturn() {
    if (peek().type !== 'COLON') return null;
    take(); // :
    if (peek().type === 'KEYWORD' && peek().value === 'self') { take(); headerReturnEnd = pos; return { self: true }; }
    const outer = inHeaderReturn;
    inHeaderReturn = true;
    // Only the type's own top level: a paren group inside it parses as anywhere.
    try { const type = parseType(); headerReturnEnd = pos; return { type }; } finally { inHeaderReturn = outer; }
  }
  // The declared return on a function node: \`declaredReturn\` (encoded with the file's types)
  // or \`returnsSelf\`.
  function withHeaderReturn(node, header) {
    if (!header) return node;
    if (header.self) node.returnsSelf = true;
    else node.declaredReturn = header.type;
    return node;
  }

  // The arrow before a braced body: after a param group, a body follows \`->\` (\`(x) -> { … }\`);
  // with no params it opens at its \`{\`.
  // ── Lineal bodies ───────────────────────────────────────────────────────
  // \`-->\` opens a body that runs to its closer, \`end\` and the binding's name as it's bound, or
  // to the end of the file, which closes every one still open: \`end parse\` for \`parse\`,
  // \`end #helper\` for \`#helper\`, \`end @get\` for \`@get\`, or the name in parens, \`end(get)\`.
  // Inner bodies close first.
  let bindingAt = null; // { name, pos }: the binding whose value starts at token \`pos\`
  const linealOpen = [];
  // The name a value starting here is bound to, or null.
  function boundHere() { return bindingAt && bindingAt.pos === pos ? bindingAt.name : null; }
  // The name a closer at token \`i\` closes, and its length in tokens; null if none. The name
  // follows \`end\` after a space, or in parens: \`end#x\`, written together, is no closer.
  function closerAt(i = pos) {
    if (tokens[i]?.type !== 'KEYWORD' || tokens[i].value !== 'end') return null;
    const name = (k) => {
      const a = tokens[k], b = tokens[k + 1];
      if (a?.type === 'IDENT' || (a?.type === 'KEYWORD' && a.value !== 'end')) return { label: a.value, length: 1 };
      if (a?.type === 'HASH_IDENT') return { label: '#' + a.value, length: 1 };
      if (a?.type === 'AT' && (b?.type === 'IDENT' || b?.type === 'KEYWORD')) return { label: '@' + b.value, length: 2 };
      return null;
    };
    const next = tokens[i + 1];
    if (next?.type === 'LPAREN') {
      const n = name(i + 2);
      return n && tokens[i + 2 + n.length]?.type === 'RPAREN' ? { label: n.label, length: n.length + 3 } : null;
    }
    // On the same line, and not against it.
    if (!next || next.line !== tokens[i].line || next.start === tokens[i].start + 3) return null;
    const n = name(i + 1);
    return n ? { label: n.label, length: n.length + 1 } : null;
  }
  // A closer starts its line (\`;\` is a line break).
  const atLinealEnd = () => peek().type === 'EOF' || (!!closerAt() && (pos === 0 || ['NEWLINE', 'BLOCK_SEP', 'SEMICOLON'].includes(tokens[pos - 1]?.type)));
  // A silent name's closer leaves its dot off: \`end log\` closes \`log.\`.
  const closes = (label, name) => label === name || label === name.replace(/\.$/, '');
  // Opens a lineal body for \`name\`: \`-->\` taken, \`name\` on the stack until closeLineal.
  function openLineal(name) {
    if (!name) throw new Error(`A lineal body ('-->') is closed by its binding's name, so it needs one: 'f = (x) -->', then 'end f'`);
    if (peek().type !== '-->') throw new Error(`Expected '-->', got ${shownToken(peek())}`);
    take(); // -->
    linealBodyOnNextLine();
    linealOpen.push(name);
  }
  // A lineal body starts on the line after its \`-->\`.
  function linealBodyOnNextLine() {
    if (!['NEWLINE', 'BLOCK_SEP', 'EOF'].includes(peek().type)) throw new Error(`A lineal body starts on the line after its '-->', got ${shownToken(peek())}`);
  }
  function closeLineal(name) {
    linealOpen.pop();
    skipBlanks();
    if (peek().type === 'EOF') return;
    const c = closerAt();
    if (!c || !atLinealEnd()) throw new Error(`Expected '${closerText(name)}' on a line of its own to close '${name}', got ${shownToken(peek())}`);
    if (!closes(c.label, name)) {
      if (linealOpen.some(n => closes(c.label, n))) throw new Error(`'${closerText(c.label)}' closes '${c.label}' while '${name}' is open: close '${name}' first, with '${closerText(name)}'`);
      throw new Error(`'end ${c.label}' doesn't close '${name}': write '${closerText(name)}'`);
    }
    for (let k = 0; k < c.length; k++) take();
  }
  // A closer as written for a name: \`end @get\`, \`end #helper\`, \`end parse\` (a silent name's
  // without its dot).
  const closerText = (name) => `end ${name.replace(/\.$/, '')}`;

  // A class's lineal body: \`-->\`, its members, and its closer.
  // \`name\` is the binding its closer names; \`cls\` the class its members go to (a singleton's
  // hidden one), \`name\` by default.
  function linealClassBody(name, cls = name) {
    openLineal(name);
    const nested = parseActorBody(() => atLinealEnd());
    closeLineal(name);
    hoistNested(nested, cls);
    return nested;
  }

  // A member's lineal body: \`-->\`, its statements, and its closer.
  function linealMemberBody(name) {
    openLineal(name);
    const body = parseBody(null, { lineal: true });
    closeLineal(name);
    return body;
  }

  // A token where a body's arrow belongs, as an error shows it: a brace as written.
  const shownBody = (t) => (t?.type === 'LBRACE' ? "'{'" : shownToken(t));
  // True for `-> once {`: the body's reads go out plain, whoever asked (onceBody).
  // \`typed\`: a reply declared in the header, which types empty braces as its Map.
  function arrowBeforeBrace(params, typed = false) {
    if (peek().type === '->' && tokens[pos + 1]?.type === 'LBRACE' && !mapLiteralAhead(pos + 1, !typed)) { take(); return false; }
    if (peek().type === '->' && tokens[pos + 1]?.type === 'KEYWORD' && tokens[pos + 1].value === 'once' && tokens[pos + 2]?.type === 'LBRACE') { take(); take(); return true; }
    // After params, a body follows its arrow and nothing else: not a brace, not the next lines.
    if (params && peek().type !== '->' && peek().type !== '-->') throw new Error(`Expected '->' or '-->' after the params, got ${shownBody(peek())}`);
    return false;
  }
  // A function declared `-> once { … }`: its reads go out as plain reads, and a `$sub` or
  // `$sub.` to it is unhandled (notes/reactive-reads-2026-12-04.md).
  const onceBody = (decl, once) => (once ? Object.assign(decl, { once: true }) : decl);

  // `actor { … }`, `*{ … }` or `actor -> statement` at token index `i`: an actor literal
  // (define and instantiate). `actor` is a keyword only there.
  function isSingletonStart(i = pos) { return (isActorKw(tokens[i]) && ['LBRACE', '->', '-->'].includes(tokens[i + 1]?.type)) || (tokens[i]?.type === 'STAR' && tokens[i + 1]?.type === 'LBRACE'); }


  // The members of an inline singleton: \`actor { … }\` (\`*{ … }\`), \`actor -> statement\` (one statement, to
  // the end of its line), or lineal, \`actor -->\` (\`^ -->\` as a class's layer), to the closer of
  // \`name\`, its binding. \`cls\` is its hidden class.
  function parseSingletonMembers(cls, name) {
    if (peek().type === '-->') return linealClassBody(name, cls);
    take(); // actor
    if (peek().type === 'LBRACE') return parseConstructorBody(cls);
    if (peek().type === '-->') return linealClassBody(name, cls);
    take(); // ->
    if (['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE'].includes(peek().type)) {
      throw new Error(`'actor ->' takes a statement on the same line — or write 'actor { … }'`);
    }
    const savedLineEnd = stopAtLineEnd;
    stopAtLineEnd = actorBodyDepth + 1;
    const nested = parseActorBody(() => false);
    stopAtLineEnd = savedLineEnd;
    hoistNested(nested, cls);
    return nested;
  }

  // A class's singleton layer, `^ { … }` (or an `actor { … }` head): a singleton
  // the class's actors reach through its published interface (`C.count`), not by
  // closing over it. Its actor is kept in the declaring actor's cell `C__class`.
  function parseTrailingMembers(className) {
    // A class named `C!` (it writes while constructing) is `C`; the `!` isn't part of
    // the hidden names.
    const base = className.replace(/^[@#]/, '').replace(/[!.]$/, '');
    const cls = `${base}_singleton`;
    const nested = peek().type === 'LBRACE' ? parseConstructorBody(cls) : parseSingletonMembers(cls, className);
    const actor = AST.actor(cls, { params: [], functions: nested.functions, stateVarDecls: nested.stateVarDecls, initBody: nested.initBody, initParams: [], constructorBody: nested.constructorBody, asClauses: nested.asClauses, supertypes: [], overloadMode: 'create' });
    actor.singletonOf = `${base}__class`;
    actor.membersOf = className;
    return { actor, cell: `${base}__class` };
  }

  // An actor literal's head at token `i`: `*{` or `actor {`. The index of its `{`, or -1.
  const actorLiteralAt = (i) => ((tokens[i]?.type === 'STAR' || isActorKw(tokens[i])) && tokens[i + 1]?.type === 'LBRACE' ? i + 1 : -1);
  // A constructor at token `i`: a function answering a new actor
  // (notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md). `(params) -> *{ … }`,
  // `(params) -> actor { … }`, or a block body whose value is one, `(params) -> { …; *{ … } }`.
  // `{ kind: 'direct' | 'block', end }`, `end` past its body; null for anything else.
  function constructorFnAt(i) {
    if (tokens[i]?.type !== 'LPAREN') return null;
    let j = closeOfParams(i);
    if (j === -1) return null;
    j++;
    // A second group binds fields of its `$new`: `(x)(:fr) -> *{ … }`.
    if (tokens[j]?.type === 'LPAREN') {
      const close = closeOfParams(j);
      if (close !== -1 && tokens[close + 1]?.type === '->') j = close + 1;
    }
    // Its arrow left out, `(n Integer) *{ … }`: parsed as one, to say so.
    if (tokens[j]?.type !== '->') {
      const bare = actorLiteralAt(j);
      return bare === -1 ? null : { kind: 'direct', end: braceGroupEnd(bare), noArrow: true };
    }
    j++;
    const lit = actorLiteralAt(j);
    if (lit !== -1) { const end = braceGroupEnd(lit); return end < 0 ? null : { kind: 'direct', end }; }
    if (tokens[j]?.type !== 'LBRACE') return null;
    const end = braceGroupEnd(j);
    if (end < 0) return null;
    return literalTailAt(j, end - 1) === -1 ? null : { kind: 'block', end };
  }
  // In the block whose braces are at `open` and `close`, the start of its last statement when
  // that's an actor literal, or -1.
  function literalTailAt(open, close) {
    let k = close - 1;
    while (k > open && ['NEWLINE', 'BLOCK_SEP', 'SEMICOLON'].includes(tokens[k].type)) k--;
    if (tokens[k]?.type !== 'RBRACE') return -1;
    // Back to the literal's `{`.
    let depth = 0;
    for (; k > open; k--) {
      if (tokens[k].type === 'RBRACE') depth++;
      else if (tokens[k].type === 'LBRACE' && --depth === 0) break;
    }
    const head = k - 1;
    if (head <= open || actorLiteralAt(head) !== k) return -1;
    return head - 1 === open || ['NEWLINE', 'BLOCK_SEP', 'SEMICOLON'].includes(tokens[head - 1].type) ? head : -1;
  }

  // A class's header at token index `i`: a constructor function (constructorFnAt), or the
  // lineal `*(params) -->`. After `=`, `^` or `<<`, a `*` can't be multiplication.
  function isDelimitedClassStart(i = pos) {
    if (constructorFnAt(i)) return true;
    if (tokens[i]?.type !== 'STAR' || tokens[i + 1]?.type !== 'LPAREN') return false;
    let j = i + 1;
    let depth = 0;
    for (; j < tokens.length; j++) {
      const t = tokens[j].type;
      if (t === 'LPAREN') depth++;
      else if (t === 'RPAREN' && --depth === 0) { j++; break; }
      else if (t === 'EOF') return false;
    }
    // A second group binds fields of its \`$new\`: \`*(x)(:fr) -> { … }\`.
    if (tokens[j]?.type === 'LPAREN') {
      const close = closeOfParams(j);
      if (close !== -1 && ['LBRACE', '->', '-->'].includes(tokens[close + 1]?.type)) j = close + 1;
    }
    return tokens[j]?.type === '-->' || (tokens[j]?.type === 'NEWLINE' && tokens[j + 1]?.type === '-->');
  }

  // Parse a class's header (see isDelimitedClassStart).
  function parseDelimitedClass(op) {
    if (peek().type === 'LPAREN') return parseConstructorFn(op);
    expect('STAR');
    expect('LPAREN');
    const params = parseConstructorParenParams();
    // Its \`$new\`'s fields (notes/receiving-from-2026-11-30.md), carried on the list to
    // the class (AST.actor).
    if (requestGroupAhead()) Object.defineProperty(params, 'requestFields', { value: parseRequestFields(params), configurable: true, enumerable: false });
    // Lineal: \`-->\` (which may start the next line) and the members to the class's closer.
    if (peek().type === 'NEWLINE' && tokens[pos + 1]?.type === '-->') skipNewlines();
    return { params, supertypes: [], nested: linealClassBody(op) };
  }

  // The arrow after a constructor's params, before its actor.
  function expectBodyArrow() {
    if (peek().type !== '->') throw new Error(`Expected '->' or '-->' after the params, got ${shownBody(peek())}`);
    take();
  }
  // A constructor written as a function (constructorFnAt): its params, and its actor's members.
  // A block body's statements before its literal run as the actor's construction, so the
  // literal reads them as it reads the params.
  function parseConstructorFn(op) {
    const shape = constructorFnAt(pos);
    expect('LPAREN');
    const params = parseConstructorParenParams();
    if (requestGroupAhead()) Object.defineProperty(params, 'requestFields', { value: parseRequestFields(params), configurable: true, enumerable: false });
    expectBodyArrow();
    if (shape.kind === 'direct') {
      take(); // * or actor
      return { params, supertypes: [], nested: parseConstructorBody(op) };
    }
    const close = shape.end - 1;
    const tail = literalTailAt(pos, close);
    take(); // {
    const setup = parseActorBody(() => pos === tail);
    take(); // * or actor
    take(); // {
    const lit = parseActorBody(() => peek().type === 'RBRACE');
    skipNewlines();
    expect('RBRACE');
    skipNewlines();
    expect('RBRACE');
    const nested = {};
    for (const k of new Set([...Object.keys(setup), ...Object.keys(lit)])) {
      nested[k] = Array.isArray(setup[k]) || Array.isArray(lit[k]) ? [...(setup[k] || []), ...(lit[k] || [])] : (lit[k] ?? setup[k]);
    }
    hoistNested(nested, op);
    return { params, supertypes: [], nested };
  }

  function parseActorBody(isEnd) {
    actorBodyDepth++;
    try { return parseActorBodyIn(isEnd); } finally { actorBodyDepth--; }
  }

  function parseActorBodyIn(isEnd) {
    const functions = [];
    const nestedActors = [];
    const ownTypes = [];
    const asClauses = [];
    const constructorBody = [];
    const actorStarts = [];
    // A value in a constructor block is an expression statement: the block has no
    // tail value.
    const pushValueStatement = () => {
      constructorBody.push(AST.exprStatement(parseExpr()));
    };
    const outerDecl = declCtx;
    refVarScopes.push(new Map()); // actor-level ref scope
    const untrackedDecls = new Set();
    const lineBodyStart = pos;
    const endsAtLine = stopAtLineEnd === actorBodyDepth;
    // The file's own body, when the file is a singleton: `new =` here makes it a class.
    const isFileTop = actorBodyDepth === 1 && fileKind !== 'factory';
    let last = -1;
    // In a type's block, `set name = …`: the entry read after `set` is the put of `name`.
    let putAt = null;
    let putFrom = -1;
    // In a type's block, `[k K] = (c) -> …`: the entry `[]`, its key params after the
    // value's (notes/bracket-access-2026-11-30.md).
    // In an actor's body, `@[k Text] = { … }` and `set @[k Text] = (v V) -> { … }`: the
    // handler of its entries, `c:[k]`, under the compiler's name `@at__` (`@set_at__!`),
    // its key params first. An actor's entries are public, so `[k]` and `#[k]` are refused.
    let keyAt = null;
    let keyParams = null;
    let keyName = null;
    const markKey = () => {
      if (keyAt === null || functions.length === keyAt) return;
      const f = functions[keyAt];
      if (functions.length !== keyAt + 1 || f?.name !== keyName) {
        throw new Error(keyName === '[]' ? `'[…]' in a type's block is a function: '[k Key] = (v) -> …'` : `'[…]' in an actor is a handler: '@[k Text] = { … }'`);
      }
      const ps = f.params || [];
      if (keyName === '[]') {
        if (ps.length < 1) throw new Error(`'[${keyParams.map(q => q.name).join(', ')}]' in a type's block takes the type's value in its parens: '[…] = (v) -> …'`);
        f.params = [ps[0], ...keyParams, ...ps.slice(1)];
      } else f.params = [...keyParams, ...ps];
      keyAt = null;
    };
    // Where an actor's entry handler starts: { at: the '[', sigil, put }, else null. A
    // bare `[k K] = …` is one when a function follows (else a list destructure).
    const actorKeyAhead = () => {
      if (inTypeBlock || actorBodyDepth < 1) return null;
      const t0 = peek().type;
      if (t0 === 'KEYWORD' && peek().value === 'set' && tokens[pos + 1]?.type === 'AT' && tokens[pos + 2]?.type === 'LBRACKET') return { at: pos + 2, sigil: '@', put: true };
      if (t0 === 'KEYWORD' && peek().value === 'set' && tokens[pos + 1]?.type === 'HASH' && tokens[pos + 2]?.type === 'LBRACKET') return { at: pos + 2, sigil: '#', put: true };
      if (t0 === 'KEYWORD' && peek().value === 'set' && tokens[pos + 1]?.type === 'LBRACKET') return { at: pos + 1, sigil: '', put: true };
      if ((t0 === 'AT' || t0 === 'HASH') && tokens[pos + 1]?.type === 'LBRACKET') return { at: pos + 1, sigil: t0 === 'AT' ? '@' : '#', put: false };
      if (t0 !== 'LBRACKET') return null;
      let k = pos;
      let depth = 0;
      for (; k < tokens.length; k++) {
        if (tokens[k].type === 'LBRACKET') depth++;
        else if (tokens[k].type === 'RBRACKET' && --depth === 0) break;
        else if (tokens[k].type === 'NEWLINE' || tokens[k].type === 'EOF') return null;
      }
      if (tokens[k + 1]?.type !== 'EQUALS') return null;
      const v = tokens[k + 2];
      if (v?.type === 'LBRACE') return { at: pos, sigil: '', put: false };
      if (v?.type !== 'LPAREN') return null;
      let j = k + 2;
      depth = 0;
      for (; j < tokens.length; j++) {
        if (tokens[j].type === 'LPAREN') depth++;
        else if (tokens[j].type === 'RPAREN' && --depth === 0) break;
      }
      return ['->', '-->', 'LBRACE'].includes(tokens[j + 1]?.type) ? { at: pos, sigil: '', put: false } : null;
    };
    const markPut = () => {
      if (putAt === null || functions.length === putAt && pos === putFrom) return;
      const f = functions[putAt];
      if (functions.length !== putAt + 1 || typeof f?.name !== 'string') throw new Error(`'set' in a type's block is a function: 'set name = (v, …) -> …'`);
      f.put = true;
      putAt = null;
    };
    while (peek().type !== 'EOF') {
      expectStatementEnd(last, () => isEnd() || peek().type === 'DOT' || (peek().type === 'KEYWORD' && peek().value === 'end'));
      last = pos;
      markKey();
      markPut();
      declCtx = null;
      if (endsAtLine && pos > lineBodyStart) {
        // The one statement is read. Leave its line break to the enclosing body.
        if (tokens[pos - 1]?.type === 'NEWLINE' || tokens[pos - 1]?.type === 'BLOCK_SEP') pos--;
        break;
      }
      skipBlanks();
      if (peek().type === 'EOF' || isEnd()) break;
      actorStarts.push([constructorBody.length, peek().line]);
      // A destructure binds each name as a cell, as \`a = f()\` does (made so below).
      // A core type's functions (\`map, filter = List\`) and an actor's entry (\`[k] = …\`) are their own.
      // `@a, b = …` in a type's block: a destructure whose `@` names are public. The `@`s are
      // lifted off and the names kept (src/type_namespaces.js).
      const published = inTypeBlock ? publishedDestructure() : null;
      if (!coreDestructureAhead() && !actorKeyAhead() && isDestructureStart()) {
        const stmt = peek().type === 'LBRACKET' ? parseListDestructureAssign() : parseDestructureAssign();
        if (published) stmt.published = published;
        for (const q of stmt.pattern ?? [stmt]) {
          if (!q.cell) continue;
          if (q.name.startsWith('#')) throw new Error(`'${q.shown}' doesn't parse at an actor's level, on a line of its own or in a destructure`);
          if (q.name.startsWith('@')) functions.push(...publicCellAccessors(q.name.slice(1), q.type));
        }
        constructorBody.push(stmt);
        continue;
      }
      // `@update = (v T, …) -> …` in a type's block: an entry like any, named `update`, which
      // the update operator (`<|`) on a cell of the type calls (src/type_namespaces.js).
      if (inTypeBlock) {
        const at = ['AT', 'HASH'].includes(peek().type) ? pos + 1 : pos;
        if (tokens[at]?.type === 'KEYWORD' && tokens[at].value === 'update' && tokens[at + 1]?.type === 'EQUALS') tokens[at] = { ...tokens[at], type: 'IDENT' };
      }
      // `@[k K] = …` / `set @[k K] = …`: the brackets read as the entry's name, `[]`. A bare
      // `[` is a destructure.
      const keyFrom = inTypeBlock && peek().type === 'AT' && tokens[pos + 1]?.type === 'LBRACKET' ? pos + 1
        : inTypeBlock && peek().type === 'KEYWORD' && peek().value === 'set' && tokens[pos + 1]?.type === 'AT' && tokens[pos + 2]?.type === 'LBRACKET' ? pos + 2 : -1;
      const actorKey = keyFrom < 0 ? actorKeyAhead() : null;
      if (actorKey) {
        // An actor's entries are public: inside, it reaches them as `self[k]`
        // (notes/actor-entries-are-public-only-2026-12-01.md).
        if (actorKey.sigil !== '@') {
          const shown = `${actorKey.put ? 'set ' : ''}${actorKey.sigil}[key]`;
          throw new Error(`'${shown}': an actor's entry is public: declare it '${actorKey.put ? 'set ' : ''}@[key]'`);
        }
        while (pos <= actorKey.at) take(); // `set`, the sigil, `[`
        const ks = [];
        while (peek().type !== 'RBRACKET') {
          if (ks.length) expect('COMMA');
          const q = parseOneParam();
          if (!q) throw new Error(`Expected a key param in '[…]', got ${shownToken(peek())}`);
          ks.push(q);
        }
        if (ks.length !== 1) throw new Error(`'[…]' in an actor takes one key`);
        if (ks[0].type !== 'Text') throw new Error(`'[${ks[0].name} ${ks[0].type ?? '…'}]': an actor's entry is named by its token, so its key is Text`);
        const name = actorKey.put ? 'set_at__!' : 'at__';
        // The handler's name, read in place of the brackets: `@at__`, `@set_at__!`.
        const close = take(); // ]
        const tok = (type, value) => ({ type, value, line: close.line });
        spliceTokens(pos, [tok('AT', '@'), tok('IDENT', name)]);
        keyAt = functions.length;
        keyParams = ks;
        keyName = `${actorKey.sigil}${name}`;
        last = -1;
        continue;
      }
      if (keyFrom >= 0) {
        const isPut = peek().type === 'KEYWORD';
        if (isPut) take(); // 'set'
        take(); // @
        take(); // [
        const ks = [];
        while (peek().type !== 'RBRACKET') {
          if (ks.length) expect('COMMA');
          const q = parseOneParam();
          if (!q) throw new Error(`Expected a key param in '[…]', got ${shownToken(peek())}`);
          ks.push(q);
        }
        if (ks.length !== 1) throw new Error(`'@[…]' in a type's block takes one key`);
        tokens[pos] = { ...tokens[pos], type: 'IDENT', value: '[]' };
        if (tokens[pos + 1]?.type !== 'EQUALS' && !(tokens[pos + 1]?.type === 'LT' && tokens[pos + 2]?.type === 'LT')) throw new Error(`Expected '=' after '[${ks[0].name}]', got ${shownToken(tokens[pos + 1])}`);
        keyAt = functions.length;
        keyParams = ks;
        keyName = '[]';
        if (isPut) { putAt = functions.length; putFrom = pos; }
        last = -1;
        continue;
      }
      // `set @name = …` (or `set name`, `set #name`): the put of the view `name`.
      const viewAt = ['AT', 'HASH'].includes(tokens[pos + 1]?.type) ? pos + 2 : pos + 1;
      if (inTypeBlock && peek().type === 'KEYWORD' && peek().value === 'set' && tokens[viewAt]?.type === 'IDENT' && tokens[viewAt + 1]?.type === 'EQUALS') {
        take(); // 'set'
        putAt = functions.length;
        putFrom = pos;
        last = -1;
        continue;
      }
      // An actor literal standing alone: the whole file if it opens the file, else
      // it needs a name.
      if (isSingletonStart()) {
        throw new Error(actorBodyDepth === 1 ? WHOLE_FILE_ACTOR_MSG : `An inline singleton is named: 'name = actor { … }'`);
      }
      // `use` declares the file's DI: hoisted into its manifest, so it may come anywhere
      // in the file actor's own scope.
      if (peek().type === 'KEYWORD' && peek().value === 'use' && isUseStatementAt(pos)) {
        // In a class body or a nested actor, it binds that scope (src/validate.js).
        if (actorBodyDepth > 1) constructorBody.push(...parseInnerUse());
        else constructorBody.push(...parseUse());
        continue;
      }
      // `new = (params) -> *{ … }` in a singleton makes it a class; `new` is reserved
      // for that (src/singleton_classes.js).
      if (peek().type === 'KEYWORD' && peek().value === 'new') {
        let k = pos + 1;
        while (tokens[k]?.type === 'NEWLINE') k++;
        if (tokens[k]?.type !== 'EQUALS') throw new Error(NEW_RESERVED_MSG);
        tokens[pos] = { ...tokens[pos], type: 'IDENT' };
      }
      // `untracked` marks the declaration that follows: its writes don't count.
      if (peek().type === 'KEYWORD' && peek().value === 'untracked') {
        take();
        last = pos; // a prefix: the declaration it marks is the statement
        if (peek().type === 'HASH_IDENT') {
          untrackedDecls.add('#' + peek().value);
          continue;
        }
        const sigil = tokens[pos]?.type === 'AT' ? '@' : '';
        const nameTok = sigil ? tokens[pos + 1] : tokens[pos];
        if (nameTok?.type !== 'IDENT') throw new Error("'untracked' must come before a declaration");
        untrackedDecls.add(sigil + nameTok.value);
        continue;
      }
      // A constructor block returns no value: a bare `return` ends construction there
      // (src/init_exits.js), and `return` takes no operand.
      if (isReturnKw()) {
        take(); // return
        if (!['NEWLINE', 'BLOCK_SEP', 'RBRACE', 'EOF', 'DOT'].includes(peek().type)) {
          throw new Error("A constructor block returns no value: 'return' here stands alone");
        }
        constructorBody.push(AST.returnNode([]));
        continue;
      }
      if (coreDestructureAhead()) {
        bindCoreFunctions();
        continue;
      }
      if (isTermKw()) {
        const decl = parseTypeDecl();
        types.push(decl);
        ownTypes.push(decl);
        continue;
      }
      if (peek().type === 'DCOLON') throw new Error(`Unexpected '::'`);
      if (asClauseAhead()) {
        asClauses.push(parseAsClause());
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'STAR' && tokens[pos + 2]?.type === 'IDENT') {
        // A cell: name *Type [= value], wherever it stands among the functions
        const name = take().value;
        take(); // *
        const typeName = parseType();
        // Register the class-level ref WITH its type so handler bodies parsed
        // later can dispatch methods correctly (e.g., news.append!(t) → list).
        addRef(name, typeName);
        if (peek().type === 'EQUALS') {
          take();
          const value = parseExpr();
          if (isTypeAttestation()) {
            const rhsType = consumeTypeAttestation();
            if (rhsType !== typeName) throw new Error(`Conflicting type declarations for '${name}': '${typeName}' vs '${rhsType}'`);
            value.attestedAs = rhsType;
          }
          constructorBody.push(AST.refDecl(name, typeName, value));
        } else {
          constructorBody.push(AST.refDecl(name, typeName, null));
        }
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'EQUALS' && tokens[pos + 2]?.type === 'STAR' && tokens[pos + 3]?.type === 'IDENT' && functions.length === 0) {
        // Service block: name = *TypeName(args) — ref constructor form
        const name = take().value;
        take(); // =
        take(); // *
        const typeName = parseType();
        addRef(name);
        // `v = *T(…)` is `v *T = T(…)`: the cell has its type.
        constructorBody.push(AST.refDecl(name, typeName, parseCellConstruction(typeName)));
      } else if (!inTypeBlock && peek().type === 'KEYWORD' && peek().value === 'set') {
        // set = (val) -> { ... } — syntactic sugar for the <- handler
        take(); // 'set'
        declCtx = { name: 'set', builtin: true };
        let params;
        if (peek().type === 'EQUALS') {
          take(); // =
          if (peek().type === 'LPAREN' && isParenFunctionStart(undefined, true)) {
            params = parseFunctionParamsParen();
          } else {
            params = [];
          }
        } else {
          throw new Error(`Unexpected token after 'set'. Use 'set = (params) -> { body }' or 'set = (params) -->'`);
        }
        const setParenHeader = tokens[pos - 1]?.type === 'RPAREN';
        skipNewlines();
        arrowBeforeBrace(setParenHeader);
        let body;
        if (peek().type === '-->') {
          body = linealMemberBody('set');
        } else if (peek().type === 'LBRACE') {
          take();
          body = parseBody('RBRACE');
          skipNewlines();
          expect('RBRACE');
        } else {
          // New form `set = (params) -> stmt` — consume the arrow when it
          // precedes a non-reply statement, so parseBody sees the statement.
          if (peek().type === '->' && tokens[pos + 1]?.type === 'IDENT' &&
              (tokens[pos + 2]?.type === 'SET' || tokens[pos + 2]?.type === 'UPDATE')) {
            take(); // ->
            endArrowStatementAtLine();
          }
          body = parseBody();
        }
        functions.push(AST.functionDecl('set', params, body));
      } else if (peek().type === 'KEYWORD' && peek().value === 'update') {
        // update = (val) -> { ... } — syntactic sugar for the <| handler
        take(); // 'update'
        declCtx = { name: 'update', builtin: true };
        let params;
        if (peek().type === 'EQUALS') {
          take(); // =
          if (peek().type === 'LPAREN' && isParenFunctionStart(undefined, true)) {
            params = parseFunctionParamsParen();
          } else {
            params = [];
          }
        } else {
          throw new Error(`Unexpected token after 'update'. Use 'update = (params) -> { body }' or 'update = (params) -->'`);
        }
        // New form `update = (params) -> stmt` — consume the arrow when it
        // precedes a non-reply statement, so parseBody sees the statement.
        if (peek().type === '->' && tokens[pos + 1]?.type === 'IDENT' &&
            (tokens[pos + 2]?.type === 'SET' || tokens[pos + 2]?.type === 'UPDATE')) {
          take(); // ->
          endArrowStatementAtLine();
        }
        let body;
        if (peek().type === '-->') body = linealMemberBody('update');
        else if (tokens[pos - 1]?.type === 'RPAREN' && peek().type === 'LBRACE') throw new Error(`Expected '->' or '-->' after the params, got '{'`);
        else body = parseBody();
        functions.push(AST.functionDecl('update', params, body));
      } else if (fieldSetAhead()) {
        // A write to an actor's field in the constructor block: `c.n <- 1`, `C.count <- 1`.
        constructorBody.push(parseFieldSet());
      } else if (peek().type === 'IDENT' && (tokens[pos + 1]?.type === 'SET' || tokens[pos + 1]?.type === 'UPDATE')) {
        // A write in the constructor block: `n <- n + 1`, `@a <- 1`, `log <| x`.
        const name = peek().value;
        if (!isRef(name)) {
          if (isReadonlyParam(name)) throw new Error(`Cannot set '${name}' — '&Type' parameters are read-only; declare as '*Type' for write capability`);
          // A class's singleton layer (`*{ … } ^ { … }`) hasn't been parsed yet, so the error
          // waits until it is: src/singleton_classes.js says which it is.
          take();
          const op = take();
          const updateOp = op.type === 'UPDATE' ? '<|' : undefined;
          const set = AST.setStatement(name, parseExpr(), { updateOp, waits: op.waits });
          set.deferredError = `Cannot set '${name}' — only '*Type' variables support '<-'`;
          constructorBody.push(set);
        } else {
          const expr = parseExpr();
          constructorBody.push(AST.setStatement(expr.name, expr.value, { updateOp: expr.updateOp, waits: expr.waits }));
        }
      } else if (atSuper()) {
        // `super(args)`: the parent's constructor, run here on the base.
        constructorBody.push(AST.exprStatement(parseExpr()));
      } else if (atClass() || atBase() || (qualifiedAhead() && tokens[receiverEnd() + 2]?.type === 'LPAREN')) {
        // `class.bump!()`, `class::h!()`, `C::h!()`, `base::h!()`: a call made while constructing.
        pushExprOrBang(constructorBody, parseExpr());
      } else if (((peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT' && tokens[pos + 2]?.type === 'LPAREN')
                 || (peek().type === 'HASH_IDENT' && tokens[pos + 1]?.type === 'LPAREN')
                 || (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'LPAREN'
                     && (functions.some(f => f.name === peek().value) || declaredLaterInBody(peek().value))))
                 && !opensBodyAfterParens(tokens.findIndex((t, i) => i > pos && t.type === 'LPAREN'))) {
        // A call to this actor's own function, run while constructing. After `@`
        // or `#`, a declaration needs `=` or a newline after the name. A bare name
        // declared above can't be declared again, so it's a call too.
        const expr = parseExpr();
        pushExprOrBang(constructorBody, expr);
      } else if (peek().type === 'AT') {
        const node = parsePublicFunction(constructorBody);
        if (Array.isArray(node)) {
          for (const fn of node) (fn.type === 'Actor' ? nestedActors : functions).push(fn);
        } else if ((node.type === 'Actor' && Array.isArray(node.functions))) {
          nestedActors.push(node);
        } else {
          functions.push(node);
        }
      } else if (isTypedBindStart()) {
        // Top-level typed assignment: name : Type = expr
        parseTypedBind(constructorBody, {
          onEmptyClauses: (name, declaredType) => functions.push(Object.assign(AST.functionDecl(name, [], [], { emptyOverload: true }), { declaredType })),
          // The group's clauses, its first holding the type they're checked against.
          onGroup: (name, value, declaredType) => {
            const group = clauseDecls(name, value, 'create');
            Object.assign(group[0], { declaredType });
            const at = functions.length;
            for (const d of group) d.ofGroup = at;
            functions.push(...group);
          },
        });
      } else if (isBareTypeDeclStart()) {
        // Top-level bare type declaration: name Type
        const name = take().value;
        const typeName = parseType();
        constructorBody.push(AST.assign(name, null, typeName));
      } else if (peek().type === 'HASH_IDENT') {
        const op = '#' + take().value;
        declCtx = declFor(op);

        // ── Private function (parallels @public functions; constructor form excluded).
        if (peek().type === 'EQUALS') {
          take(); // =
          // Reject `<...>` — private fns aren't constructors.
          if (peek().type === 'LT') {
            throw new Error(`'${op}' is private — private functions cannot be constructors. Remove the '<...>'.`);
          }
        } else {
          throw new Error(`Expected '=' after private function '${op}'`);
        }
        let params;
        let hashBareBody = null;
        if (peek().type === 'LPAREN' && isParenFunctionStart(undefined, true)) {
          params = parseFunctionParamsParen();
        } else if (bareParamsAhead()) {
          params = takeBareParams();
          take(); // ->
          const expr = parseExpr();
          let exprType = null;
          if (peek().type === 'DOT') throw trailingDotError();
          else if (isTypeAttestation()) exprType = consumeTypeAttestation();
          hashBareBody = [AST.implicitReturn(expr, exprType)];
        } else {
          params = [];
        }
        localScopes.push(new Set());
        refVarScopes.push(new Map());
        readonlyParamScopes.push(new Set());
        for (const p of params) {
          if (p.name) declareLocal(p.name);
          if (p.ref) addRef(p.name);
          if (p.readonly) addReadonlyParam(p.name);
        }
        const parenHeader = tokens[pos - 1]?.type === 'RPAREN';
        const header = hashBareBody ? null : parseHeaderReturn();
        skipNewlines();
        const once = arrowBeforeBrace(parenHeader || !!header, !!header);
        let body;
        if (hashBareBody) {
          body = hashBareBody;
        } else if (peek().type === '-->') {
          body = linealMemberBody(op);
        } else if (mapLiteralAhead(pos, !header)) {
          body = [mapLiteralBody()];
        } else if (peek().type === 'LBRACE' && !mapLiteralAhead(pos, !header)) {
          consume(); // {
          body = parseBody('RBRACE');
          skipNewlines();
          expect('RBRACE');
        } else {
          body = parseBody();
        }
        readonlyParamScopes.pop();
        refVarScopes.pop();
        localScopes.pop();
        functions.push(onceBody(withHeaderReturn(AST.functionDecl(op, params, body), header), once));

      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'DOT' && tokens[pos + 2]?.type === 'IDENT' &&
                 (tokens[pos + 3]?.type === 'BANG' || tokens[pos + 3]?.type === 'LPAREN' || tokens[pos + 3]?.type === 'ELLIPSIS' ||
                  (tokens[pos + 2].value.endsWith('!') && ['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE', 'SEMICOLON', 'DOT'].includes(tokens[pos + 3]?.type)))) {
        // Standalone dot-call expression statement: obj.method!(args), obj.method(args),
        // obj.method..., or a bare obj.method! (zero-arity: parens optional).
        const expr = parseExpr();
        pushExprOrBang(constructorBody, expr);
      } else if (peek().type === 'KEYWORD' && peek().value === 'sub') {
        // Class-body subscription: `sub n, (v) -> { body }` runs at construction
        // time; as an ExprStatement it is routed to initBody.
        const expr = parseExpr();
        constructorBody.push(AST.exprStatement(expr));
      } else if (peek().type === 'KEYWORD' && peek().value === 'if') {
        // An `if` statement runs its branch at construction time, as a function
        // body's does.
        const expr = parseExpr();
        constructorBody.push(AST.exprStatement(expr));
      } else if (peek().type === 'IDENT') {
        const op = take().value;
        declCtx = declFor(op);
        let _identOverloadMode = 'create';

        // ── Overload operator: name << ─────────────────────────────────
        if (peekIsAppend()) {
          consumeOverloadOp();
          _identOverloadMode = 'append';
        }

        // ── Definition: name = ... or name << (..) / name << *(..) ──
        if (peek().type === 'EQUALS' || _identOverloadMode !== 'create') {
          if (peek().type === 'EQUALS') take(); // eat the = (already consumed << for overloads)
          // ── () or Function(): the empty overload ─────────────────────
          if (emptyOverloadAhead()) {
            takeEmptyOverload();
            functionNames.add(op);
            functions.push(AST.functionDecl(op, [], [], { emptyOverload: true }));
            continue;
          }
          // Inline singleton: name = actor { body }. Defines a hidden class nested
          // here and constructs it once, when this actor is constructed; `name`
          // holds the actor. It takes no params and reaches what it needs
          // through the actors it's declared in.
          const _chain = scanChain();
          const _composes = chainComposes(_chain, op);
          if (isSingletonStart() && !_composes) {
            if (_identOverloadMode !== 'create') throw new Error(`Singleton '${op}' can't be an overload clause — write '${op} = actor { … }'`);
            const cls = `${op.replace(/^[@#]/, '')}_singleton`;
            const nested = parseSingletonMembers(cls, op);
            nestedActors.push(AST.actor(cls, { params: [], functions: nested.functions, stateVarDecls: nested.stateVarDecls, initBody: nested.initBody, initParams: [], constructorBody: nested.constructorBody, asClauses: nested.asClauses, supertypes: [], overloadMode: 'create' }));
            nestedActors[nestedActors.length - 1].singletonOf = op;
            constructorBody.push(AST.assign(op, AST.functionCallExpr(AST.identifier(cls), []), null));
            continue;
          }
          // Constructor: name = (params) -> *{ body } | name = *(params) --> … | name = () -> *{ body }
          // Composed:    name = T ^ (params) -> *{ ... } | name = A ^ B ^ (params) -> *{ ... }
          //              name = A ^ B | name = C^ | name = C ^ *{ ... } | ... ^ { members }
          const _isDelimitedClass = !_composes && isDelimitedClassStart();
          // \`name = *T(…)\` is a cell's construction, not a class (a class's \`*\` is followed by its
          // params, its body or a line break), after a function as before one: \`v *T = T(…)\`.
          if (!_composes && !_isDelimitedClass && peek().type === 'STAR' && tokens[pos + 1]?.type === 'IDENT') {
            take(); // *
            const typeName = parseType();
            addRef(op);
            constructorBody.push(AST.refDecl(op, typeName, parseCellConstruction(typeName)));
            continue;
          }
          if (_composes || _isDelimitedClass) {
            let cParams, supertypes, nested, members = null;
            const _at = pos;
            if (_composes) {
              ({ params: cParams, supertypes, nested, members } = parseComposition(op));
            } else {
              ({ params: cParams, supertypes, nested } = parseDelimitedClass(op));
            }
            const actorNode2 = { params: cParams, functions: nested.functions, stateVarDecls: nested.stateVarDecls, initBody: nested.initBody, initParams: cParams, constructorBody: nested.constructorBody, asClauses: nested.asClauses, supertypes };
            if (_identOverloadMode !== 'create') {
              if (members) throw new Error(`'${op}' is an overload clause, which takes no singleton layer`);
              functions.push(AST.functionDecl(op, cParams, [], { overloadMode: _identOverloadMode, actorDef: actorNode2 }));
            } else {
              nestedActors.push(AST.actor(op, { ...actorNode2, overloadMode: _identOverloadMode }));
              if (_chain?.namesOnly) Object.defineProperty(nestedActors[nestedActors.length - 1], 'nameChainAt', { value: _at });
              // Its singleton layer: `C = (params) -> *{ … } ^ { members }`.
              if (members) {
                nestedActors.push(members.actor);
                nestedActors[nestedActors.length - 2].membersClass = members.actor.name;
                constructorBody.push(AST.assign(members.cell, AST.functionCallExpr(AST.identifier(members.actor.name), []), null));
              }
            }
            continue;
          }
          // Value assignment: name = expr (not a function body)
          unwrapLoneFunction();
          const _valueTok = peek().type;
          const _isParensFnStart = _valueTok === 'LPAREN' && isParenFunctionStart(undefined, true);
          const _isBareFnStart = _valueTok === 'IDENT' && bareParamsAhead();
          const _isFnStart = (_valueTok === 'LBRACE' && !mapLiteralAhead(pos, true)) || _isParensFnStart || _isBareFnStart;
          if (!_isFnStart) {
            // Text joined with a live string is live (src/live_text.js).
            const value = liveJoin(parseExpr(), (n) => liveTextNames.has(n));
            // A live string bound to a name is its closure, as `name = { … }` is.
            if (value.type === 'Function' && value.liveText && !isTypeAttestation()) {
              functions.push(Object.assign(AST.functionDecl(op, [], value.body, { overloadMode: _identOverloadMode }), { liveText: true }));
              liveTextNames.add(op);
              continue;
            }
            // An overload bound to a name is its clauses (src/clause_lists.js).
            if (value.type === 'Function' && value.clauseList) {
              functions.push(...clauseDecls(op, value, _identOverloadMode));
              continue;
            }
            // Service coercion: name = ref as { @method: ... }
            if (peek().type === 'KEYWORD' && peek().value === 'as' && tokens[pos + 1]?.type === 'LBRACE') {
              take(); // as
              const constraint = parseServiceConstraint();
              constructorBody.push(AST.serviceCoercion(op, value, constraint));
              continue;
            }
            // Constructor coercion: name = ref as (p: Type, ...) [->] *{ method ... }
            if (peek().type === 'KEYWORD' && peek().value === 'as' && ctorProfileAhead(pos + 1)) {
              take(); // as
              const ctorParams = parseCtorProfileParams(`in coercion of '${op}'`);
              const constraint = parseServiceConstraint();
              constructorBody.push(AST.serviceCoercion(op, value, constraint, ctorParams));
              continue;
            }
            let typeName = null;
            if (isTypeAttestation()) {
              typeName = consumeTypeAttestation();
              value.attestedAs = typeName;
            }
            constructorBody.push(AST.assign(op, value, typeName));
            continue;
          }
          let params;
          let bareFormBody = null;
          if (peek().type === 'LPAREN' && isParenFunctionStart(undefined, true)) {
            // Parens-delimited params: (a, b) or (a Integer, :b)
            params = parseFunctionParamsParen();
          } else if (bareParamsAhead()) {
            // Bare params: `name -> expr`, `a, b -> expr` (no types)
            params = takeBareParams();
            take(); // ->
            // Body is a single expression to EOL — wrap as implicit return.
            const expr = parseExpr();
            let exprType = null;
            if (peek().type === 'DOT') throw trailingDotError();
            else if (isTypeAttestation()) exprType = consumeTypeAttestation();
            bareFormBody = [AST.implicitReturn(expr, exprType)];
          } else {
            params = [];
          }
          const slots = new Set();
          params.forEach((p, i) => {
            if (isFunctionType(p.type)) slots.add(p.positional ? i : (p.key ?? p.name));
          });
          if (slots.size > 0) functionParamSlots.set(op, slots);
          localScopes.push(new Set());
          refVarScopes.push(new Map());
          readonlyParamScopes.push(new Set());
          for (const p of params) {
            if (p.name) declareLocal(p.name);
            if (p.ref) addRef(p.name);
            if (p.readonly) addReadonlyParam(p.name);
          }
          const parenHeader = tokens[pos - 1]?.type === 'RPAREN';
          const header = bareFormBody ? null : parseHeaderReturn();
          skipNewlines();
          const once = arrowBeforeBrace(parenHeader || !!header, !!header);
          let body;
          if (bareFormBody) {
            body = bareFormBody;
          } else if (peek().type === '-->') {
            body = linealMemberBody(op);
          } else if (mapLiteralAhead(pos, !header)) {
            body = [mapLiteralBody()];
          } else if (peek().type === 'LBRACE' && !mapLiteralAhead(pos, !header)) {
            consume(); // {
            body = parseBody('RBRACE');
            skipNewlines();
            expect('RBRACE');
          } else {
            body = parseBody();
          }
          readonlyParamScopes.pop();
          refVarScopes.pop();
          localScopes.pop();
          functions.push(onceBody(withHeaderReturn(AST.functionDecl(op, params, body, { overloadMode: _identOverloadMode }), header), once));

        // A name with no `=` declares nothing: it is a value, the block's own.
        } else {
          pos--;
          pushValueStatement();
        }
      } else if (peek().type === 'LPAREN' && tokens[pos + 1]?.type === 'RPAREN') {
        // Bare `()` in constructor block is a literal of no value — ignored.
        take(); take();
      } else if (peek().type === 'STRING' || peek().type === 'INTERP_STRING' || peek().type === 'NUMBER' ||
                 peek().type === 'LPAREN' || peek().type === 'LBRACKET' ||
                 peek().type === 'HTML_CONSTRUCTOR' ||
                 (peek().type === 'KEYWORD' && (peek().value === 'true' || peek().value === 'false'))) {
        pushValueStatement();
      } else {
        if (isActorKw(peek()) && tokens[pos + 1]?.type === 'LBRACE') throw new Error(WHOLE_FILE_ACTOR_MSG);
        throw new Error(`Unexpected token at top level: ${shownToken(peek())}`);
      }
    }
    // The last statement's too: an entry's handler that ends the body takes its key.
    markKey();
    markPut();
    oneCellEach(constructorBody, actorStarts);
    // The file's `new`: the file is the singleton, so its class is a class of the
    // file (src/singleton_classes.js).
    if (isFileTop) {
      const made = nestedActors.filter(a => a.name === 'new');
      if (made.length > 1) throw new Error("A file declares 'new' once");
      if (made[0]) { made[0].fileNew = true; fileKind = 'class'; }
    }
    // Back-compat: produce stateVarDecls/initBody/initParams from constructorBody for codegen
    function inferType(value) {
      if (!value) return null;
      if (value.type === 'IntLiteral') return 'Integer';
      if (value.type === 'StringLiteral') return 'Text';
      if (value.type === 'BoolLiteral') return 'Boolean';
      if (value.type === 'ListLiteral') return 'List';
      // A call infers its callee's name; whether that is a type in scope is
      // settled after parsing (resolveLoneNames)
      if (value.type === 'FunctionCallExpr' && value.callee?.type === 'Identifier') {
        return value.callee.name;
      }
      return null;
    }
    const isCall = (value) => value?.type === 'FunctionCallExpr' && value.callee?.type === 'Identifier';
    // A file bind that constructs against a declared dependency (or a
    // class coercion of one) is conceptually a ref decl: it produces
    // an actor reference. Mark such state vars as isRef so codegens
    // that key on isRef (erlang/rust) emit `new` for them.
    const depRefNames = new Set(dependencies.map(d => d.name));
    for (const stmt of constructorBody) {
      if (stmt.type === 'ServiceCoercion' && stmt.constructorParams) {
        depRefNames.add(stmt.name);
      }
      // An alias of a `use("…")` is its dependency (src/validate.js).
      if (stmt.type === 'Assign' && stmt.value?.type === 'UseExpr') depRefNames.add(stmt.name);
    }
    const isDepConstructorCall = (value) =>
      value?.type === 'FunctionCallExpr' && value.callee?.type === 'Identifier' &&
      depRefNames.has(value.callee.name);
    const stateVarDecls = [];
    const initBody = [];
    for (const stmt of constructorBody) {
      if (stmt.type === 'ExprStatement' || stmt.type === 'SetStatement' || stmt.type === 'ActorFieldSet' || stmt.type === 'Return') {
        initBody.push(stmt);
      } else if ((stmt.type === 'Assign' && !stmt.useStatement) || stmt.type === 'RefDecl') {
        // A bind here is a cell, typed or not; an inner `use`'s binding is its dependency's.
        const isRef = stmt.type === 'RefDecl' || isDepConstructorCall(stmt.value);
        const fromCallee = !stmt.typeName && !stmt.rhsType && isCall(stmt.value);
        const typeName = stmt.typeName || stmt.rhsType || inferType(stmt.value);
        stateVarDecls.push({
          name: stmt.name,
          typeName: typeName || 'Anything',
          ...(fromCallee && { typeFromCallee: true }),
          // Not written: the typer types it by its value (src/typing.js), as a body's bind is.
          ...(!stmt.typeName && !stmt.rhsType && !fromCallee && typeName && { typeInferred: true }),
          // Neither written nor inferred here: unless a later pass infers one, its type isn't known.
          ...(!typeName && !fromCallee && { typeUnknown: true }),
          isRef,
        });
        // The cell's bind keeps the line it was read on (lowerFileRebinds orders by it).
        initBody.push({ ...AST.stateAssign(stmt.name, stmt.value, { isRef }), ...(stmt.loc && { loc: stmt.loc }) });
      } else if (stmt.type === 'DestructureAssign' || stmt.type === 'ListDestructure') {
        // Each name a cell, as a bind's is, made once its lone names are settled
        // (lowerBodyDestructures): it holds the destructure's place in the body till then.
        const at = { type: 'BodyDestructure', stmt };
        initBody.push(at);
        // A type's block takes its destructures apart itself (src/type_namespaces.js).
        if (!inTypeBlock) bodyDestructures.push({ at, initBody, stateVarDecls, functions });
      }
    }
    // A protected cell is set by `{op: [[v], "$set"], to: ":~val"}`, from inside
    // only: the arm `set.val`, as a public one's is `set@val`. Every one, whatever its type: code
    // inside the actor, a class declared in it included, writes any of its cells
    // (notes/at-sigil-internal-and-quoted-names-2026-11-12.md).
    for (const stmt of constructorBody) {
      if (stmt.type !== 'RefDecl' || /^[@#]/.test(stmt.name) || typeof stmt.typeName !== 'string') continue;
      if (functions.some(f => f.name === 'set.' + stmt.name)) continue;
      functions.push(AST.functionDecl('set.' + stmt.name,
        [{ name: '_v', type: stmt.typeName, positional: true }],
        [Object.assign(AST.setStatement(stmt.name, AST.identifier('_v')), { setter: true }), AST.silentTerminator()],
      ));
    }
    refVarScopes.pop(); // end actor-level ref scope
    declCtx = outerDecl;
    for (const decl of [...functions, ...stateVarDecls]) {
      if (untrackedDecls.has(decl.name)) decl.untracked = true;
    }
    return { functions, nestedActors, stateVarDecls, initBody, initParams: [], constructorBody, asClauses, types: ownTypes };
  }

  const actors = [];
  // Destructures in actor bodies, lowered once lone names are settled (lowerBodyDestructures).
  const bodyDestructures = [];
  const dependencies = [];
  const types = [];
  let headerSeen = false;
  // The file's kind: a file that opens with a constructor form (`*`) is a factory.
  // Any other file is an actor, built once by its host at load: 'singleton', or
  // 'class' when it declares `new`. Its DI is its `use` statements.
  let fileKind = 'singleton';

  // ── `use` ──────────────────────────────────────────────────────────────
  // A `use` entry is a declaration with `use` in front: `target = source`, where
  // the source is a `::` path the host resolves (notes/use-as-binding-2026-11-18.md).
  //   use d = HTML::div            use :div, p: para = HTML
  //   use n Integer = size         use Svc = "./svc" as { … }
  // A lone source is shorthand, binding its last segment: `use HTML, HTML::div`.
  // One statement is a list of shorthands or one binding. Each lowers to the
  // Dependency / FileParam a header entry made; the same one twice is one.
  const USE_END = ['NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE'];
  const isBreakTok = (t) => t?.type === 'NEWLINE' || t?.type === 'BLOCK_SEP';
  // A segment that reads as a name is shown bare, any other quoted.
  const isBvName = (s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
  const showSeg = (s) => (isBvName(s) ? s : JSON.stringify(s));
  const showSource = (segs) => segs.map(showSeg).join('::');
  const nameFor = (seg) => {
    // A path's leading `./`, `../` or `/` says where it is, not what it's called.
    const camel = seg.replace(/^[^A-Za-z0-9_]+/, '').replace(/[^A-Za-z0-9_]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[^A-Za-z_]+/, '');
    return isBvName(camel) ? camel : 'name';
  };
  // The `use` statement from token `k`: where it ends (its line, carried on by a
  // trailing comma or an open bracket), and its `=`, if it has one at the top.
  function scanUse(k) {
    let depth = 0;
    let eq = null;
    for (;; k++) {
      const t = tokens[k];
      if (!t || t.type === 'EOF') return { eq, end: k };
      if (t.type === 'LPAREN' || t.type === 'LBRACE' || t.type === 'LBRACKET') depth++;
      else if (t.type === 'RPAREN' || t.type === 'RBRACE' || t.type === 'RBRACKET') {
        if (depth === 0) return { eq, end: k };
        depth--;
      } else if (depth === 0 && isBreakTok(t) && tokens[k - 1]?.type !== 'COMMA') return { eq, end: k };
      else if (depth === 0 && t.type === 'EQUALS' && eq === null) eq = k;
    }
  }
  const skipUseBreaks = () => { while (isBreakTok(peek())) consume(); };
  // Tokens `a`..`b` (exclusive) shown as source text, for a message.
  const showTokens = (a, b) => {
    let out = '';
    for (let k = a; k < b; k++) {
      const t = tokens[k];
      if (isBreakTok(t)) continue;
      const text = t.type === 'STRING' ? JSON.stringify(t.value) : t.type === 'EQUALS' ? '=' : tokText(t);
      const glue = !out || out.endsWith('(') || out.endsWith('*') || out.endsWith('::') || ['COMMA', 'RPAREN', 'COLON', 'DCOLON'].includes(t.type);
      out += (glue ? '' : ' ') + text;
    }
    return out;
  };

  // A file-level `use`: each binding is a manifest entry, bound file-wide.
  // Returns the statements a \`use!\` runs where it stands.
  function parseUse() {
    return useBangStatements(parseUseStatement((target, segs, shape, shown) => addUse(lowerUse(target, segs, shape, shown))));
  }

  // A `use` in an inner scope: its entries join the manifest as `use("…")`'s do,
  // keyed by source, and its bindings are scoped ones, over the whole scope
  // (src/validate.js). Returns the binding statements.
  function parseInnerUse() {
    const out = [];
    const sources = parseUseStatement((target, segs, shape, shown) => out.push(lowerInnerUse(target, segs, shape, shown)));
    return [...out, ...useBangStatements(sources)];
  }

  // Parse one `use` statement, handing each binding to `emit`.
  // Returns, for a \`use!\`, the sources of the actors it names.
  function parseUseStatement(bind) {
    const useTok = pos;
    const bang = useBangAt(pos);
    take(); // use
    if (bang) take(); // !
    const sources = [];
    const emit = (target, segs, shape, shown) => {
      if (bang && !sources.includes(segs[0])) sources.push(segs[0]);
      bind(target, segs, shape, shown);
    };
    const kw = bang ? 'use!' : 'use';
    if (USE_END.includes(peek().type)) throw new Error(`'${kw}' takes a binding or names: '${kw} HTML', '${kw} Svc = "./svc"'`);
    const { eq, end } = scanUse(pos);
    const shown = () => `${kw} ${showTokens(useTok + (bang ? 2 : 1), end)}`;
    if (eq === null) {
      parseUseShorthands(end, emit);
      return sources;
    }
    const target = parseUseTarget(eq, shown);
    expect('EQUALS');
    skipUseBreaks();
    const segs = parseUseSource();
    const shape = parseUseShape();
    if (pos < end && peek().type === 'COMMA') {
      throw new Error(`'${shown()}': a statement is either names ('use HTML, document') or one binding ('use … = source'), not both`);
    }
    if (pos < end) throw new Error(`Unexpected ${peek().type} '${peek().value ?? tokText(peek())}' after the source in '${shown()}'`);
    emit(target, segs, shape, shown);
    return sources;
  }

  // `use HTML, HTML::div, "/service"::Widget` — each binds its last segment.
  function parseUseShorthands(end, emit) {
    while (pos < end) {
      if (peek().type === 'COMMA') { expectItemBeforeComma(undefined, 'the list'); consume(); skipUseBreaks(); continue; }
      const segs = parseUseSource();
      const last = segs[segs.length - 1];
      if (!isBvName(last)) {
        throw new Error(`'use ${showSource(segs)}' has nothing to bind: its last segment isn't a name — write 'use ${nameFor(last)} = ${showSource(segs)}'`);
      }
      const shape = parseUseShape();
      emit({ kind: 'name', name: last }, segs, shape, () => `use ${showSource(segs)}`);
      if (pos < end && peek().type !== 'COMMA') {
        throw new Error(`Unexpected ${peek().type} '${peek().value ?? tokText(peek())}' after 'use ${showSource(segs)}'`);
      }
    }
  }

  // ── `use("source")` ────────────────────────────────────────────────────
  // An expression: the dependency the host supplies for `source`. Hoisted into the
  // manifest like a statement, one entry per source (shared with a statement's).
  // It binds nothing itself: its binding is the ordinary `=` it stands in, scoped
  // where it's written (src/validate.js). The node becomes a reference to its
  // entry's name once every entry is known (resolveUseExprs).
  const useExprs = [];
  // Entries a `use` made (a factory's other dependencies came from its params).
  const useEntries = new Set();
  // An inner `use` of a load-time value (`use n Integer = limit`), resolved like
  // a `use("…")` once the file's entries are known (resolveUseValues).
  const useValues = [];
  // \`use!\` is \`use\` that also brings the actor into existence: a \`!\` glued to \`use\`
  // (notes/a-file-actor-exists-from-its-first-message-2026-12-02.md).
  function useBangAt(k) { return tokens[k + 1]?.type === 'BANG' && tokens[k + 1].start === tokens[k].start + 3; }
  // The token after \`use\` or \`use!\` at \`k\`.
  function afterUse(k) { return useBangAt(k) ? k + 2 : k + 1; }
  // The statements a \`use!\` runs where it stands: one \`$use\` per actor it names, each a
  // \`use("…")\` of its source, resolved to its entry as one is.
  function useBangStatements(sources) {
    return sources.map(source => {
      const dep = { type: 'UseExpr', source };
      useExprs.push(dep);
      return AST.exprStatement({ type: 'UseBang', dep });
    });
  }
  // \`use (\` at \`k\` opens a statement when its parens hold a destructure followed
  // by `=` (`use (:div) = HTML`), and an expression otherwise.
  function isUseStatementAt(k) {
    if (tokens[afterUse(k)]?.type !== 'LPAREN') return true;
    let depth = 0;
    let j = afterUse(k);
    for (; j < tokens.length; j++) {
      const t = tokens[j].type;
      if (t === 'LPAREN') depth++;
      else if (t === 'RPAREN' && --depth === 0) break;
      else if (t === 'EOF') return false;
    }
    return tokens[j + 1]?.type === 'EQUALS' || tokens[j + 1]?.type === 'COMMA';
  }
  function parseUseExpr() {
    const bang = useBangAt(pos);
    take(); // use
    if (bang) take(); // !
    consume(); // (
    const t = peek();
    const oneSource = `'use(…)' takes one source, a string: 'use("HTML")'`;
    if (t.type === 'RPAREN') throw new Error(oneSource);
    if (t.type === 'INTERP_STRING') throw new Error(`A 'use' source is static: it takes no interpolation`);
    if (t.type === 'IDENT' && tokens[pos + 1]?.type === 'DCOLON') {
      const segs = [];
      for (let k = pos; tokens[k]?.type === 'IDENT' || tokens[k]?.type === 'STRING'; k += 2) {
        segs.push(tokens[k].value);
        if (tokens[k + 1]?.type !== 'DCOLON') break;
      }
      const member = segs[segs.length - 1];
      throw new Error(`'use(${showSource(segs)})' reaches a member: write ':${nameFor(member)} = use(${JSON.stringify(segs.slice(0, -1).join('::'))})'`);
    }
    if (t.type === 'IDENT') throw new Error(`a 'use' source in an expression is a string: 'use(${JSON.stringify(t.value)})'`);
    if (t.type !== 'STRING') throw new Error(`${oneSource}, got ${t.type}`);
    const source = take().value;
    if (peek().type !== 'RPAREN') throw new Error(oneSource);
    consume(); // )
    if (peek().type === 'DCOLON') {
      const m = tokens[pos + 1];
      const member = m?.type === 'IDENT' || m?.type === 'STRING' ? m.value : 'name';
      throw new Error(`'use(${JSON.stringify(source)})::${member}' isn't supported: write ':${nameFor(member)} = use(${JSON.stringify(source)})'`);
    }
    // `as` claims the source's shape, as on a statement's source. A value's type
    // (`as Integer`) is left to the expression.
    let shape = null;
    const n = tokens[pos + 1];
    if (peek().type === 'KEYWORD' && peek().value === 'as' &&
        (n?.type === 'HASH' || n?.type === 'LBRACE' || (n?.type === 'STAR' && tokens[pos + 2]?.type === 'LPAREN'))) {
      shape = parseUseShape();
    }
    const node = { type: 'UseExpr', source, ...(shape && { shape }) };
    useExprs.push(node);
    // \`use!("…")\` brings the actor into existence where it's evaluated, and is its value.
    return bang ? { type: 'UseBang', dep: node } : node;
  }
  // A claim's fields on an entry: an interface, a constructor profile.
  const claimOf = (s) => ({
    ...(s?.interface && { interface: s.interface }),
    ...(s?.constructorParams && { constructorParams: s.constructorParams, constructorArrow: s.constructorArrow }),
  });
  // An entry no statement names: `__use_<base>`, numbered past names taken.
  function hiddenName(base, taken) {
    let name = `__use_${base}`;
    for (let i = 2; taken.has(name); i++) name = `__use_${base}_${i}`;
    taken.add(name);
    return name;
  }
  // Each `use("…")` into the manifest, keyed by source: an entry a statement made
  // for the same source is shared, else one hidden entry per source. The node
  // becomes a reference to the entry, marked as one (`fromUse`).
  function resolveUseExprs() {
    const hidden = new Map();
    const taken = new Set(dependencies.map(d => d.name));
    const shown = (u) => `use(${JSON.stringify(u.source)})`;
    for (const u of useExprs) {
      let dep = dependencies.find(d => d.type === 'Dependency' && d.path === u.source && !d.hidden) || hidden.get(u.source);
      if (!dep) {
        dep = AST.dependency(hiddenName(nameFor(u.source), taken), { path: u.source });
        dep.hidden = true;
        useEntries.add(dep);
        dependencies.push(dep);
        hidden.set(u.source, dep);
      }
      if (u.shape?.valueType) throw new Error(`'${shown(u)} as ${u.shape.valueType}': a 'use(…)' is an actor, claimed with '{ … }' or '(…) -> *{ … }'`);
      const claim = claimOf(u.shape);
      if (Object.keys(claim).length > 0) {
        const has = dep.interface || dep.constructorParams;
        if (has) {
          const same = JSON.stringify(claimOf(dep)) === JSON.stringify(claim);
          if (!same) throw new Error(`'${shown(u)}' claims a shape its source already has — claim it once, on one 'use'`);
        } else Object.assign(dep, claim);
      }
      for (const k of Object.keys(u)) delete u[k];
      Object.assign(u, { type: 'Identifier', name: dep.name, fromUse: true });
    }
  }

  // Each inner value binding to the file's load-time value for its key: a
  // top-level entry's, else one hidden entry per key. The node becomes a
  // reference to it. Two different types for one key are an error.
  function resolveUseValues() {
    const byKey = new Map();
    const taken = new Set(dependencies.map(d => d.name));
    for (const u of useValues) {
      let fp = dependencies.find(d => d.type === 'FileParam' && (d.key || d.name) === u.key);
      if (!fp) fp = byKey.get(u.key);
      if (!fp) {
        fp = AST.fileParam(hiddenName(u.key, taken), { type: u.valueType, key: u.key });
        fp.hidden = true;
        useEntries.add(fp);
        dependencies.push(fp);
        byKey.set(u.key, fp);
      }
      if (fp.paramType !== u.valueType) {
        throw new Error(`'${u.useShown}': '${u.key}' is a value of type '${fp.paramType}' elsewhere in this file — one value has one type`);
      }
      for (const k of Object.keys(u)) delete u[k];
      Object.assign(u, { type: 'Identifier', name: fp.name, fromUse: true });
    }
  }

  // A source: `::`-joined segments, each a name or a quoted string.
  function parseUseSource() {
    const segs = [];
    for (;;) {
      const t = peek();
      if (t.type === 'IDENT') segs.push(take().value);
      else if (t.type === 'STRING') segs.push(take().value);
      else if (t.type === 'INTERP_STRING') throw new Error(`A 'use' source is static: it takes no interpolation`);
      else throw new Error(`Expected a source (a name or a quoted string) in 'use', got ${t.type}${t.value != null ? ` '${t.value}'` : ''}`);
      if (peek().type !== 'DCOLON') return segs;
      take(); // ::
    }
  }

  // `as` on a source claims its shape: `#`, `{ iface }`, `(params) -> *{ iface }`,
  // or a value's type.
  function parseUseShape() {
    if (!(peek().type === 'KEYWORD' && peek().value === 'as')) return null;
    take(); // as
    if (peek().type === 'LBRACE') return { interface: parseAsTypeSuffix(parseInlineIface()) };
    if (ctorProfileAhead(pos)) {
      ctorArrow = '->';
      const constructorParams = parseCtorProfileParams(`in 'use'`);
      const iface = parseAsTypeSuffix(parseInlineIface());
      return { interface: iface, constructorArrow: ctorArrow, constructorParams };
    }
    return { valueType: parseUseType() };
  }

  // A value's type: `Integer`, `*Integer`, `&Integer` (a cell's capability is
  // the host's to grant; the binding keeps the type).
  function parseUseType() {
    if (peek().type === 'STAR' && tokens[pos + 1]?.type === 'IDENT') { take(); return parseType(); }
    if (peek().type === 'AMPERSAND_IDENT') return consumeAmpersandTypeForParam();
    return parseType();
  }

  // The left side, up to the `=` at `eq`: a name, a name and a type, or a
  // destructure by name (`:x`, `key: local [Type]`, `key: _`, `...`), parens optional.
  function hasTopComma(a, b) {
    let depth = 0;
    for (let k = a; k < b; k++) {
      const x = tokens[k].type;
      if (x === 'LPAREN' || x === 'LBRACE' || x === 'LBRACKET') depth++;
      else if (x === 'RPAREN' || x === 'RBRACE' || x === 'RBRACKET') depth--;
      else if (x === 'COMMA' && depth === 0) return true;
    }
    return false;
  }
  function parseUseTarget(eq, shown) {
    const t = peek();
    const isDestructure = t.type === 'SIGIL' || t.type === 'LPAREN' || t.type === 'ELLIPSIS' || t.type === 'DISCARD' ||
      (t.type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') ||
      hasTopComma(pos, eq);
    if (isDestructure) {
      const parens = t.type === 'LPAREN';
      if (parens) take();
      const entries = parseUseDestructure(parens ? () => peek().type === 'RPAREN' : () => pos >= eq, shown);
      if (parens) expect('RPAREN');
      if (pos !== eq) throw new Error(`Unexpected ${peek().type} before '=' in '${shown()}'`);
      return { kind: 'destructure', entries };
    }
    if (t.type !== 'IDENT') throw new Error(`Expected a name or a destructure before '=' in '${shown()}', got ${t.type}`);
    const name = take().value;
    if (pos === eq) return { kind: 'name', name };
    if (peek().type === 'LBRACE' || peek().type === 'LPAREN') {
      throw new Error(`In '${shown()}', a shape is claimed on the source: 'use ${name} = … as ${peek().type === 'LBRACE' ? '{ … }' : '(…) -> *{ … }'}'`);
    }
    const type = parseUseType();
    if (pos !== eq) throw new Error(`Unexpected ${peek().type} before '=' in '${shown()}'`);
    return { kind: 'name', name, type };
  }

  function parseUseDestructure(isEnd, shown) {
    const entries = [];
    const readType = () => (isEnd() || ['COMMA', 'RPAREN', 'EQUALS'].includes(peek().type) || isBreakTok(peek()) ? null : parseUseType());
    const items = listItems(pos, 'names');
    while (!isEnd() && peek().type !== 'EOF') {
      if (items.take()) continue;
      const t = peek();
      if (t.type === 'ELLIPSIS') { take(); entries.push({ spread: true }); continue; }
      if (t.type === 'SIGIL') {
        const name = take().value;
        const type = readType();
        entries.push({ local: name, remote: name, ...(type && { type }) });
        continue;
      }
      if (t.type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
        const remote = take().value;
        take(); // :
        if (peek().type === 'DISCARD') { take(); entries.push({ remote, discard: true }); continue; }
        if (peek().type !== 'IDENT') throw new Error(`Expected a local name after '${remote}:' in '${shown()}'`);
        const local = take().value;
        const type = readType();
        entries.push({ local, remote, ...(type && { type }) });
        continue;
      }
      if (t.type === 'IDENT' || t.type === 'DISCARD') {
        throw new Error(`'${shown()}': a statement is either names ('use HTML, document') or one binding ('use … = source') — and a 'use' destructure is by name: ':x', 'key: local', 'key: _', '...'`);
      }
      throw new Error(`Expected ':name', 'key: local', 'key: _', or '...' in '${shown()}', got ${t.type}`);
    }
    return entries;
  }

  // What one binding is, whatever scope it's written in: a destructure of a
  // source, one member of it, a load-time value, or the source itself. The
  // checks every `use` binding shares are made here; lowerUse and lowerInnerUse
  // differ only in what they emit for it.
  function classifyUse(target, segs, shape, shown) {
    if (segs.length > 2) throw new Error(`'${shown}': a source of more than two segments isn't supported yet`);
    const [head, member] = [throughBinding(segs[0], shown), segs[1]];
    if (target.kind === 'destructure') {
      if (member !== undefined) throw new Error(`'${shown}': a destructure from '${showSource(segs)}' isn't supported yet — destructure '${showSeg(head)}': 'use :${isBvName(member) ? member : nameFor(member)}, … = ${showSeg(head)}'`);
      if (shape?.valueType) throw new Error(`'${shown}': a destructure's source is an actor, claimed with '{ … }' or '(…) -> *{ … }'`);
      return { kind: 'destructure', head, entries: target.entries, shape };
    }
    if (target.type && shape) {
      throw new Error(`'${shown}' claims its shape twice — type the name or follow the source with 'as', not both`);
    }
    if (member !== undefined) {
      if (shape) throw new Error(`'${shown}': claim the shape of '${showSeg(head)}' instead: 'use ${target.name} = ${showSeg(head)}::${showSeg(member)}' after 'use ${showSeg(head)} as …'`);
      return { kind: 'member', head, entry: { local: target.name, remote: member, ...(target.type && { type: target.type }) } };
    }
    const valueType = target.type || shape?.valueType;
    if (valueType) {
      if (!isBvName(head)) throw new Error(`'${shown}': a value's source is a name, not '${showSeg(head)}'`);
      return { kind: 'value', name: target.name, key: head, valueType };
    }
    return { kind: 'actor', name: target.name, head, shape };
  }

  // A source may start from a dependency a \`use\` above binds: after \`use Board = "./board"\`,
  // \`use Board::Column\` reaches \`Column\` in \`./board\` (notes/use-from-2026-12-02.md). A head
  // no binding above names is the host's; one a binding below names is an error, never the host's.
  const hostHeads = new Map(); // head → the statement that read it as the host's
  function throughBinding(head, shown) {
    const bound = dependencies.find(d => d.type === 'Dependency' && !d.hidden && d.name === head && d.path !== head);
    if (bound) return bound.path;
    if (isBvName(head) && !hostHeads.has(head)) hostHeads.set(head, shown);
    return head;
  }
  function checkHostHeads() {
    for (const [head, shown] of hostHeads) {
      const bound = dependencies.find(d => d.type === 'Dependency' && !d.hidden && d.name === head && d.path !== head);
      if (bound) throw new Error(`'${shown}' reaches '${head}' before 'use ${head} = ${showSeg(bound.path)}' binds it — bind it above`);
    }
  }

  // A file-level binding: the manifest entry itself, named by the binding.
  function lowerUse(target, segs, shape, shown) {
    const b = classifyUse(target, segs, shape, shown());
    switch (b.kind) {
      case 'destructure': return AST.dependency(b.head, { path: b.head, destructures: b.entries, ...claimOf(b.shape) });
      case 'member': return AST.dependency(b.head, { path: b.head, destructures: [b.entry] });
      case 'value': return AST.fileParam(b.name, { type: b.valueType, key: b.key !== b.name ? b.key : null });
      default: return AST.dependency(b.name, { path: b.head, ...claimOf(b.shape) });
    }
  }

  // An inner binding: the statement that binds it in its scope, over a
  // `use("…")` of its source (or, for a value, the file's load-time value), so
  // the entry is the source's, shared file-wide, and the name is the scope's.
  // Marked `useStatement`: it binds its whole scope, not only what follows it.
  function lowerInnerUse(target, segs, shape, shown) {
    const useShown = shown();
    const b = classifyUse(target, segs, shape, useShown);
    const useOf = (claim) => {
      const node = { type: 'UseExpr', source: b.head, ...(claim && { shape: claim }) };
      useExprs.push(node);
      return node;
    };
    const mark = (node) => Object.assign(node, { useStatement: true, useShown });
    // Destructure entries in the form a body's destructure has.
    const toPattern = (e) => (e.spread ? { spread: true }
      : e.discard ? { key: e.remote, discard: true }
      : e.local === e.remote ? { named: true, name: e.local, type: e.type ?? null }
      : { name: e.local, key: e.remote, type: e.type ?? null });
    switch (b.kind) {
      case 'destructure': return mark(AST.destructureAssign(b.entries.map(toPattern), useOf(b.shape)));
      case 'member': return mark(AST.destructureAssign([toPattern(b.entry)], useOf(null)));
      case 'value': {
        const value = { type: 'UseValue', key: b.key, valueType: b.valueType, useShown };
        useValues.push(value);
        return mark({ type: 'Assign', name: b.name, value });
      }
      default: return mark({ type: 'Assign', name: b.name, value: useOf(b.shape) });
    }
  }

  // Into the manifest: the same entry twice is one, and destructures of one
  // source under one claim gather into one entry.
  function addUse(node) {
    const key = (d) => JSON.stringify({ ...d, destructures: undefined });
    if (node.type === 'Dependency' && node.destructures) {
      const into = dependencies.find(d => d.type === 'Dependency' && d.destructures && key(d) === key(node));
      if (into) {
        const have = new Set(into.destructures.map(e => JSON.stringify(e)));
        for (const e of node.destructures) if (!have.has(JSON.stringify(e))) into.destructures.push(e);
        return;
      }
    }
    const json = JSON.stringify(node);
    if (!dependencies.some(d => JSON.stringify(d) === json)) { useEntries.add(node); dependencies.push(node); }
  }

  // Parse one type field declaration:
  //   `Type`         — positional
  //   `name: Type`   — named
  //   `… = literal`  — with a default, so a construction may omit it (src/type_defaults.js)
  // A positional field has no name: it is read by position, as a Tuple's
  // positional entries are (notes/positional-type-fields-2026-11-26.md). Its
  // runtime key is its index among the positional fields, which no name spells.
  // A field holding a silent function is named with the silent `.`
  // (`press.: () -> .`); the stored name drops it — a type can't hold both
  // `press` and `press.`, and the dot is restored wherever the type is shown.
  //
  // A field's name matches its arrow, as a function's name matches its body: a
  // `=>` field that returns is `name!`, a `->` or `~>` field is bare, and a value
  // field takes no suffix. The `!` stays in the stored name.
  function silentFieldName(name, paramType) {
    const silentType = typeof paramType === 'string' && /=>\s*\.\s*$/.test(paramType);
    if (name.endsWith('.') && !silentType) {
      throw new Error(`Field '${name}' is silent by its name — its type is a silent function '(…) -> .'`);
    }
    if (silentType && !name.endsWith('.')) {
      throw new Error(`Field '${name}' holds a silent function — name it '${name.replace(/!$/, '')}.'${name.endsWith('!') ? ", without '!'" : ''}`);
    }
    if (silentType) return name.slice(0, -1);
    const arrow = typeArrow(paramType);
    const bang = name.endsWith('!');
    if (bang && !arrow) throw new Error(`Field '${name}' is a value — only a function field takes '!'`);
    if (bang && arrow !== '=>') throw new Error(`Field '${name}' holds a read-only function ('${arrow}'), so it takes no '!' — name it '${name.slice(0, -1)}'`);
    if (!bang && arrow === '=>') throw new Error(`Field '${name}' holds a writing function ('=>'), so it must be named '${name}!'`);
    return name;
  }

  // A function type's own arrow, skipping any inside its params or result.
  function typeArrow(type) {
    if (typeof type !== 'string') return null;
    let depth = 0;
    for (let i = 0; i < type.length; i++) {
      if ('({['.includes(type[i])) depth++;
      else if (')}]'.includes(type[i])) depth--;
      else if (depth === 0 && /^[-=~]>/.test(type.slice(i, i + 2))) return type.slice(i, i + 2);
    }
    return null;
  }

  function parseTypeField(fields) {
    // A field's default: a literal, after its type.
    const defaultOf = () => {
      if (peek().type !== 'EQUALS') return undefined;
      take();
      const line = peek().line;
      const d = parseDefaultLiteral();
      if (!['COMMA', 'RPAREN', 'NEWLINE', 'BLOCK_SEP', 'EOF'].includes(peek().type)) throw new Error(`A field's default is a literal (line ${line})`);
      return d;
    };
    if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
      const fieldName = take().value;
      take(); // :
      // `name: = literal`: the field's type is its default's.
      if (peek().type === 'EQUALS') {
        const line = peek().line;
        const defaultValue = defaultOf();
        const paramType = inferDefaultType(defaultValue);
        if (!paramType) throw new Error(`Field '${fieldName}': a default of null gives no type — write '${fieldName}: Type = null' (line ${line})`);
        return AST.typeField(silentFieldName(fieldName, paramType), paramType, { named: true, defaultValue });
      }
      const paramType = parseType();
      return AST.typeField(silentFieldName(fieldName, paramType), paramType, { named: true, defaultValue: defaultOf() });
    }
    const line = peek().line;
    const paramType = parseType();
    if (fields.some(f => f.named)) throw new Error(`A positional field follows a named one: positional fields come first (line ${line})`);
    return AST.typeField(String(fields.length), paramType, { defaultValue: defaultOf() });
  }

  // Parse `term Name(fields)` (delimited form, single- or multi-line) or
  // `term Name <linebreak> <indented fields>` (lineal form). The lineal form
  // terminates at the first BLOCK_SEP (blank line) or EOF.
  const isTermKw = (t = peek()) => t?.type === 'KEYWORD' && t.value === 'term';
  function parseTypeDecl() {
    take(); // type
    const name = expect('IDENT').value;
    const fields = [];
    if (peek().type === 'LPAREN') {
      take();
      let last = -1;
      const items = listItems(pos, 'fields');
      while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
        expectEntryEnd(last, () => peek().type === 'RPAREN', 'fields');
        if (items.take()) continue;
        last = pos;
        fields.push(parseTypeField(fields));
      }
      expect('RPAREN');
      // A type's block: a singleton (src/type_namespaces.js). In it, `self` is the type: a
      // param's type, a type pattern, a construction (notes/a-type-s-block-is-a-singleton-2026-12-07.md).
      if (peek().type === 'LBRACE') {
        for (let i = pos + 1, depth = 1; i < tokens.length && depth > 0; i++) {
          if (tokens[i].type === 'LBRACE') depth++;
          else if (tokens[i].type === 'RBRACE') depth--;
          else if (tokens[i].type === 'KEYWORD' && tokens[i].value === 'self') tokens[i] = { ...tokens[i], type: 'IDENT', value: name };
        }
        take();
        inTypeBlock++;
        let namespace;
        try { namespace = parseActorBody(() => peek().type === 'RBRACE'); } finally { inTypeBlock--; }
        for (const f of namespace.functions || []) Object.defineProperty(f, 'ofTypeBlock', { value: true, configurable: true, enumerable: false });
            skipNewlines();
        expect('RBRACE');
        const decl = AST.typeDecl(name, fields);
        Object.defineProperty(decl, 'namespace', { value: namespace, configurable: true, writable: true, enumerable: false });
        return decl;
      }
    } else {
      // Lineal: the fields start on the line below the name.
      if (!['NEWLINE', 'BLOCK_SEP', 'EOF'].includes(peek().type)) {
        throw new Error(`'term ${name}': its fields go on the lines below it, or in parens: 'term ${name}(…)' (line ${peek().line})`);
      }
      while (peek().type === 'NEWLINE') consume();
      let last = -1;
      while (peek().type !== 'EOF' && peek().type !== 'BLOCK_SEP' && !isTermKw()) {
        const startsField = () => ['IDENT', 'LPAREN'].includes(peek().type);
        expectEntryEnd(last, () => !startsField(), 'fields');
        if (peek().type === 'COMMA' || peek().type === 'NEWLINE') { if (peek().type === 'COMMA') expectItemBeforeComma(undefined, 'the list'); consume(); continue; }
        if (!startsField()) break;
        last = pos;
        fields.push(parseTypeField(fields));
      }
    }
    return AST.typeDecl(name, fields);
  }

  // ── File-level header entries ──────────────────────────────────────────
  // Shared by the file header's braced and lineal forms, \`( ... ) -> *{ … }\` and \`*( ... ) -->\`
  // header. Parses entries until `isEnd()`, pushing service/constructor
  // dependencies and scalar file-params onto `dependencies`.
  const tokText = (tok) => {
    if (tok.type === 'SIGIL') return ':' + tok.value;
    if (tok.type === 'AMPERSAND_IDENT') return '&' + tok.value;
    if (tok.value != null) return String(tok.value);
    const map = {
      COLON: ':', LPAREN: '(', RPAREN: ')', LBRACE: '{', RBRACE: '}', LBRACKET: '[', RBRACKET: ']', DOT: '.', COMMA: ',', PIPE: '|',
      '->': '->', AT: '@', BANG: '!', STAR: '*', DCOLON: '::', QUESTION: '?', HASH: '#', ELLIPSIS: '...',
    };
    return map[tok.type] || tok.type;
  };
  // Re-renders an inline `{ iface }` as service-document text for
  // parseInterface: one entry per line, with newlines inside a bracket group
  // (a multi-line type declaration, a nested `*{ … }` body) preserved.
  const parseInlineIface = () => {
    inSignature++;
    try {
      return parseInlineIfaceBody();
    } finally {
      inSignature--;
    }
  };
  const parseInlineIfaceBody = () => {
    consume(); // {
    const lines = [];
    let line = '';
    let prev = null;
    let depth = 0;
    const flush = () => {
      const t = line.trim();
      if (t) lines.push(t);
      line = '';
      prev = null;
    };
    const glued = new Set(['STAR', 'DCOLON', 'ELLIPSIS', 'LPAREN', 'LBRACKET']);
    const gluedBefore = new Set(['COLON', 'COMMA', 'RPAREN', 'RBRACKET', 'BANG', 'DCOLON']);
    while (peek().type !== 'EOF' && !(peek().type === 'RBRACE' && depth === 0)) {
      const tok = take();
      if (tok.type === 'NEWLINE' || tok.type === 'BLOCK_SEP') {
        if (depth === 0) flush();
        else { line += '\n'; prev = null; }
        continue;
      }
      if (tok.type === 'LPAREN' || tok.type === 'LBRACE' || tok.type === 'LBRACKET') depth++;
      else if (tok.type === 'RPAREN' || tok.type === 'RBRACE' || tok.type === 'RBRACKET') depth--;
      // A type's `[` stays glued to its name, as written (`List[Integer]`).
      const gluedType = tok.type === 'LBRACKET' && !tok.spaced;
      if (prev && !glued.has(prev.type) && !gluedBefore.has(tok.type) && !gluedType && !line.endsWith('\n')) line += ' ';
      line += tokText(tok);
      prev = tok;
    }
    flush();
    expect('RBRACE');
    return lines.length ? '{\n  ' + lines.join('\n  ') + '\n}' : '{\n}';
  };
  const parseAsTypeSuffix = (iface) => {
    skipNewlines();
    const types = [];
    while (peek().type === 'PIPE') {
      take(); // |
      skipNewlines();
      types.push(expect('IDENT').value);
      skipNewlines();
    }
    if (types.length === 0) return iface;
    return `${iface} | ${types.join(' | ')}`;
  };
  function parenGroupFollowedByArrow(p) {
    let depth = 0;
    for (let i = p; i < tokens.length; i++) {
      const t = tokens[i].type;
      if (t === 'LPAREN') depth++;
      else if (t === 'RPAREN') { depth--; if (depth === 0) return tokens[i + 1]?.type === '->'; }
      else if (t === 'EOF') return false;
    }
    return false;
  }
  // After `Key:` in a header: a dependency binding rather than a named
  // param's type. A lone name (`HTML: Html`) stays a named param; it takes a
  // `#`, an interface, or a constructor profile after it to be a dependency.
  function isBareKeyDependency(p) {
    const t = tokens[p]?.type;
    if (t === 'SIGIL') return true;
    if (t === 'LPAREN') return !parenGroupFollowedByArrow(p);
    if (t === 'IDENT') {
      const after = tokens[p + 1]?.type;
      if (after === 'HASH' || after === 'LBRACE') return true;
      if (after === 'LPAREN') return parenGroupFollowedByArrow(p + 1);
    }
    return false;
  }
  function fileParamFrom(p, positional) {
    return AST.fileParam(p.name, {
      type: p.type, positional, defaultValue: p.defaultValue, accessor: p.accessor,
      key: p.key, typeOrLocal: p.typeOrLocal,
    });
  }
  // What ends a header entry: the next one, or the end of its list or `use` line.
  const ENTRY_END = ['RPAREN', 'COMMA', 'NEWLINE', 'BLOCK_SEP', 'EOF', 'RBRACE'];
  function parseFileHeaderEntries(isEnd) {
    let last = -1;
    const items = listItems(pos, 'header entries');
    while (!isEnd() && peek().type !== 'EOF') {
      expectEntryEnd(last, isEnd, 'header entries');
      if (items.take()) continue;
      last = pos;
      let path, alias, destructures = null;
      if (peek().type === 'SIGIL') {
        // Two disambiguated cases:
        //   :name [#]  |  :name (end-of-entry)  → path-shorthand dependency
        //   :name Type                            → named scalar file-param
        const nextType = tokens[pos + 1]?.type;
        if (nextType === 'HASH' || ENTRY_END.includes(nextType)) {
          const sigil = take();
          path = sigil.value;
          alias = sigil.value;
          // Service dep with no destructures: commit before skipNewlines eats the terminator
          if (ENTRY_END.includes(peek().type)) {
            dependencies.push(AST.dependency(alias, { path, destructures: null }));
            continue;
          }
        } else {
          const p = parseOneParam();
          if (p === null) throw new Error(`Expected scalar param after ':' in file-level header`);
          dependencies.push(fileParamFrom(p, false));
          continue;
        }
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON' && isBareKeyDependency(pos + 2)) {
        // Bare-identifier dependency: `HTML: (:div)`, `HTML: :div`,
        // `Lib: L #`. (`HTML: Html` alone is a named param — see
        // isBareKeyDependency.)
        path = take().value;
        take(); // COLON
      } else if (peek().type === 'AT' && tokens[pos + 1]?.type === 'IDENT') {
        // Published file-param: `@name Type` / `@name: Type`
        const p = parseOneParam();
        dependencies.push(fileParamFrom(p, !!p.positional));
        continue;
      } else if (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON') {
        // Named scalar file-param: `name: Type`, `name: local Type`
        const p = parseOneParam();
        if (p === null) throw new Error(`Expected scalar param in file-level header`);
        dependencies.push(fileParamFrom(p, false));
        continue;
      } else if (peek().type === 'IDENT') {
        // Positional scalar file-param: `name Type`
        const p = parseOneParam();
        if (p === null) throw new Error(`Expected positional scalar param in file-level header`);
        dependencies.push(fileParamFrom(p, true));
        continue;
      } else {
        path = expect('STRING').value;
        expect('COLON');
      }
      skipNewlines();
      // The binding: a local name (`"./thing": Thing #`), one member
      // (`HTML: :div`), or a destructure group (`HTML: (:div, :span)`).
      if (peek().type === 'IDENT') {
        alias = take().value;
      } else if (peek().type === 'SIGIL') {
        const name = take().value;
        destructures = [{ local: name, remote: name }];
      } else if (peek().type === 'LPAREN' && !parenGroupFollowedByArrow(pos)) {
        expect('LPAREN');
        const isDestructure = peek().type === 'SIGIL' ||
          peek().type === 'ELLIPSIS' ||
          (peek().type === 'IDENT' && tokens[pos + 1]?.type === 'COLON' &&
            (tokens[pos + 2]?.type === 'IDENT' || tokens[pos + 2]?.type === 'DISCARD'));
        if (isDestructure) {
          destructures = [];
          const items = listItems(pos, 'names');
          while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
            if (items.take()) continue;
            if (peek().type === 'ELLIPSIS') {
              take();
              destructures.push({ spread: true });
            } else if (peek().type === 'SIGIL') {
              const name = take().value;
              destructures.push({ local: name, remote: name });
            } else if (peek().type === 'IDENT') {
              const remote = take().value;
              expect('COLON');
              if (peek().type === 'DISCARD') {
                take();
                destructures.push({ remote, discard: true });
              } else {
                const local = expect('IDENT').value;
                let type = null;
                if (peek().type === 'IDENT' && peek().value?.[0] === peek().value?.[0]?.toUpperCase()) {
                  type = take().value;
                }
                destructures.push({ local, remote, ...(type && { type }) });
              }
            } else {
              throw new Error(`Expected ':name', 'Remote: local', 'Remote: _', or '...' in destructure list, got ${peek().type}`);
            }
          }
        } else {
          throw new Error(`Expected a destructure ('(:name, …)') after '${path}:', got ${peek().type}`);
        }
        expect('RPAREN');
      }
      if (!alias) alias = path;
      // end-of-entry — service reference, interface fetched via options.remotes
      // (check before skipNewlines so the NEWLINE terminator isn't consumed early)
      if (ENTRY_END.includes(peek().type)) {
        dependencies.push(AST.dependency(alias, { path, destructures }));
        continue;
      }
      skipNewlines(); // # or { must be on the same line; skip remaining whitespace
      // Alias *(p: Type, ...) [->] { iface } — explicit constructor + service
      if (ctorProfileAhead(pos)) {
        ctorArrow = '->';
        const ctorParams = parseCtorProfileParams(`for dependency '${alias}'`);
        let iface = parseInlineIface();
        iface = parseAsTypeSuffix(iface);
        dependencies.push(AST.dependency(alias, { path, interface: iface, constructorArrow: ctorArrow, constructorParams: ctorParams, destructures }));
        continue;
      }
      // Alias { iface } — service reference with inline interface
      if (peek().type === 'LBRACE') {
        let iface = parseInlineIface();
        iface = parseAsTypeSuffix(iface);
        dependencies.push(AST.dependency(alias, { interface: iface, path, destructures }));
        continue;
      }
      throw new Error(`File-level dependency '${alias}' requires #, { iface }, or (ctor params) -> *{ iface }`);
    }
  }

  // Body after a file-level header: braced, \`{ ... }\`, or (\`linealHeader\`, after \`-->\`) the rest
  // of the file, parsed by subsequent iterations. A braced header's body may start at
  // \`return\`/\`->\`. Returns true when the body was consumed here.
  function parseFileHeaderBody(linealHeader) {
    const fileOpenerTok = peek().type;
    if (fileOpenerTok === 'LBRACE') {
      consume(); // {
      const nested = parseActorBody(() => peek().type === 'RBRACE');
      skipNewlines();
      expect('RBRACE');
      actors.push(AST.actor(null, {
        functions: nested.functions,
        stateVarDecls: nested.stateVarDecls,
        initBody: nested.initBody,
        initParams: nested.initParams,
        constructorBody: nested.constructorBody,
        asClauses: nested.asClauses,
      }));
      actors.push(...nested.nestedActors);
      skipBlanks();
      if (peek().type !== 'EOF') {
        throw new Error(`unexpected content after file-level class body '{ ... }' — body must be the entire file`);
      }
      return;
    }
    if (isReturnKw()) {
      // The body starts at `return`: parseActorBody reads it as any body's.
      const nested = parseActorBody(() => false);
      actors.push(AST.actor(null, {
        functions: nested.functions,
        stateVarDecls: nested.stateVarDecls,
        initBody: nested.initBody,
        initParams: nested.initParams,
        constructorBody: nested.constructorBody,
        asClauses: nested.asClauses,
      }));
      actors.push(...nested.nestedActors);
      skipBlanks();
      if (peek().type !== 'EOF') {
        throw new Error(`unexpected content after file-level class body '-> expr' — body must be the entire file`);
      }
      return;
    }
    if (linealHeader) return; // lineal body: parsed by subsequent iterations
    throw new Error(`file-level class header requires a body — use '( ... ) -> *{ ... }' or '*( ... ) -->'`);
  }

  // A type read from a document's text has no source line to name.
  if (typeOnly) {
    skipNewlines();
    // A leading `*` marks a cell, unless it opens a constructor profile.
    const star = peek().type === 'STAR' && !ctorProfileAhead(pos) ? !!take() : false;
    const node = peek().type === 'LBRACE' ? TT.iface(parseInlineIface())
      : peek().type === 'AMPERSAND_IDENT' ? TT.cell(consumeAmpersandTypeNode(), true)
      : star ? TT.cell(parseTypeNode())
      : parseTypeNode();
    skipNewlines();
    if (peek().type !== 'EOF') throw new Error(`Unexpected token in a type: ${shownToken(peek())}`);
    checkTokensAccounted();
    if (typeTree) return node;
    return node.k === 'cell' ? renderType(node.type) : renderType(node);
  }

  atToken(() => {
  while (peek().type !== 'EOF') {
    skipBlanks();
    if (peek().type === 'EOF') break;

    if (isTermKw()) {
      const at = pos;
      types.push(parseTypeDecl());
      expectStatementEnd(at, () => false);
      continue;
    }
    if (peek().type === 'DCOLON') throw new Error(`Unexpected '::'`);

    // ── Whole-file actor ──────────────────────────────────────────────────
    //   actor { body }   — optional; its `use` statements go inside the braces
    // A file with no header is an actor already. DI is declared with `use`.
    if (isActorKw(peek()) && tokens[pos + 1]?.type === 'LBRACE') {
      if (headerSeen || actors.length || types.length) throw new Error(WHOLE_FILE_ACTOR_MSG);
      headerSeen = true;
      take(); // actor
      parseFileHeaderBody(false);
      continue;
    }

    // ── File-level constructor header — delimited ─────────────────────────
    //   ( "/path": Alias ) -> *{ body }                  — service ref, fetched externally
    //   ( "/path": Alias { iface } ) -> *{ body }        — service ref, inline interface
    //   ( "/path": Alias (p: Type) -> *{ iface } ) -> *{ body } — inline manifest
    //   ( name: Type ) -> *{ body }
    if (isDelimitedClassStart()) {
      if (headerSeen) {
        throw new Error(`Multiple constructor headers are not allowed — combine all dependencies into a single ( ... ) -> *{ ... } header`);
      }
      headerSeen = true;
      fileKind = 'factory';
      // `( params ) -> *{ body }`: the file is a constructor, a function answering an actor.
      const shape = constructorFnAt(pos);
      if (shape) {
        if (shape.kind !== 'direct') throw new Error(`A file's constructor answers its actor directly: '( params ) -> *{ body }'`);
        consume(); // (
        skipNewlines();
        parseFileHeaderEntries(() => peek().type === 'RPAREN');
        expect('RPAREN');
        expectBodyArrow();
        take(); // * or actor
        parseFileHeaderBody(false);
        continue;
      }
      take(); // *
      consume(); // (
      skipNewlines();
      parseFileHeaderEntries(() => peek().type === 'RPAREN');
      expect('RPAREN');
      // \`-->\`: the rest of the file is the body.
      if (peek().type === 'NEWLINE' && tokens[pos + 1]?.type === '-->') skipNewlines();
      take(); // -->
      linealBodyOnNextLine();
      skipBlanks();
      parseFileHeaderBody(true);
      continue;
    }

    if (peek().type === 'AT' || peek().type === 'IDENT' || peek().type === 'HASH_IDENT' ||
               coreDestructureAhead() || (peek().type === 'ELLIPSIS' && isDestructureStart()) ||
               peek().type === 'STRING' || peek().type === 'INTERP_STRING' || peek().type === 'NUMBER' ||
               peek().type === 'LPAREN' || peek().type === 'LBRACKET' || asClauseAhead() ||
               // An entry's handler: `#[k]` and `set …[k]` are read there, to be refused or taken.
               (peek().type === 'HASH' && tokens[pos + 1]?.type === 'LBRACKET') ||
               (peek().type === 'KEYWORD' && peek().value === 'set' && ['AT', 'HASH', 'LBRACKET'].includes(tokens[pos + 1]?.type)) ||
               (peek().type === 'KEYWORD' && (peek().value === 'untracked' || peek().value === 'self' || peek().value === 'true' || peek().value === 'false' || peek().value === 'new' || peek().value === 'use'))) {
      // anonymous actor — collect functions and nested actor definitions
      const { functions, nestedActors, stateVarDecls, initBody, initParams, constructorBody, asClauses } = parseActorBody(
        () => false,
      );
      actors.push(AST.actor(null, { functions, stateVarDecls, initBody, initParams, constructorBody, asClauses }));
      // Promote nested actor definitions to top-level actors
      actors.push(...nestedActors);
    } else {
      throw new Error(`Unexpected token at top level: ${shownToken(peek())}`);
    }
  }
  });

  actors.push(...hoistedClasses);
  checkHostHeads();
  resolveUseExprs();
  resolveUseValues();
  // A parent class from another file, known by its published doc.
  const remoteStubs = addRemoteParents(actors, dependencies, remotes);
  lowerSingletonClasses(actors, types, { fileKind });
  // A nested type's owner: the path of classes from the file actor down to the
  // one whose constructor block declares it (`A::B::X` has owner ['A', 'B']).
  // A singleton is named by its binding. Its name in the program is its path
  // (`A::B::X`); `bareName` is the name it was declared with.
  let byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  const classPath = (name) => {
    const a = name && byName.get(name);
    if (!a) return [];
    // A class with members is named where it is declared (its home), not in them.
    return [...classPath('home' in a ? a.home : a.enclosing), (a.singletonOf ?? a.name).replace(/^@/, '')];
  };
  // The same path as an address's tokens: each class by its wire label, so a
  // private class is `~W` (src/codegen/wire_labels.js).
  const classTokens = (name) => {
    const a = name && byName.get(name);
    if (!a) return [];
    return [...classTokens('home' in a ? a.home : a.enclosing), wireLabel(a.singletonOf ?? a.name)];
  };
  for (const t of types) {
    if (!t.ownerClass) continue;
    t.owner = classPath(t.ownerClass);
    Object.defineProperty(t, 'ownerTokens', { value: classTokens(t.ownerClass), configurable: true, enumerable: false, writable: true });
    t.bareName = t.name;
    t.name = [...t.owner, t.name].join('::');
  }
  lowerTypePatterns(actors, types);
  const result = AST.program(actors, dependencies, types);
  // A name declared without a value is the one-line typed bind at its assignment.
  settleSplitDecls(result);
  result.fileKind = fileKind;
  resolveLoneNames(result);
  lowerBodyDestructures();
  lowerCellDestructures(actors);
  // The file's names are settled: its classes, its types' paths, which lone names
  // are types. Its types are encoded here (src/parser_types.js), and the lowerings
  // after read and make encoded types.
  hoistTypeNamespaces(result);
  encodeAstTypes(result, remotes);
  withInstanceTypes(result.instanceTypes, () => {
    lowerInheritedAppends(actors);
    lowerFunctionSupers(actors);
    lowerBaseLayers(actors);
    settleInitExits(actors);
    lowerSuperCalls(actors, resolveSuperclassChain);
    lowerInheritedBlockCells(actors);
    lowerBlockDelegation(actors);
    dropRemoteParents(actors, remoteStubs);
  });
  byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  if (types.some(t => t.owner)) for (const a of byName.values()) a.classPath = classPath(a.name);
  checkTokensAccounted();
  // A `*` header makes the file a factory: its entries are `new`'s params, never
  // DI. Its DI is declared with `use` in the constructor body.
  if (fileKind === 'factory') {
    const dep = result.dependencies.find(d => d.type === 'Dependency' && !useEntries.has(d));
    if (dep) {
      const shown = /^\w+$/.test(dep.path) ? dep.path : `"${dep.path}"`;
      throw new Error(`A '*' file header is a factory's params and takes no DI ('${shown}') — declare DI with 'use' in the constructor body`);
    }
  }
  // An overload in parens is a named overload before its clauses' declines are settled.
  checkOverloadsExtendedFirst(result);
  settleClauseCalls(result);
  settleDeclines(result);
  settleSilentDecls(result);
  settleBindValues(result, { skip: (fn, name) => typeof name === 'string' && name.endsWith('!') });
  settleBangDecls(result);
  settleWrites(result);
  settleUnusedMaps(result);
  settleValueClauses(result);
  settleStatementIfs(result);
  captureReturnedCells(result);
  settleFireAndForget(result);
  return result;

  // A statement `call...` is a fire-and-forget launch: the statement is marked
  // so validation can require a silent callee (and turn a call to one of the
  // actor's own functions into a LaunchStatement). Anywhere else a `...` call has no
  // value to give.
  function settleFireAndForget(program) {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const s of node) {
          if ((s?.type === 'ExprStatement' || s?.type === 'ImplicitReturn') && s.expr?.faf) {
            delete s.expr.faf;
            s.ellipsis = true;
          }
        }
        node.forEach(visit);
        return;
      }
      if (node.faf) throw new Error(`A fire-and-forget call ('...') has no value — use it as a statement`);
      for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v);
    };
    visit(program.actors);
  }

  // A declaration named with a glued `.` (`sfn.`, `@go.`, `#log.`) is silent:
  // its tail value is discarded and it ends in the silent terminator every
  // backend keys on. `set` / `update` keep their reply-less shape too.
  function settleSilentDecls(program) {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      if (node.type === 'FunctionDecl' && typeof node.name === 'string' && !node.actorDef && !node.emptyOverload &&
          (node.name.endsWith('.') || node.name === 'set' || node.name === 'update')) {
        silence(node);
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v);
    };
    // An early `return` inside a branch exits like any early return (an empty
    // `Return`, which every backend emits as a guard); the function's own
    // trailing terminator is what keeps it reply-less.
    const earlyExits = (node) => {
      if (!node || typeof node !== 'object' || node.type === 'Function') return;
      if (Array.isArray(node)) {
        node.forEach((s, i) => { if (s?.type === 'SilentTerminator') node[i] = AST.returnNode([]); });
        node.forEach(earlyExits);
        return;
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') earlyExits(v);
    };
    const silence = (fn) => {
      const body = fn.body || (fn.body = []);
      for (const s of body) earlyExits(s);
      const last = body[body.length - 1];
      if (last?.type === 'SilentTerminator') return;
      // The statement keeps the line it was written on.
      const restate = (expr) => ({ ...ASTNodes.exprStatement(expr), ...(last.loc && { loc: last.loc }) });
      if (last?.type === 'ImplicitReturn') {
        body[body.length - 1] = restate(last.expr);
      } else if (last?.type === 'Reply' || last?.type === 'Return') {
        const f = last.fields || [];
        if (f.length === 1 && f[0].positional && f[0].expr && !f[0].type) {
          body[body.length - 1] = restate(f[0].expr);
        } else if (f.length > 0) {
          throw new Error(`'${fn.name}' is silent — it can't reply with a value`);
        } else if (last.tailValue || last.lineValue) {
          // \`()\` is the empty reply, and a silent function gives none.
          throw new Error(`'${fn.name}' is silent, so it gives no reply, not even '()': its empty body is '...'`);
        } else {
          body.pop();
        }
      }
      body.push(AST.silentTerminator());
    };
    visit(program.actors);
  }

  // A `!` function writes, and what it yields is a property of each return path:
  // no tail return, falling off the end returns self, `return v` returns v. See
  // notes/mutation-suffix-2026-10-31.md.
  function settleBangDecls(program) {
    // A class named with `!` (`W!`) is constructed by that name, and its actors have the
    // type `W`. So the class's identifier is `W`, and `sourceName` keeps the `!` for docs
    // and effects.
    const bangClasses = new Set(program.actors.map(a => a.name).filter(n => n?.endsWith('!')));
    if (bangClasses.size > 0) {
      const plain = (name) => name.slice(0, -1);
      for (const a of program.actors) {
        if (a.name && bangClasses.has(`${a.name}!`)) throw new Error(`'${a.name}' and '${a.name}!' are both declared — different effects need different names`);
      }
      const rename = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(rename); return; }
        if ((node.type === 'Actor' && Array.isArray(node.functions)) && bangClasses.has(node.name)) {
          node.sourceName = node.name;
          node.name = plain(node.name);
        }
        for (const st of (node.type === 'Actor' && Array.isArray(node.functions)) ? node.supertypes || [] : []) {
          if (bangClasses.has(`${st.supertype}!`)) throw new Error(`'${st.supertype}' is named '${st.supertype}!'`);
          if (bangClasses.has(st.supertype)) {
            st.sourceName = st.supertype;
            st.supertype = plain(st.supertype);
          }
        }
        if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && bangClasses.has(`${node.callee.name}!`)) {
          throw new Error(`'${node.callee.name}' writes while constructing, so call it '${node.callee.name}!'`);
        }
        if (node.type === 'Identifier' && bangClasses.has(node.name)) node.name = plain(node.name);
        for (const v of Object.values(node)) if (v && typeof v === 'object') rename(v);
      };
      rename(program.actors);
    }
    const classNames = new Set(program.actors.map(a => a.name).filter(Boolean));
    const settle = (fn) => { settleDeclaredWriter(fn); };
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      // A call or an element mid-body (`@bump(1)`, `<style>…</style>`) is a statement,
      // run for its effect: only the last one is a tail.
      if ((node.type === 'FunctionDecl' || node.type === 'Function') && Array.isArray(node.body)) {
        node.body.forEach((st, i) => {
          if (i < node.body.length - 1 && st?.type === 'ImplicitReturn' && ['FunctionCallExpr', 'DotCallExpr', 'DotAccessExpr', 'DomConstructor'].includes(st.expr?.type)) {
            node.body[i] = AST.exprStatement(st.expr);
          }
        });
      }
      if (node.type === 'FunctionDecl' && typeof node.name === 'string' && node.name.endsWith('!') && !node.actorDef && !node.emptyOverload) {
        settle(node);
      }
      // A `!` function declared in a body follows the same rules.
      // One written as an expression: with a type, it returns its value, as
      // `{ return … }` does; with none, it's settled as a braced body of that one line.
      if (node.type === 'Assign' && node.name?.endsWith('!') && node.value?.type === 'Function') {
        if (!node.value.body && node.value.expr) {
          const typed = node.value.declaredReturn !== undefined || node.value.declaredReturnEnc !== undefined;
          const e = node.value.expr;
          node.value.body = [!typed ? { type: 'ImplicitReturn', expr: e, typeName: null }
            // A final write replies the cell, as a braced body's does (settleDeclaredWriter).
            : e.type === 'SetExpr' ? AST.setStatement(e.name, e.value, { updateOp: e.updateOp, waits: e.waits })
            : AST.returnNode([{ expr: e, type: null, positional: true }])];
          delete node.value.expr;
        }
        settle({ name: node.name, body: node.value.body ?? (node.value.body = []), declaredReturn: node.value.declaredReturn, declaredReturnEnc: node.value.declaredReturnEnc });
      }
      // A `.` one written as an expression is the braced body of that one line, as `{ … }` parses it.
      if (node.type === 'Assign' && node.name?.endsWith('.') && node.value?.type === 'Function'
          && !node.value.body && node.value.expr) {
        const e = node.value.expr;
        node.value.body = [e.type === 'SetExpr' ? AST.setStatement(e.name, e.value, { updateOp: e.updateOp, waits: e.waits })
          : { type: 'ImplicitReturn', expr: e, typeName: null }];
        delete node.value.expr;
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v);
    };
    visit(program.actors);
    lowerSelfChains(program);
    // The functions declared anywhere: a chain head that's none of them is unbound
    // (src/names.js).
    const declared = new Set();
    const collect = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(collect); return; }
      if (node.type === 'FunctionDecl' || (node.type === 'Assign' && node.value?.type === 'Function')) declared.add(node.name);
      for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v);
    };
    collect(program.actors);
    const checkSelfChains = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(checkSelfChains); return; }
      if ((node.type === 'DotCallExpr' || node.type === 'DotAccessExpr') && node.object?.type === 'FunctionCallExpr' && node.object.callee?.name?.endsWith('!')
          && !classNames.has(node.object.callee.name) && declared.has(node.object.callee.name)) {
        throw new Error(`A chain can't start from '${node.object.callee.name}(…)' here: on a function of this actor, it has to be a whole statement or value — bind it first`);
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') checkSelfChains(v);
    };
    checkSelfChains(program.actors);
    checkChainReceivers(program);
  }

  // `return a` names its field, but on a local cell it reads the cell. Backends only
  // capture what a nested function's body reads, and only read what a field's expr says.
  function captureReturnedCells(program) {
    const visit = (node, cells) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => visit(n, cells)); return; }
      if (node.type === 'FunctionDecl') { visit(node.body, new Set()); return; }
      if (node.type === 'Function') {
        const inner = new Set(cells);
        for (const p of node.params || []) inner.delete(p.name);
        visit(node.body, inner);
        return;
      }
      if (node.type === 'RefDecl') cells.add(node.name);
      else if (node.type === 'Assign') cells.delete(node.name);
      if (node.type === 'Return' || node.type === 'Reply') {
        for (const f of node.fields || []) {
          if (!f.expr && !f.spread && cells.has(f.name)) f.expr = { type: 'RefRead', name: f.name };
        }
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v, cells);
    };
    visit(program.actors, new Set());
  }

  // Spreads a write chain into one statement per link, in source order. A write
  // used as a value evaluates to its cell, which now holds the new value, so
  // `return a <- x` is `a <- x` then `return a`: the write moves to a statement
  // just before the one using it, and the value reads the cell
  // (notes/mutation-suffix-2026-10-31.md).
  function settleWrites(program) {
    const spread = (stmt) => {
      const chain = stmt.value;
      const link = (r) => { const { waits: _, ...rest } = stmt; return { ...rest, value: r.value, updateOp: r.updateOp, ...(r.waits && { waits: true }) }; };
      return [{ ...stmt, value: chain.first }, ...chain.rest.map(link)];
    };
    let statementIf = null;
    const hasBind = (node) => !!node && typeof node === 'object' && node.type !== 'Function'
      && (node.type === 'BindExpr' || Object.values(node).some(hasBind));
    const hasWrite = (node) => !!node && typeof node === 'object' && node.type !== 'Function'
      && (node.type === 'SetExpr' || node.type === 'SetChain' || node.type === 'BindExpr' || Object.values(node).some(hasWrite));
    // Replaces each write in a statement's expressions with a read of its cell,
    // collecting the writes in evaluation order. Statement lists inside it, such as
    // `if` branches, and nested functions, are visited on their own, so a write in a
    // branch stays on that branch.
    const hoist = (node, sets) => {
      if (!node || typeof node !== 'object' || node.type === 'Function') return node;
      if (Array.isArray(node)) return node.map(n => hoist(n, sets));
      if (node.type === 'SetChain') throw new Error("A chain of writes used as a value needs a target: write 'a <- b <- c'");
      if (node.type === 'SetExpr') {
        const links = node.value?.type === 'SetChain'
          ? [{ value: node.value.first, updateOp: node.updateOp, waits: node.waits }, ...node.value.rest]
          : [{ value: node.value, updateOp: node.updateOp, waits: node.waits }];
        // The value is the write's: the last link waits for its ack (notes/writes-are-one-way-2026-12-07.md).
        links.forEach((link, i) => {
          const last = i === links.length - 1;
          const set = AST.setStatement(node.name, hoist(link.value, sets), { updateOp: link.updateOp, waits: link.waits || last });
          if (last && !link.waits) set.waitsForValue = true;
          sets.push(set);
        });
        return AST.refRead(node.name);
      }
      // A bind used as a value, \`(m = n + 1)\`, is the bind, then what it bound.
      if (node.type === 'BindExpr') {
        const bind = node.bind;
        for (const k of ['value', 'source']) if (bind[k]) bind[k] = hoist(bind[k], sets);
        sets.push(bind);
        return bindValue(bind);
      }
      // Moving a write out of a part that may not run would make it run.
      if (node.type === 'BinaryExpr' && node.op === '??' && hasWrite(node.right)) {
        throw new Error(`'${node.right.type === 'BindExpr' || hasBind(node.right) ? '=' : '<-'}' can't be used as a value on the right of '??', which may not run`);
      }
      // A one-line branch of an `if` used as a value (`if (c) (a <- 1) else 0`)
      // holds its value as an expression. With the write ahead of it, it takes the
      // braced form: the write, then the value.
      // Every one-line branch then takes that form, since an `if` gives a value when
      // its branches agree.
      if (node.type === 'IfExpr' && node !== statementIf) {
        // A one-line branch's value. A `return` branch is not a value (validate
        // rejects it in an `if` used as a value).
        const lone = (branch) => branch?.expr ?? null;
        const branches = [];
        for (let b = node; b; b = b.else?.type === 'IfExpr' ? b.else : null) branches.push(b.then, ...(b.else?.type === 'IfExpr' ? [] : [b.else]));
        if (branches.some(b => hasWrite(lone(b)))) {
          for (const branch of branches) {
            const expr = lone(branch);
            if (!expr) continue;
            const branchSets = [];
            const value = hoist(expr, branchSets);
            delete branch.expr;
            branch.body = [...branchSets, AST.implicitReturn(value)];
          }
        }
      }
      const out = { ...node };
      for (const [k, v] of Object.entries(node)) {
        if (k === 'body' || k === 'then' || k === 'else' || !v || typeof v !== 'object') continue;
        out[k] = hoist(v, sets);
      }
      return out;
    };
    const settleList = (list) => {
      rejectUnusedWrites(list);
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i]?.value?.type === 'SetChain') list.splice(i, 1, ...spread(list[i]));
      }
      for (let i = 0; i < list.length; i++) {
        if (!hasWrite(list[i])) continue;
        // An `if` that is the whole statement isn't a value: a one-line branch's
        // `return` there leaves the function.
        statementIf = (list[i].type === 'ExprStatement' || list[i].type === 'ImplicitReturn') && list[i].expr?.type === 'IfExpr' ? list[i].expr : null;
        const sets = [];
        const stmt = hoist(list[i], sets);
        // A tail write, `(i) -> a <- i`: a writer drops the read again.
        if (list[i].type === 'ImplicitReturn' && list[i].expr?.type === 'SetExpr') stmt.fromTailWrite = true;
        // \`_ = c <- n\`: the write, waited on; the discard reads nothing.
        if (list[i].type === 'DestructureAssign' && list[i].source?.type === 'SetExpr' && list[i].pattern?.every(p => p.discard)) {
          list.splice(i, 1, ...sets);
          i += sets.length - 1;
          continue;
        }
        list.splice(i, 1, ...sets, stmt);
        i += sets.length;
      }
    };
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      for (const [k, v] of Object.entries(node)) {
        if ((k === 'body' || k === 'initBody') && Array.isArray(v)) settleList(v);
        if (v && typeof v === 'object') visit(v);
      }
    };
    visit(program.actors);
  }

  // A `map` is for its value: one whose value goes unused is an `over`, the form
  // for effects. A function's last statement is its reply (a silent one ends in its
  // terminator by now), so a `map` there is used.
  function settleUnusedMaps(program) {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      if (node.type === 'FunctionDecl' && Array.isArray(node.body)) {
        const last = node.body[node.body.length - 1];
        for (const [k, v] of Object.entries(node)) {
          if (k === 'loc' || !v || typeof v !== 'object') continue;
          if (k !== 'body') { visit(v); continue; }
          for (const st of v) {
            if (st === last && st?.type === 'ExprStatement') visit(st.expr);
            else visit(st);
          }
        }
        return;
      }
      if (node.type === 'ExprStatement' && node.expr?.mustUse) {
        throw new Error("A 'map' whose value is unused: 'over' is the form for effects");
      }
      for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
    };
    visit(program.actors);
  }

  // An overload in parens (src/clause_lists.js), and a function's own overload (`g = …`,
  // `g << …` in its body), is a named overload of the actor it's in, `__clausesN`: its clauses
  // that name's (notes/overloads-are-tuples-2026-12-15.md, "Building it" B1). Called where it's
  // written (`v |> ( … )`), the call is to it; bound in a body, the calls of that name after
  // it are. The names of the enclosing function it reads (params, locals) go along as
  // arguments before its own, a rest param last among them. It's named with `!` when it
  // writes, so the function calling it writes too: an anonymous function's writes are its
  // definer's. A function alone called where it's written is lifted so too.
  // The first reference to the name \`g\` in a node (a call of it, \`&g\`, a read): not in a function
  // that binds \`g\` itself.
  function referenceTo(node, g) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) { for (const x of node) { const r = referenceTo(x, g); if (r) return r; } return null; }
    if ((node.type === 'Function' || node.type === 'FunctionDecl') && (node.params || []).some(p => p?.name === g)) return null;
    if (['Identifier', 'RefRead', 'FnRef'].includes(node.type) && node.name === g) return node;
    if (node.sigil === g) return node;
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') { const r = referenceTo(v, g); if (r) return r; }
    return null;
  }
  function overloadExtendedError(g, ref) { return `A clause is added to '${g}' after it's referenced${ref.loc?.line ? ` (line ${ref.loc.line})` : ''}: add an overload's clauses before any reference to it`; }
  // An actor's own overload \`g\` (\`g = …\`, \`g << …\` among its functions) is added to only before any
  // reference to it in the actor, its own clauses aside: by line, a clause's its last.
  function checkOverloadsExtendedFirst(program) {
    for (const actor of program.actors || []) {
      const fns = actor.functions || [];
      for (const ext of fns.filter(fn => fn.type === 'FunctionDecl' && fn.overloadMode === 'append' && fn.loc?.line && !/^__clauses/.test(fn.name))) {
        const own = new Set(fns.filter(fn => fn.name === ext.name));
        const refs = [];
        const seen = new Set();
        // A reference with no line of its own (one inside an interpolation) is at its statement's.
        const collect = (node, near = undefined) => {
          if (!node || typeof node !== 'object' || own.has(node) || seen.has(node)) return;
          seen.add(node);
          if (Array.isArray(node)) { node.forEach(x => collect(x, near)); return; }
          if ((node.type === 'Function' || node.type === 'FunctionDecl') && (node.params || []).some(p => p?.name === ext.name)) return;
          const line = node.loc?.line ?? near;
          if ((['Identifier', 'RefRead', 'FnRef'].includes(node.type) && node.name === ext.name || node.sigil === ext.name) && line < ext.loc.line) refs.push({ loc: { line } });
          for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') collect(v, line);
        };
        // A class in the file reads the file's function, where it has none of that name.
        const ownsName = (a) => [...(a.functions || []), ...(a.stateVarDecls || [])].some(d => d?.name === ext.name);
        const inner = actor.name ? [] : (program.actors || []).filter(a => a !== actor && a.name && !ownsName(a)).map(a => [a.functions, a.initBody]);
        collect([fns, actor.initBody, inner]);
        if (refs.length) throw new Error(overloadExtendedError(ext.name, refs.sort((x, y) => x.loc.line - y.loc.line)[0]));
      }
    }
  }

  function settleClauseCalls(program) {
    let n = 0;
    const WRITE_NODES = new Set(['SetStatement', 'SetExpr', 'SetChain', 'StateAssign']);
    const writes = (node) => !!node && typeof node === 'object' && (Array.isArray(node) ? node.some(writes)
      : WRITE_NODES.has(node.type) || (['FunctionCallExpr', 'DotCallExpr'].includes(node.type) && /!$/.test(node.callee?.name ?? node.method ?? ''))
        || Object.entries(node).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && writes(v)));
    const namesIn = (node, out = new Set()) => {
      if (!node || typeof node !== 'object') return out;
      if (Array.isArray(node)) { node.forEach(x => namesIn(x, out)); return out; }
      if ((node.type === 'Identifier' || node.type === 'RefRead') && node.name) out.add(node.name);
      if (node.sigil) out.add(node.sigil);
      for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') namesIn(v, out);
      return out;
    };
    const isGroup = (v) => v?.type === 'Function' && !!v.clauseList;
    const fnsOf = (v) => (isGroup(v) ? v.clauses : v?.type === 'Function' && !v.emptyOverload ? [v] : []);
    // The names a body binds, with their types where they have one: not those of a function in it.
    const bindsIn = (node, scope) => {
      if (!node || typeof node !== 'object' || node.type === 'Function') return;
      if (Array.isArray(node)) { node.forEach(x => bindsIn(x, scope)); return; }
      if (node.type === 'Assign' && typeof node.name === 'string' && !scope.has(node.name)) scope.set(node.name, node.typeNameEnc ?? 'Anything');
      for (const item of (typeof node.type === 'string' && node.type.endsWith('DestructureAssign')) ? node.pattern || [] : []) if (item?.name && !scope.has(item.name)) scope.set(item.name, item.typeEnc ?? 'Anything');
      for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') bindsIn(v, scope);
    };
    const scopeOf = (params, body, outer) => {
      const scope = new Map(outer);
      for (const p of params || []) if (p.name) scope.set(p.name, p.typeEnc ?? 'Anything');
      bindsIn(body, scope);
      return scope;
    };
    // The reads of the name `from` in a node, of `to`: not in a function that binds `from` itself.
    // Each read of \`cell\`, a capture an overload keeps in it: read from the construction a call
    // reaches it by, where it's one (src/tree_contract.js \`fromConstruction\`).
    const markConstructed = (node, cell) => {
      if (!node || typeof node !== 'object') return node;
      if (Array.isArray(node)) { node.forEach(x => markConstructed(x, cell)); return node; }
      if (node.type === 'Function' && (node.params || []).some(p => p.name === cell)) return node;
      if (['Identifier', 'RefRead'].includes(node.type) && node.name === cell) node.fromConstruction = true;
      for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') markConstructed(v, cell);
      return node;
    };
    const renameRead = (node, from, to) => {
      if (!node || typeof node !== 'object') return node;
      if (Array.isArray(node)) return node.map(x => renameRead(x, from, to));
      if (node.type === 'Function' && (node.params || []).some(p => p.name === from)) return node;
      const out = { ...node };
      for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') out[k] = renameRead(v, from, to);
      if (['Identifier', 'RefRead', 'FnRef'].includes(node.type) && node.name === from) out.name = to;
      if (node.sigil === from) out.sigil = to;
      return out;
    };
    for (const actor of program.actors || []) {
      // The clauses as the actor's overload; `inPlace`, called where they're written, so an
      // untyped head takes its arg's type (src/validate.js typeSlotLambdas).
      // \`capture\`: it's a value, so the names it reads are captured where it's bound, as a lambda's
      // are: each in a cell of the actor's (\`cells\`), which its clauses read.
      const liftOverload = (fns, scope, inPlace, capture = false) => {
        const caps = [];
        for (const f of fns) {
          const own = new Set((f.params || []).map(p => p.name));
          for (const x of namesIn(f.body ?? f.expr)) if (!own.has(x) && scope.has(x) && !caps.includes(x)) caps.push(x);
        }
        const name = `__clauses${n++}${fns.some(f => writes(f.body ?? f.expr)) ? '!' : ''}`;
        const cells = capture && caps.length ? new Map(caps.map(x => [x, `${name.replace(/!$/, '')}_${x}`])) : null;
        if (cells) {
          for (const [x, cell] of cells) {
            (actor.stateVarDecls ??= []).push({ name: cell, isRef: true, typeNameEnc: scope.get(x), captured: true });
            (actor.initBody ??= []).push({ type: 'StateAssign', name: cell, value: null, isRef: true });
          }
          // A clause whose own param is named as one reads its param.
          fns = fns.map(f => {
            let g = f;
            for (const [x, cell] of cells) if (!(f.params || []).some(p => p.name === x)) g = { ...g, body: markConstructed(renameRead(g.body, x, cell), cell), expr: markConstructed(renameRead(g.expr, x, cell), cell) };
            return g;
          });
        }
        fns.forEach((f, i) => {
          // A param of the clause's own named as a name another reads from the function it's in:
          // renamed in the clause, its key kept.
          for (const p of f.params || []) {
            if (!caps.includes(p.name)) continue;
            const to = `${p.name}__own${i}`;
            f = { ...f, params: f.params.map(q => (q === p ? { ...q, name: to, ...(q.positional === false && { key: q.key || q.name }) } : q)), body: renameRead(f.body, p.name, to), expr: renameRead(f.expr, p.name, to) };
          }
          const own = (f.params || []).map(p => (inPlace && p.typeEnc === undefined && !p.matchValues && !p.rest ? { ...p, typeEnc: 'Anything', fromSlot: true } : p));
          const params = [...(cells ? [] : caps.map(x => ({ name: x, positional: true, typeEnc: scope.get(x), capture: true }))), ...own];
          const decl = namedClause(name, { ...f, params }, i === 0 ? 'create' : 'append');
          // A clause's value is its reply, though it writes: a `!` function's tail isn't.
          const last = decl.body[decl.body.length - 1];
          if (name.endsWith('!') && (last?.type === 'ImplicitReturn' || last?.type === 'ExprStatement') && last.expr) decl.body = [...decl.body.slice(0, -1), AST.reply([{ expr: last.expr, type: null, positional: true }])];
          // The cells its captures are kept in, which a construction of its value keeps its own of
          // (src/tree_contract.js \`constructedCells\`).
          if (cells) decl.constructedCells = [...cells.values()];
          actor.functions.push(decl);
        });
        return { name, caps: cells ? [] : caps, cells };
      };
      // As a value: a reference to it; one whose captures are in cells, a construction of it, those
      // cells' values kept as it's made (\`constructs\`).
      const asValue = ({ name, caps, cells }, shown) => {
        if (caps.length) throw new Error(`${shown} reads ${caps.map(c => `'${c}'`).join(', ')} of the function it's in, so it's called where it's bound, not passed as a value`);
        return cells ? { ...AST.fnRef(name), constructs: [...cells.values()] } : AST.fnRef(name);
      };
      const callOf = (node, { name, caps }) => ({ ...node, callee: AST.identifier(name), args: [...caps.map(x => AST.identifier(x)), ...node.args] });
      // The reads of a body-local overload `g` after its binds: calls of it, and it as a value.
      const rename = (node, g, lifted) => {
        if (!node || typeof node !== 'object') return node;
        if (Array.isArray(node)) return node.map(x => rename(x, g, lifted));
        if (node.type === 'Function' && (node.params || []).some(p => p.name === g)) return node;
        if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && node.callee.name === g) return callOf({ ...node, args: rename(node.args, g, lifted) }, lifted);
        if ((node.type === 'Identifier' || node.type === 'FnRef') && node.name === g) return asValue(lifted, `The overload '${g}'`);
        const out = { ...node };
        for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') out[k] = rename(v, g, lifted);
        return out;
      };
      // The clauses of the actor's function `name`; one of them as a function that calls it with
      // its args, or, taking a rest (which no call spreads), as a copy of it.
      // An actor's own, else the nearest enclosing actor's that has it, the file's last: the one its
      // name reaches (src/outer_reads.js).
      const clausesIn = (a, name) => (a?.functions || []).filter(f => f.type === 'FunctionDecl' && f.name === name && !f.actorDef && !f.emptyOverload);
      const outerOf = (a) => (a.enclosing ? program.actors.find(x => x.name === a.enclosing) : a.name ? program.actors.find(x => !x.name) : null);
      const reach = [];
      for (let a = actor; a; a = outerOf(a)) reach.push(a);
      const clausesOf = (name) => reach.map(a => clausesIn(a, name)).find(cs => cs.length) ?? [];
      const forwarding = (name, clause) => {
        if ((clause.params || []).some(p => p.rest)) return AST.functionNode(clause.params.map(p => ({ ...p })), structuredClone(clause.body));
        // Named apart from the names of the function it's called in, which go along with it; a named
        // param keeps its key, by which it's called.
        const params = (clause.params || []).map((p, i) => ({ ...p, ...(p.positional === false && { key: p.key || p.name }), name: `__fwd${i}` }));
        const named = params.filter(p => p.positional === false && !p.rest);
        const args = [
          ...params.filter(p => p.positional !== false && !p.rest).map(p => AST.identifier(p.name)),
          ...(named.length ? [{ type: 'NamedArgsBag', fields: Object.fromEntries(named.map(p => [p.key || p.name, AST.identifier(p.name)])) }] : []),
        ];
        return AST.functionNode(params, null, { expr: { type: 'FunctionCallExpr', callee: AST.identifier(name), args } });
      };
      // A tuple of functions: each slot one of the actor's (`&f`) or one written there.
      const ofFns = (v) => ['ObjectLiteral', 'ObjectConstructor'].includes(v?.type) && v.args?.length
        && v.args.every(a => a.positional && ((a.expr?.type === 'FnRef' && clausesOf(a.expr.name).length) || fnsOf(a.expr).length));
      const liftTuple = (v, scope) => liftOverload(v.args.flatMap(a => (a.expr.type === 'FnRef' ? clausesOf(a.expr.name).map(c => forwarding(a.expr.name, c)) : fnsOf(a.expr))), scope, false);
      // The calls of `h` in a node, to `to`: not in a function that binds `h` itself.
      const callsOf = (node, h, lifted) => {
        if (!node || typeof node !== 'object') return node;
        if (Array.isArray(node)) return node.map(x => callsOf(x, h, lifted));
        if (node.type === 'Function' && (node.params || []).some(p => p.name === h)) return node;
        const out = { ...node };
        for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') out[k] = callsOf(v, h, lifted);
        return node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && node.callee.name === h ? callOf(out, lifted) : out;
      };
      // A statement list's own overloads: a name bound to a group, or to a function added to.
      const settleList = (list, scope) => {
        const binds = (s) => undeclaredBind(s) && typeof s.name === 'string' && s.value?.type === 'Function';
        // One declared a function type (`f (Integer) -> (Text) = ()`) is that one type: its
        // clauses are checked against it where they're bound (src/validate.js).
        const declared = new Set(list.filter(s => declaredBind(s) || (binds(s) && s.value.emptyOverload && (s.value.declaredType != null || s.value.declaredTypeEnc !== undefined))).map(s => s.name));
        const names = [...new Set(list.filter(s => binds(s) && !declared.has(s.name) && (isGroup(s.value) || s.value.overloadMode === 'append')).map(s => s.name))];
        let out = list;
        // A name bound once to a tuple of the actor's functions (`h = (&f, &g)`): called, it tries
        // their clauses in order, each forwarding to its function; read, it's the tuple
        // (notes/overloads-are-tuples-2026-12-15.md, "Tuples of functions as values").
        for (const s of list.filter(x => undeclaredBind(x) && ofFns(x.value))) {
          if (list.filter(x => undeclaredBind(x) && x.name === s.name).length !== 1) continue;
          const lifted = liftTuple(s.value, scope);
          const at = out.indexOf(s);
          out = out.map((x, i) => (i > at ? callsOf(x, s.name, lifted) : x));
          // Only called, it's no value: its bind goes.
          if (!out.some((x, i) => i > at && namesIn(x).has(s.name))) out = out.filter(x => x !== s);
        }
        for (const g of names) {
          const at = out.map((s, i) => (binds(s) && s.name === g ? i : -1)).filter(i => i >= 0);
          const fns = at.flatMap(i => fnsOf(out[i].value));
          if (!fns.length) continue;
          const first = at[0];
          // Read other than called after it's bound (\`&g\`, \`h = g\`), it's a value.
          const valueRead = (node) => !!node && typeof node === 'object' && (Array.isArray(node) ? node.some(valueRead)
            : node.type === 'Function' && (node.params || []).some(p => p.name === g) ? false
            : node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && node.callee.name === g ? valueRead(node.args)
            : ((node.type === 'Identifier' || node.type === 'FnRef') && node.name === g) || Object.entries(node).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && valueRead(v)));
          // A clause is added only before any reference to it (notes/overload-extended-before-reference-2026-12-18.md).
          for (const k of at.slice(1)) {
            const ref = out.slice(first + 1, k).filter((x, i) => !at.includes(first + 1 + i)).map(x => referenceTo(x, g)).find(Boolean);
            if (ref) throw new Error(overloadExtendedError(g, ref));
          }
          const lifted = liftOverload(fns, scope, false, out.some((s, i) => i > first && !at.includes(i) && valueRead(s)));
          // Captured where it's bound: each name it reads, in its cell (not a write of the function's).
          const stores = [...(lifted.cells || [])].map(([x, cell]) => ({ ...AST.setStatement(cell, AST.identifier(x)), capture: true }));
          out = out.flatMap((s, i) => (i === first ? stores : at.includes(i) ? [] : i > first ? [rename(s, g, lifted)] : [s]));
        }
        return out;
      };
      const lift = (node, scope) => {
        if (!node || typeof node !== 'object') return node;
        if (Array.isArray(node)) {
          const list = node.some(s => undeclaredBind(s)) ? settleList(node, scope) : node;
          const out = list.map(x => lift(x, scope));
          return out.some((x, i) => x !== node[i]) || list !== node ? out : node;
        }
        if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Function') {
          const lifted = liftOverload(fnsOf(node.callee), scope, true);
          return callOf({ ...node, args: lift(node.args, scope) }, lifted);
        }
        if (isGroup(node)) return asValue(liftOverload(node.clauses, scope, false), 'An overload in parens');
        if (node.type === 'Function') {
          const inner = scopeOf(node.params, node.body ?? node.expr, scope);
          const body = node.body ? lift(node.body, inner) : node.body;
          const expr = node.expr ? lift(node.expr, inner) : node.expr;
          return body === node.body && expr === node.expr ? node : { ...node, body, ...(node.expr !== undefined && { expr }) };
        }
        // A node is copied only when something under it is lifted: the rest (encoded
        // types among them, which compare by identity) stay as they are.
        let out = node;
        for (const [k, v] of Object.entries(node)) {
          if (k === 'loc' || !v || typeof v !== 'object') continue;
          const lifted = lift(v, scope);
          if (lifted !== v) { if (out === node) out = { ...node }; out[k] = lifted; }
        }
        return out;
      };
      // One of the file's own, bound once to a tuple of its functions: its calls in a function
      // that doesn't bind the name itself.
      for (const s of (actor.initBody || []).filter(x => x?.type === 'StateAssign' && ofFns(x.value))) {
        if ((actor.initBody || []).filter(x => x?.name === s.name).length !== 1 || (actor.stateVarDecls || []).some(v => v.name === s.name && v.isRef)) continue;
        const lifted = liftTuple(s.value, new Map());
        for (const fn of actor.functions) {
          if (!Array.isArray(fn.body) || scopeOf(fn.params, fn.body, new Map()).has(s.name)) continue;
          fn.body = callsOf(fn.body, s.name, lifted);
        }
      }
      // A file's own given a group (a cell's, `f *(Integer) -> (Text) = ( … )`): its value.
      if (Array.isArray(actor.initBody)) actor.initBody = actor.initBody.map(s => lift(s, new Map()));
      // The clauses lifted along the way are walked too: an overload in a clause's body.
      for (let i = 0; i < (actor.functions || []).length; i++) {
        const fn = actor.functions[i];
        if (!Array.isArray(fn.body)) continue;
        fn.body = lift(fn.body, scopeOf(fn.params, fn.body, new Map()));
      }
    }
  }

  // An `if` with statements after it, whose branches never leave (no `return`, label
  // exit or silent end), is a statement: it runs for its branches' effects, in place.
  // One that leaves is a guard, and a tail one is the body's value.
  function settleStatementIfs(program) {
    const leaves = (node) => !!node && typeof node === 'object' && node.type !== 'Function'
      && (['Return', 'Reply', 'SilentTerminator', 'LabelInvoke'].includes(node.type)
        || Object.entries(node).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && leaves(v)));
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      for (const [k, v] of Object.entries(node)) {
        if ((k === 'body' || k === 'initBody') && Array.isArray(v)) {
          for (let i = 0; i < v.length - 1; i++) {
            const st = v[i];
            if (st?.type === 'ImplicitReturn' && st.expr?.type === 'IfExpr' && !leaves(st.expr)) v[i] = { ...st, type: 'ExprStatement' };
          }
        }
        if (v && typeof v === 'object') visit(v);
      }
    };
    visit(program.actors);
  }

  // A type name in scope is reserved: no param may share it. So a lone name
  // after a named param's colon (`key: X`) is the type X when one is in scope,
  // and otherwise the param's local name (untyped). In scope: built-ins, the
  // file's types and classes (coercions included), and every name the
  // header binds.
  // A destructure in an actor's body (a file's, a class's) binds each name as a cell, as
  // \`a = f()\` does. The value is held once, in a cell of its own (a local of the body would
  // end at the first cell set, on rust); each cell is set from a private function of the actor
  // that takes that value apart as a function's body would and replies with its one name.
  function lowerBodyDestructures() {
    bodyDestructures.forEach(({ at, initBody, stateVarDecls, functions }, k) => {
      const { stmt } = at;
      // \`...t = v\`: the cell holds v whole, as the held value of any other destructure is held,
      // typed by it (src/typing.js): its slots' types.
      if (stmt.holdsTuple && stmt.pattern.length === 1 && stmt.pattern[0].rest) {
        stateVarDecls.push({ name: stmt.pattern[0].name, typeName: 'Anything', typeUnknown: true, isRef: false });
        initBody.splice(initBody.indexOf(at), 1, AST.stateAssign(stmt.pattern[0].name, stmt.source, { isRef: false }));
        return;
      }
      const held = `d${k}__body`;
      // The taker's locals are renamed, as the cells have the names; a named item keeps its key.
      const bare = (name) => name.replace(/^[@#]/, '');
      const local = (name) => `${bare(name)}__body`;
      const pattern = () => stmt.pattern.map(({ cell, ...q }) => {
        if (!q.name || q.discard) return { ...q };
        // Each keeps the name written, for a message about it (src/validate.js).
        if (q.named && q.key === undefined) {
          const { named, ...rest } = q;
          return { ...rest, key: q.name, name: local(q.name), shownName: q.name };
        }
        return { ...q, name: local(q.name), shownName: q.name };
      });
      // A source that names a cell (\`a, b = o\`, \`a, b = ...v\`) is read where it is, so the
      // destructure is checked as a function's body is: a type's value only from its spread.
      // Any other is held first; a spread of one holds the value, and is read back by spread.
      const spread = stmt.source?.type === 'SpreadRead';
      const inner = spread ? stmt.source.expr : stmt.source;
      const named = inner?.type === 'Identifier';
      const from = named ? stmt.source : spread ? { ...stmt.source, expr: AST.identifier(held) } : AST.identifier(held);
      const sets = [];
      for (const p of stmt.pattern.filter(p => p.name && !p.discard)) {
        const taker = `d${k}_${bare(p.name)}__body`;
        const isRef = !!p.cell;
        functions.push(AST.functionDecl(taker, [], [
          { ...stmt, pattern: pattern(), source: structuredClone(from) },
          AST.implicitReturn(AST.identifier(local(p.name)), p.type || null),
        ]));
        stateVarDecls.push({ name: p.name, typeName: p.type || 'Anything', ...(!p.type && { typeUnknown: true }), isRef });
        sets.push(AST.stateAssign(p.name, AST.functionCallExpr(AST.identifier(taker), []), { isRef }));
      }
      if (named) {
        initBody.splice(initBody.indexOf(at), 1, ...sets);
        return;
      }
      // The held value, typed by it: a reply's slots' types.
      stateVarDecls.push({ name: held, typeName: 'Anything', typeUnknown: true, isRef: false });
      initBody.splice(initBody.indexOf(at), 1, AST.stateAssign(held, inner, { isRef: false }), ...sets);
    });
    // Its cells are made; the statement stays only to be checked (lowerCellDestructures skips it).
    for (const { at } of bodyDestructures) for (const q of at.stmt.pattern) delete q.cell;
  }

  // A destructure in a function's body whose items declare cells: each cell item takes its part
  // under a local of its own, and its cell is declared from it, as on a line of its own:
  //   a *Integer, b = k, 1      →   a__cell Integer, b = k, 1;  a *Integer = a__cell
  // Every value is read before any cell is declared. (An actor's level is lowerBodyDestructures'.)
  function lowerCellDestructures(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const stmt = node[i];
        if (stmt?.type === 'DestructureAssign' && stmt.pattern.some(q => q.cell)) {
          const cells = stmt.pattern.filter(q => q.cell);
          const pub = cells.find(q => q.name.startsWith('@'));
          if (pub) throw new Error(`'${pub.shown}': a public cell is declared at an actor's level, not in a function's body`);
          const hidden = (q) => `${q.name.replace(/^#/, '')}__cell`;
          // The local keeps the item's type, and its \`shown\` and \`cellName\`, so a message about
          // it names the item.
          const pattern = stmt.pattern.map(({ cell, ...q }) => (cell ? { ...q, name: hidden(q), cellName: q.name } : q));
          const decls = cells.map(q => AST.refDecl(q.name, q.type, AST.identifier(hidden(q))));
          node.splice(i, 1, { ...stmt, pattern }, ...decls);
          i += decls.length;
          continue;
        }
        lowerCellDestructures(stmt);
      }
      return;
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') lowerCellDestructures(v);
  }

  function resolveLoneNames(program) {
    const typeNames = declaredTypeNames(program);

    const resolve = (p, owner) => {
      if (!p || typeof p !== 'object') return;
      const typeField = p.type === 'FileParam' ? 'paramType' : 'type';
      if (p.typeOrLocal) {
        delete p.typeOrLocal;
        const lone = p[typeField];
        if (!typeNames.has(lone)) {
          p.key = p.name;
          p.name = lone;
          p[typeField] = p.defaultValue ? inferDefaultType(p.defaultValue) : null;
          checkRenamedUse(p, owner);
          if (!p[typeField] && owner?.type === 'FunctionDecl' && owner.name?.startsWith('@') && !owner.ofTypeBlock) {
            throw new Error(`Public function param '${p.key}: ${p.name}' requires a type annotation`);
          }
        }
      }
      if (p.name && typeNames.has(p.name)) {
        throw new Error(`Param '${p.name}' has the name of a type in scope — a type name is reserved; rename the param`);
      }
    };

    // `key: Intger` (a misspelt type) reads as a rename to the local `Intger`.
    // When the body uses `key` and never the local, say so.
    const checkRenamedUse = (p, owner) => {
      if (!owner) return;
      let keyUsed = false, localUsed = false;
      const scan = (node) => {
        if (!node || typeof node !== 'object' || (keyUsed && localUsed)) return;
        if (Array.isArray(node)) { node.forEach(scan); return; }
        if (node.type === 'Identifier' && node.name === p.key) keyUsed = true;
        for (const [k, v] of Object.entries(node)) {
          if (v === p.name && k !== 'type') localUsed = true;
          else if (v && typeof v === 'object') scan(v);
        }
      };
      for (const [k, v] of Object.entries(owner)) {
        if (k !== 'params' && k !== 'initParams') scan(v);
      }
      if (keyUsed && !localUsed) {
        throw new Error(`'${p.name}' is not declared or imported, so '${p.key}: ${p.name}' names the param's local '${p.name}' and leaves '${p.key}' unbound. Import the type, or rename the local`);
      }
    };

    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      for (const key of ['params', 'initParams']) {
        if (Array.isArray(node[key])) for (const p of node[key]) resolve(p, node);
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
    };
    // Every header key is a path. A keyed entry with no type is resolved by
    // its key — a dependency: `HTML: Html`, `"./svc": Svc`, `limit: n`,
    // `limit:`. A typed one is a value supplied at construction.
    const fileActor = program.actors.find(a => !a.name);
    program.dependencies = program.dependencies.map(d => {
      if (d.type !== 'FileParam') return d;
      resolve(d, fileActor);
      if (d.positional || d.paramType || d.accessor) return d;
      typeNames.add(d.name);
      return AST.dependency(d.name, { path: d.key || d.name });
    });
    walk(program.actors);
    walk(program.types);
    // An alias of a `use("…")` names its dependency (src/validate.js renames it to
    // the entry), so a call through it is typed by it: `t = Thing(a: 5)`.
    const aliases = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(aliases); return; }
      if (typeof node.name === 'string' && node.value?.type === 'Identifier' && node.value.fromUse) typeNames.add(node.name);
      for (const v of Object.values(node)) if (v && typeof v === 'object') aliases(v);
    };
    aliases(program.actors);

    // Bodies: a destructure's `key: X`, and types inferred from a call's
    // callee (`c = Counter()`, `@origin = Point(0, 0)`).
    const settle = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(settle); return; }
      if (node.type === 'DestructureAssign') {
        for (const item of node.pattern) {
          if (item.typeOrLocal) {
            delete item.typeOrLocal;
            if (!typeNames.has(item.type)) {
              item.key = item.name;
              item.name = item.type;
              item.type = null;
              delete item.named;
            }
          }
          if (item.name && typeNames.has(item.name)) {
            throw new Error(`Local '${item.name}' has the name of a type in scope — a type name is reserved; rename the local`);
          }
        }
      }
      if (node.typeFromCallee) {
        delete node.typeFromCallee;
        if (!typeNames.has(node.typeName)) {
          if (node.type === 'ImplicitReturn') node.typeName = null;
          // A call of a function: unless a later pass infers one, its type isn't known yet.
          else Object.assign(node, { typeName: 'Anything', typeUnknown: true });
        }
      }
      if (node.constantCallee) {
        const callee = node.constantCallee;
        delete node.constantCallee;
        if (!typeNames.has(callee)) {
          throw new Error(`'${node.name}' is public — only functions can be public. Use '->', '{', or '(params)' to define a function body, or remove the '@' for a private value.`);
        }
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') settle(v);
    };
    settle(program.actors);

    // Signatures with no body (a dependency's constructor profile) name no locals: a lone name there is the type.
    const clear = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(clear); return; }
      delete node.typeOrLocal;
      for (const v of Object.values(node)) if (v && typeof v === 'object') clear(v);
    };
    clear(program);
  }
}
