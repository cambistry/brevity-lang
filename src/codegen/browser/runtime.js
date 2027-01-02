/**
 * brevity.js core — discovers <script type="text/brevity"> tags,
 * compiles them via the standard extract/compile pipeline,
 * and returns descriptors carrying the source ref needed to derive
 * each actor's CAM address.
 *
 * boot()  — returns Array<{ id, src, ActorClass }> in document order
 * start() — compiles, instantiates, and wires up live actors
 */

import { domDocument, documentDocument, jsDocument, httpDocument, storageDocument, clockDocument, markdownDocument } from './dom_documents.js';
import { _bv_text_map, _bv_text_esc, _bv_text_unesc, _bv_re_of, _bv_lone_tag, _bv_arg_tags, _bv_malformed, _bv_plain, _bv_op_tys, _bv_from_wire, _bv_items, _bv_is_list_tag, _bv_list_tag, _bv_list_tags, _bv_list_one, _bv_op_in, _bv_op_out } from '../javascript/runtime/wire.js';
import { _addr_split as split, _addr_join as join, _addr_quote as quote, _addr_is_relative as isRelative, _addr_resolve as resolve, _addr_map_bracketed as mapBracketed, _addr_unbracket as unbracket, _addr_bad_address as badAddress } from '../wire_tokens.js';

const documentDI = 'use document\n';
// A file that declares its own DI or shape: a constructor form (delimited
// `*( ... ) [->] {`, `*{`, a lineal `*` alone on the first line), a whole-file
// `actor {`, or a `use` statement.
const hasHeader = (source) => {
  const s = source.trim();
  if (/^(\*\s*[{(]|actor\s*\{|\*[ \t]*(\n|$))/.test(s)) return true;
  return /^[ \t]*use\b/m.test(s);
};

// A script's address: from the page's root, without its extension (`src="/app.bv"` is `/app`).
const scriptAddress = (document, src) => new URL(src, document.baseURI || 'http://localhost/').pathname.replace(/\.[^/.]*$/, '');

// A file's path as one at `from` writes it in a `use`: `./lib` beside it, `../lib` a folder up.
function pathFrom(from, to) {
  const here = from.split('/').slice(0, -1);
  const there = to.split('/');
  let same = 0;
  while (same < here.length && same < there.length - 1 && here[same] === there[same]) same++;
  const up = here.length - same;
  return (up === 0 ? './' : '../'.repeat(up)) + there.slice(same).join('/');
}

export async function boot(document, { extract, compile, compileOptions = {}, implicitDI = false, fetch = globalThis.fetch }) {
  const scripts = document.querySelectorAll('script[type="text/brevity"]');
  const actors = [];
  // The documents of the scripts loaded so far, by address: a later one that uses one reads it,
  // as a file reads the files it uses.
  const loaded = [];

  for (const script of scripts) {
    let source;
    const src = script.getAttribute('src');
    const isExternal = Boolean(src);
    if (isExternal) {
      if (!fetch) throw new Error(`brevity.js: *(script src="${src}") requires fetch, but none is available`);
      const url = new URL(src, document.baseURI || 'http://localhost/');
      const res = await fetch(url.href);
      if (!res.ok) throw new Error(`brevity.js: failed to load ${url.href}: ${res.status}`);
      source = await res.text();
    } else {
      source = script.textContent;
    }
    if (!source || !source.trim()) continue;

    // Inline scripts in <head> get document DI auto-prepended, unless the
    // script declares its own DI or opens with a constructor form or `actor {`
    // (then it declares `use document` itself if it needs it).
    if (implicitDI && !isExternal && script.closest('head') && !hasHeader(source)) {
      source = documentDI + source;
    }

    // Each earlier script by its address and by the path this one would write for it.
    const here = isExternal ? scriptAddress(document, src) : null;
    const files = loaded.flatMap(({ addr, service }) => [{ path: addr, service }, ...(here ? [{ path: pathFrom(here, addr), service }] : [])]);
    const remotes = [...(compileOptions.remotes || []), ...files];
    const { ast, interface: made } = extract(source, { remotes });
    const output = compile(ast, { ...compileOptions, remotes, target: 'browser' });
    if (here) loaded.push({ addr: here, service: made.service });

    const dataUrl = `data:text/javascript;charset=utf-8,${encodeURIComponent(output)}`;
    const mod = await import(dataUrl);
    const ActorClass = mod.default;

    const id = script.id || script.getAttribute('id');
    actors.push({ id: id || null, src: src || null, ActorClass });
  }

  return actors;
}

// The host's service documents.
export { domDocument, documentDocument, jsDocument, httpDocument, storageDocument, clockDocument, markdownDocument };

// Accessor type maps — mirror of the HTML document's ops (dom_documents.js). Each
// accessor name maps to its declared return-type family, used by the
// runtime reader to decide between getAttribute (text), bare presence
// (boolean), or parseInt → BigInt (integer). Must stay in sync with the
// document; the document is the source of truth for callers, this
// is the source of truth for the runtime read.
const ELEMENT_ACCESSORS = {
  id: 'text', class: 'text', style: 'text', title: 'text', lang: 'text',
  dir: 'text', translate: 'text',
  hidden: 'boolean', tabindex: 'integer', accesskey: 'text',
  draggable: 'boolean', contenteditable: 'text',
  spellcheck: 'boolean', inert: 'boolean', autofocus: 'boolean',
  autocapitalize: 'text', autocorrect: 'text', inputmode: 'text',
  enterkeyhint: 'text', is: 'text', nonce: 'text', popover: 'text',
  slot: 'text', part: 'text', exportparts: 'text',
  itemid: 'text', itemprop: 'text', itemref: 'text',
  itemscope: 'boolean', itemtype: 'text',
  writingsuggestions: 'text', virtualkeyboardpolicy: 'text',
  aria: 'aria',
  class_list: 'classlist',
  dataset: 'dataset',
};

const TAG_ACCESSORS = {
  blockquote: { cite: 'text' },
  style: { media: 'text' },
  a: { href: 'text', target: 'text', rel: 'text', download: 'text', type: 'text', hreflang: 'text', ping: 'text', referrerpolicy: 'text' },
  ol: { type: 'text', start: 'integer', reversed: 'boolean' },
  li: { value: 'integer' },
  td: { colspan: 'integer', rowspan: 'integer', headers: 'text' },
  th: { colspan: 'integer', rowspan: 'integer', headers: 'text', scope: 'text', abbr: 'text' },
  form: { action: 'text', method: 'text', target: 'text', enctype: 'text', autocomplete: 'text', novalidate: 'boolean', name: 'text' },
  // An input's value and checked are what it holds now, typed or ticked: the DOM's properties.
  input: {
    type: 'text', name: 'text', value: 'live text', placeholder: 'text',
    required: 'boolean', disabled: 'boolean', readonly: 'boolean',
    min: 'text', max: 'text', step: 'text',
    minlength: 'integer', maxlength: 'integer', pattern: 'text', accept: 'text',
    multiple: 'boolean', checked: 'live boolean', autocomplete: 'text',
    list: 'text', src: 'text', alt: 'text', form: 'text',
    height: 'text', width: 'text', size: 'integer',
  },
  button: { type: 'text', name: 'text', value: 'text', disabled: 'boolean', form: 'text', formaction: 'text', formmethod: 'text', formnovalidate: 'boolean', formtarget: 'text' },
  select: { name: 'text', multiple: 'boolean', required: 'boolean', disabled: 'boolean', size: 'integer', autocomplete: 'text', form: 'text' },
  option: { value: 'text', selected: 'boolean', disabled: 'boolean', label: 'text' },
  textarea: { name: 'text', rows: 'integer', cols: 'integer', placeholder: 'text', required: 'boolean', disabled: 'boolean', readonly: 'boolean', minlength: 'integer', maxlength: 'integer', wrap: 'text', autocomplete: 'text', form: 'text' },
  label: { for: 'text', form: 'text' },
  img: { src: 'text', srcset: 'text', alt: 'text', width: 'text', height: 'text', sizes: 'text', loading: 'text', decoding: 'text', fetchpriority: 'text', crossorigin: 'text', referrerpolicy: 'text', usemap: 'text', ismap: 'boolean' },
  canvas: { width: 'text', height: 'text' },
  iframe: { src: 'text', srcdoc: 'text', name: 'text', sandbox: 'text', allow: 'text', allowfullscreen: 'boolean', loading: 'text', referrerpolicy: 'text', width: 'text', height: 'text' },
  details: { open: 'boolean', name: 'text' },
  dialog: { open: 'boolean' },
};

// Three-way element classification mirroring the HTML document's classes:
//   - void   → extends Element directly; no children, so no content writes
//   - text   → extends TextElement; children must be Texts
//   - parent → extends ParentElement; children are mixed
// Every element reads its content (inner_html, text_content, inner_text), as the DOM gives every
// element them: a void element's are "".
// Anything not listed in VOID_TAGS or TEXT_TAGS is treated as parent.
const VOID_TAGS = new Set(['br', 'hr', 'img', 'input']);
const TEXT_TAGS = new Set(['textarea', 'style']);

function tagClassification(tag) {
  if (VOID_TAGS.has(tag)) return 'void';
  if (TEXT_TAGS.has(tag)) return 'text';
  return 'parent';
}

// Element-level content + identity accessors. These read from DOM IDL
// properties, not attributes — `outerHTML`, `tagName`, etc. always exist
// on an Element, so no `hasAttribute` gating. Node-level identity readers
// (node_name, node_type, node_value) live on the Node surface and are
// dispatched separately.
const ELEMENT_PROP_ACCESSORS = {
  inner_html: 'innerhtml',
  text_content: 'textcontent',
  inner_text: 'innertext',
  outer_html: 'outerhtml',
  outer_text: 'outertext',
  tag_name: 'tagname',
  local_name: 'localname',
  namespace_uri: 'namespaceuri',
  prefix: 'prefix',
  has_attributes: 'hasattributes',
  get_attribute_names: 'getattributenames',
};

// Settable element fields. Each entry maps the document's snake_case name
// to (a) the DOM IDL property to write, (b) a coercion fn turning the wire
// value into the right JS type, and (c) whether the void classification
// should silently reject the write — content-bearing fields don't apply to
// <br>/<input>/etc. but scroll position does (the IDL property is just a
// no-op there). Read and set surfaces stay independent from
// ELEMENT_PROP_ACCESSORS so each can evolve on its own.
const ELEMENT_SETTERS = {
  inner_html:    { prop: 'innerHTML',   coerce: v => v == null ? '' : String(v), voidReject: true },
  text_content:  { prop: 'textContent', coerce: v => v == null ? '' : String(v), voidReject: true },
  inner_text:    { prop: 'innerText',   coerce: v => v == null ? '' : String(v), voidReject: true },
  scroll_top:    { prop: 'scrollTop',   coerce: v => v == null ? 0 : Number(v), voidReject: false },
  scroll_left:   { prop: 'scrollLeft',  coerce: v => v == null ? 0 : Number(v), voidReject: false },
};

const ARIA_ACCESSORS = {
  role: 'text', label: 'text', labelledby: 'text', describedby: 'text',
  description: 'text', details: 'text',
  hidden: 'boolean', disabled: 'boolean', readonly: 'boolean', required: 'boolean',
  invalid: 'text', errormessage: 'text', checked: 'text', pressed: 'text',
  selected: 'boolean', expanded: 'boolean', busy: 'boolean',
  live: 'text', atomic: 'boolean', relevant: 'text', current: 'text',
  haspopup: 'text', level: 'integer', modal: 'boolean',
  multiline: 'boolean', multiselectable: 'boolean', orientation: 'text',
  placeholder: 'text', sort: 'text',
  valuemax: 'decimal', valuemin: 'decimal', valuenow: 'decimal', valuetext: 'text',
  autocomplete: 'text', keyshortcuts: 'text', roledescription: 'text',
  activedescendant: 'text', controls: 'text', flowto: 'text', owns: 'text',
  colcount: 'integer', colindex: 'integer', colspan: 'integer',
  rowcount: 'integer', rowindex: 'integer', rowspan: 'integer',
  posinset: 'integer', setsize: 'integer',
};

// Read one element-level accessor. `hasAttribute` gates "absent" → null;
// otherwise we parse from the raw attribute string per the declared return
// type. Boolean attrs follow HTML's bare-presence convention (presence is
// true regardless of value-string). Integer attrs cross to BigInt — the
// codegen represents Brevity Integer as BigInt, so the receiver gets the
// type it expects without re-coercion.
function readElementAccessor(el, name, type) {
  if (!el.hasAttribute(name)) return null;
  const raw = el.getAttribute(name);
  if (type === 'boolean') return true;
  if (type === 'integer') {
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? BigInt(n) : null;
  }
  return raw;
}

// Aria reads use the `aria-` prefix (with `role` as the bare exception),
// and aria-* booleans use the "true"/"false" string convention rather than
// HTML's bare-presence form. Decimal accessors return JS Number — the
// receiving actor's BvDecimal.from at the type boundary handles wrapping.
function readAriaAccessor(el, name, type) {
  const attrName = name === 'role' ? 'role' : 'aria-' + name;
  if (!el.hasAttribute(attrName)) return null;
  const raw = el.getAttribute(attrName);
  if (type === 'boolean') return raw === 'true';
  if (type === 'integer') {
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? BigInt(n) : null;
  }
  if (type === 'decimal') {
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : null;
  }
  return raw;
}

// An address the page made and replies (an element's, a sub-rep's): its token, `#<…>`, as the
// wire has it. Marked, so a reply tells it from a Text that reads `#<…>` (hostTag).
class HostAddress {
  constructor(token) { this.token = token; }
}
const hostAddress = (addr) => new HostAddress('#<' + addr + '>');

export async function start(document, { extract, compile, compileOptions = {}, fetch = globalThis.fetch, fileActorArgs = [] }) {
  const browserOptions = {
    ...compileOptions,
    remotes: [
      ...(compileOptions.remotes || []),
      { path: 'document', service: documentDocument },
      { path: 'HTML', service: domDocument },
      { path: 'JS', service: jsDocument },
      { path: 'HTTP', service: httpDocument },
      { path: 'Storage', service: storageDocument },
      { path: 'Clock', service: clockDocument },
      { path: 'Markdown', service: markdownDocument },
    ],
  };
  const classes = await boot(document, { extract, compile, compileOptions: browserOptions, implicitDI: true, fetch });
  const addresses = new Map();
  const elements = new Map();
  // Reverse lookup: DOM Node → its registered actor address (global form,
  // e.g. `HTML:div:3`). Populated whenever we mint an actor for a Node.
  // Traversal accessors consult this before minting on-the-fly so the same
  // DOM Node always surfaces the same wire token (identity preservation).
  const nodeToAddr = new Map();

  // ── HTML service — element constructors ───────────────────────────────────
  // Per-tag counters: each tag (div, p, span, …) numbers independently from 1,
  // so the address `HTML:div:1` and `HTML:p:1` refer to distinct elements.
  // Text and Comment nodes also use this map under keys `text` / `comment`.
  const tagCounters = new Map();
  // Per-element subscription bookkeeping (built inside registerElementActor)
  // is also indexed by addr so identity-preserving re-lookups can recover it.
  const elemSubsByAddr = new Map();

  let subCounter = 0;

  // Sub-reps (Aria, ClassList, Dataset) are addressable views backed by the
  // same DOM Element. Each call to `el.aria()` / `.class_list()` / `.dataset()`
  // should return the SAME wire token across calls so two callers querying
  // the same element get the same actor — matches the identity-preservation
  // story for tree traversal. `kind` namespaces the per-element map so a
  // single Element can carry distinct sub-reps without collision.
  const subRepCounters = { aria: 0, classlist: 0, dataset: 0 };
  const subRepsByElement = new Map(); // Element → { kind → addr }

  // A node's self-return has the shape of its reply to `$new`: its address as
  // the reply's one value, its class as its tag. A node's address is
  // `HTML:kind:N`, and its class is `HTML:kind`.
  function selfReply(addr) {
    return { re: '#<' + addr + '>', 'ty': addr.replace(/:[0-9]+$/, '') };
  }

  // A public op travels bare: anything but an intrinsic (`$set`), a protected
  // (`~x`) or a private (`#x`) name.
  function isPublicOp(opName) {
    return opName !== '' && !/^[$~#]/.test(opName);
  }

  // The field a `$set` names: the last token of its `to`, relative to us.
  function fieldOf(to) {
    if (typeof to !== 'string' || to === '') return null;
    try { return split(to).pop() ?? null; } catch { return null; }
  }

  function getOrMintSubRep(kind, el, attachHandler) {
    let perEl = subRepsByElement.get(el);
    if (perEl) {
      const existing = perEl.get(kind);
      if (existing) return existing;
    } else {
      perEl = new Map();
      subRepsByElement.set(el, perEl);
    }
    const idx = ++subRepCounters[kind];
    const addr = `HTML:${kind}:${idx}`;
    const localAddr = `:${kind}:${idx}`;
    elements.set(addr, el);
    elements.set(localAddr, el);
    perEl.set(kind, addr);
    addresses.set(addr, attachHandler(addr));
    return addr;
  }

  // Aria sub-rep: every accessor reads aria-* attributes off `el` live;
  // no storage of its own. Wire address `HTML:aria:N` (global) +
  // `:aria:N` (local) routes through standard dispatch.
  function registerAriaSubRep(el) {
    return getOrMintSubRep('aria', el, addr => msg => {
      const { id, op, fr: from } = msg;
      const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
      try {
        if (typeof opName !== 'string' || !isPublicOp(opName)) return;
        const accessorName = opName;
        const type = ARIA_ACCESSORS[accessorName];
        if (!type) return;
        const value = readAriaAccessor(el, accessorName, type);
        Promise.resolve().then(() => route({ id, ...hostRe(value), fr: addr, to: from }));
      } catch {
        if (typeof opName === 'string' && opName.length > 0) {
          Promise.resolve().then(() => route({ id, ex: { [opName]: 'error' }, fr: addr, to: from }));
        }
      }
    });
  }

  // ClassList sub-rep — wraps `el.classList` (DOMTokenList). Every method
  // delegates straight through; dedup is handled by getOrMintSubRep so two
  // calls of `el.class_list()` return the same wire token.
  function registerClassListSubRep(el) {
    return getOrMintSubRep('classlist', el, addr => msg => {
      const { id, op, fr: from } = msg;
      const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
      try {
        // `set value: (Text)` — held as `{op: [[v], '$set'], to: ':value'}` (inward).
        if (opName === '$set') {
          const sel = typeof msg.to === 'string' ? msg.to : '';
          const fieldName = fieldOf(sel);
          if (fieldName !== 'value') return;
          const value = setValue(op, msg.ty);
          el.classList.value = value == null ? '' : String(value);
          Promise.resolve().then(() => route({ id, ...selfReply(addr), fr: addr, to: from }));
          return;
        }
        if (typeof opName !== 'string' || !isPublicOp(opName)) return;
        const accessorName = opName;
        const payload = argsOf(op, msg.ty);
        switch (accessorName) {
          case 'length': {
            Promise.resolve().then(() => route({ id, ...hostRe(BigInt(el.classList.length)), fr: addr, to: from }));
            return;
          }
          case 'value': {
            Promise.resolve().then(() => route({ id, ...hostRe(el.classList.value), fr: addr, to: from }));
            return;
          }
          case 'item': {
            const idx = extractSingle(payload, 'index');
            const i = typeof idx === 'bigint' ? Number(idx) : Number(idx);
            Promise.resolve().then(() => route({ id, ...hostRe(el.classList.item(i)), fr: addr, to: from }));
            return;
          }
          case 'contains': {
            const token = extractSingle(payload, 'token');
            const result = typeof token === 'string' ? el.classList.contains(token) : false;
            Promise.resolve().then(() => route({ id, ...hostRe(result), fr: addr, to: from }));
            return;
          }
          case 'add!': {
            const tokens = tokensFromPayload(payload);
            el.classList.add(...tokens);
            Promise.resolve().then(() => route({ id, ...selfReply(addr), fr: addr, to: from }));
            return;
          }
          case 'remove!': {
            const tokens = tokensFromPayload(payload);
            el.classList.remove(...tokens);
            Promise.resolve().then(() => route({ id, ...selfReply(addr), fr: addr, to: from }));
            return;
          }
          case 'toggle!': {
            // Returns the new presence state (Boolean), not self — useful
            // information that the spec deliberately surfaces.
            let token = null, force;
            if (Array.isArray(payload)) { token = payload[0]; if (payload.length > 1) force = payload[1]; }
            else if (payload && typeof payload === 'object') { token = payload.token; if ('force' in payload) force = payload.force; }
            if (typeof token !== 'string') return;
            const result = typeof force === 'boolean' ? el.classList.toggle(token, force) : el.classList.toggle(token);
            Promise.resolve().then(() => route({ id, ...hostRe(result), fr: addr, to: from }));
            return;
          }
          case 'replace!': {
            // Returns whether the swap happened; if `old` isn't present,
            // returns false (and no insertion occurs, per spec).
            let oldTok = null, newTok = null;
            if (Array.isArray(payload)) { oldTok = payload[0]; newTok = payload[1]; }
            else if (payload && typeof payload === 'object') { oldTok = payload.old_token; newTok = payload.new_token; }
            if (typeof oldTok !== 'string' || typeof newTok !== 'string') return;
            const result = el.classList.replace(oldTok, newTok);
            Promise.resolve().then(() => route({ id, ...hostRe(result), fr: addr, to: from }));
            return;
          }
        }
      } catch {
        if (typeof opName === 'string' && opName.length > 0) {
          Promise.resolve().then(() => route({ id, ex: { [opName]: 'error' }, fr: addr, to: from }));
        }
      }
    });
  }

  // Dataset sub-rep — wraps `el.dataset` (DOMStringMap). The DOM proxy
  // already handles camelCase ↔ kebab-case translation (e.g.,
  // `dataset.fooBar` ↔ `data-foo-bar`), so callers pass camelCase keys
  // and the runtime forwards them verbatim.
  function registerDatasetSubRep(el) {
    return getOrMintSubRep('dataset', el, addr => msg => {
      const { id, op, fr: from } = msg;
      const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
      try {
        if (typeof opName !== 'string' || !isPublicOp(opName)) return;
        const accessorName = opName;
        const payload = argsOf(op, msg.ty);
        switch (accessorName) {
          case 'size': {
            Promise.resolve().then(() => route({ id, ...hostRe(BigInt(Object.keys(el.dataset).length)), fr: addr, to: from }));
            return;
          }
          case 'has': {
            const key = extractSingle(payload, 'key');
            const result = typeof key === 'string' ? key in el.dataset : false;
            Promise.resolve().then(() => route({ id, ...hostRe(result), fr: addr, to: from }));
            return;
          }
          case 'get': {
            const key = extractSingle(payload, 'key');
            // DOMStringMap returns undefined for missing keys; normalize to null.
            const v = typeof key === 'string' ? el.dataset[key] : undefined;
            Promise.resolve().then(() => route({ id, ...hostRe(v == null ? null : v), fr: addr, to: from }));
            return;
          }
          case 'put!': {
            // Named `put!` (rather than `set!`) avoids collision with the
            // `set` keyword used by the field-set wire form on element
            // accessors. JS dataset has no native verb here — `put!`
            // mirrors map-like APIs and reads naturally at call sites.
            let key = null, value = null;
            if (Array.isArray(payload)) { key = payload[0]; value = payload[1]; }
            else if (payload && typeof payload === 'object') { key = payload.key; value = payload.value; }
            if (typeof key !== 'string' || typeof value !== 'string') return;
            el.dataset[key] = value;
            Promise.resolve().then(() => route({ id, ...selfReply(addr), fr: addr, to: from }));
            return;
          }
          case 'remove!': {
            const key = extractSingle(payload, 'key');
            if (typeof key === 'string') delete el.dataset[key];
            Promise.resolve().then(() => route({ id, ...selfReply(addr), fr: addr, to: from }));
            return;
          }
          case 'keys': {
            Promise.resolve().then(() => route({ id, ...hostRe(Object.keys(el.dataset)), fr: addr, to: from }));
            return;
          }
          case 'values': {
            Promise.resolve().then(() => route({ id, ...hostRe(Object.values(el.dataset)), fr: addr, to: from }));
            return;
          }
          case 'entries': {
            const out = Object.entries(el.dataset).map(([k, v]) => ({ key: k, value: v }));
            Promise.resolve().then(() => route({ id, ...hostRe(out), fr: addr, to: from }));
            return;
          }
        }
      } catch {
        if (typeof opName === 'string' && opName.length > 0) {
          Promise.resolve().then(() => route({ id, ex: { [opName]: 'error' }, fr: addr, to: from }));
        }
      }
    });
  }

  // Pull tokens from a payload that may carry a single string positional,
  // a single List positional, or a named `:tokens` list. Filters to
  // strings so a malformed entry can't crash classList.add.
  function tokensFromPayload(payload) {
    if (Array.isArray(payload)) {
      const v = payload[0];
      if (typeof v === 'string') return [v];
      if (Array.isArray(v)) return v.filter(s => typeof s === 'string');
    }
    if (payload && typeof payload === 'object' && Array.isArray(payload.tokens)) {
      return payload.tokens.filter(s => typeof s === 'string');
    }
    return [];
  }

  // Mint a fresh HTML element address (per-tag counter) and register its
  // actor handler. Elements are registered in the shared `elements` map
  // under BOTH their global form (`HTML:tag:N`) and local form (`:tag:N`).
  // External lookups (e.g., document.body.append! receiving a `#<HTML:p:1>`
  // reference from another subsystem) use the global form; HTML-internal
  // lookups after strip-on-hop (where the `HTML` alias has been stripped
  // from embedded payload tokens) use the local form. The two keys are
  // disjoint — HTML element local addresses are `:tag:N` (tag token and
  // number token), while closure addresses are `:@N` — so they can coexist
  // in a single map.
  function registerElementActor(tag, el) {
    const existing = nodeToAddr.get(el);
    if (existing) return { addr: existing, elemSubs: elemSubsByAddr.get(existing) || new Map() };
    const idx = (tagCounters.get(tag) || 0) + 1;
    tagCounters.set(tag, idx);
    const addr = `HTML:${tag}:${idx}`;
    const localAddr = `:${tag}:${idx}`;
    const elemSubs = new Map();
    elemSubsByAddr.set(addr, elemSubs);
    elements.set(addr, el);
    elements.set(localAddr, el);
    nodeToAddr.set(el, addr);
    addresses.set(addr, elemMsg => {
      const { id: eid, op: eop, fr: efrom, re: eRe } = elemMsg;
      const eopName = typeof eop === 'string' ? eop : (Array.isArray(eop) ? eop[eop.length - 1] : null);
      try {
        // A reply's one value fills the slot: its value, by its lone tag, or the first of its list.
        if ('re' in elemMsg && elemSubs.has(eid)) {
          const target = elemSubs.get(eid);
          // Ended, its element off the page: what was on its way says nothing.
          if (target.ended) return;
          const val = _bv_re_of(eRe, elemMsg.ty)[0];
          if (target.range) {
            // A hole's reply fills its place: an element, a Text, or a List of them, by its tag.
            const nodes = childNodes(val, _bv_lone_tag(elemMsg.ty) ? elemMsg.ty : undefined);
            const [only] = target.range.nodes;
            if (nodes.length === 1 && nodes[0].nodeType === 3 && target.range.nodes.length === 1 && only.nodeType === 3) only.nodeValue = nodes[0].nodeValue;
            else replaceChildRange(target.range, nodes);
          } else if (target.parts) {
            // A part of a live value: the value is its parts joined.
            target.parts[target.at] = val == null ? '' : String(val);
            applyDomAttribute(el, target.attrName, target.parts.join(''));
          } else {
            applyDomAttribute(el, target.attrName, val);
          }
          return;
        }
        const cls = tagClassification(tag);
        // Bare `set` op carries the field in `to`. Held as
        // `{op: [[v], '$set'], to: '<addr>:<field>'}`; route() hands it to us
        // as `to: ':<field>'`. Maps to a DOM IDL property write per
        // ELEMENT_SETTERS, then replies `self`; one-way, `$set.`, replies nothing
        // (notes/writes-are-one-way-2026-12-07.md). Our own address is no field.
        if (eopName === '$set' || eopName === '$set.') {
          const sel = typeof elemMsg.to === 'string' && elemMsg.to !== addr ? elemMsg.to : '';
          const fieldName = fieldOf(sel);
          const setter = fieldName && ELEMENT_SETTERS[fieldName];
          if (!setter) return;
          if (setter.voidReject && cls === 'void') return;
          const value = setValue(eop, elemMsg.ty);
          el[setter.prop] = setter.coerce(value);
          if (eopName === '$set') Promise.resolve().then(() => route({
            id: eid, ...selfReply(addr), fr: addr, to: efrom,
          }));
          return;
        }
        if (typeof eopName !== 'string' || !isPublicOp(eopName)) return;
        // Mutators end with `!`. They mutate the DOM and reply with `self`,
        // so the caller can chain. Dispatched before the accessor pyramid
        // so that mutator names don't collide with accessor names sharing
        // the same op surface.
        if (eopName.endsWith('!')) {
          const payload = argsOf(eop, elemMsg.ty);
          if (handleElementMutator(tag, cls, el, eopName, payload)) {
            Promise.resolve().then(() => route({
              id: eid, ...selfReply(addr), fr: addr, to: efrom,
            }));
          }
          return;
        }
        const accessorName = eopName;
        // Generic-attribute readers carry a payload (the attribute name).
        // They live on the Element layer and apply to every classification.
        if (accessorName === 'get_attribute' || accessorName === 'has_attribute') {
          const payload = argsOf(eop, elemMsg.ty);
          const name = extractSingle(payload, 'name');
          if (typeof name !== 'string') return;
          const value = accessorName === 'get_attribute'
            ? (el.hasAttribute(name) ? el.getAttribute(name) : null)
            : el.hasAttribute(name);
          Promise.resolve().then(() => route({ id: eid, ...hostRe(value), fr: addr, to: efrom }));
          return;
        }
        // Selector-based queries (querySelector / closest / matches /
        // getElementsBy*). Lives between attribute readers and traversal so
        // its payload-bearing branches can't be shadowed by zero-arg names.
        const queryValue = readQueryAccessor(el, accessorName, eop, elemMsg.ty);
        if (queryValue !== undefined) {
          Promise.resolve().then(() => route({ id: eid, ...hostRe(queryValue), fr: addr, to: efrom }));
          return;
        }
        // Tree traversal: Node-level (parent_node/child_nodes/etc.) plus
        // Element-narrowed (children/first_element_child/etc.). Each
        // returns `undefined` when the name isn't part of its surface,
        // letting the next layer try.
        const traversalValue = readElementTraversal(el, accessorName);
        if (traversalValue !== undefined) {
          Promise.resolve().then(() => route({ id: eid, ...hostRe(traversalValue), fr: addr, to: efrom }));
          return;
        }
        const geometryValue = readElementGeometry(el, accessorName);
        if (geometryValue !== undefined) {
          Promise.resolve().then(() => route({ id: eid, ...hostRe(geometryValue), fr: addr, to: efrom }));
          return;
        }
        const nodeValue = readNodeAccessor(el, accessorName, eop, elemMsg.ty);
        if (nodeValue !== undefined) {
          Promise.resolve().then(() => route({ id: eid, ...hostRe(nodeValue), fr: addr, to: efrom }));
          return;
        }
        // Lookup mirrors the document's inheritance: the tag's own ops win, then Element's.
        const tagOwn = TAG_ACCESSORS[tag] || {};
        const type = tagOwn[accessorName]
          || ELEMENT_PROP_ACCESSORS[accessorName]
          || ELEMENT_ACCESSORS[accessorName];
        if (!type) return;
        let value;
        if (type === 'aria') {
          value = hasAnyAriaAttribute(el) ? hostAddress(registerAriaSubRep(el)) : null;
        } else if (type === 'classlist') {
          // Always present on every Element — never null.
          value = hostAddress(registerClassListSubRep(el));
        } else if (type === 'dataset') {
          // Always present on every Element — never null.
          value = hostAddress(registerDatasetSubRep(el));
        } else if (type === 'innerhtml')      value = el.innerHTML;
        else if  (type === 'textcontent')     value = el.textContent;
        else if  (type === 'innertext')       value = el.innerText;
        else if  (type === 'outerhtml')       value = el.outerHTML;
        else if  (type === 'outertext')       value = el.outerText;
        else if  (type === 'tagname')         value = el.tagName;
        else if  (type === 'localname')       value = el.localName;
        else if  (type === 'namespaceuri')    value = el.namespaceURI;
        else if  (type === 'prefix')          value = el.prefix;
        else if  (type === 'hasattributes')   value = el.hasAttributes();
        else if  (type === 'getattributenames') value = el.getAttributeNames();
        else if  (type === 'live text')       value = el.value;
        else if  (type === 'live boolean')    value = el.checked;
        else value = readElementAccessor(el, accessorName, type);
        Promise.resolve().then(() => route({ id: eid, ...hostRe(value), fr: addr, to: efrom }));
      } catch {
        // Any DOM-thrown error (e.g. invalid CSS selector for query_selector,
        // failed appendChild on a circular tree, etc.) becomes an `ex`-shaped
        // reply per the JS-class convention. Key is the @-prefixed op name.
        if (typeof eopName === 'string' && eopName.length > 0) {
          Promise.resolve().then(() => route({ id: eid, ex: { [eopName]: 'error' }, fr: addr, to: efrom }));
        }
      }
    });
    return { addr, elemSubs };
  }

  // The `aria()` accessor returns null when the element has no aria
  // surface at all; otherwise it mints (or returns) an Aria sub-rep. We
  // probe presence by scanning the attribute list for any aria-* entry
  // (or the bare `role` attribute) — same set the constructor maps from
  // the Aria bucket on the way in.
  function hasAnyAriaAttribute(el) {
    for (const attr of el.attributes) {
      if (attr.name === 'role' || attr.name.startsWith('aria-')) return true;
    }
    return false;
  }

  // Convert a DOM Node into its wire token (`#<...>`), preferring an
  // existing registered address. On-demand minting handles Nodes that
  // entered the tree without going through brevity (e.g., parsed by
  // innerHTML, pre-existing <body> content). Returns null for absent
  // input or unsupported node types.
  function addrForNode(node) {
    if (!node) return null;
    if (node === document) return 'document';
    const existing = nodeToAddr.get(node);
    if (existing) return existing;
    if (node.nodeType === 1) {
      const { addr } = registerElementActor(node.localName, node);
      return addr;
    }
    if (node.nodeType === 3) return registerTextNodeActor(node);
    if (node.nodeType === 8) return registerCommentNodeActor(node);
    // Document (9), DocumentFragment (11), ShadowRoot, others — no actor.
    return null;
  }

  function tokenForNode(node) {
    const addr = addrForNode(node);
    return addr == null ? null : hostAddress(addr);
  }

  // Register a non-Element node (text/comment). They share the Node-level
  // dispatch surface — no Element body, no attribute reads, no mutators.
  function registerNonElementNodeActor(kind, node) {
    const existing = nodeToAddr.get(node);
    if (existing) return existing;
    const idx = (tagCounters.get(kind) || 0) + 1;
    tagCounters.set(kind, idx);
    const addr = `HTML:${kind}:${idx}`;
    const localAddr = `:${kind}:${idx}`;
    elements.set(addr, node);
    elements.set(localAddr, node);
    nodeToAddr.set(node, addr);
    addresses.set(addr, msg => {
      const { id, op, fr: from } = msg;
      const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
      try {
        // Bare `set` directed at the node itself (no field selector in `to`)
        // writes through to nodeValue. Held as `{op: [[v], '$set'], to:
        // '<addr>'}`: route() delivers it here with
        // `to: undefined`. Distinct from the element field-set form, which
        // carries `to: ':<field>'`. Text and Comment have nodeValue as
        // their natural settable surface; Element/Document don't accept
        // bare set (semantically ambiguous for elements, no nodeValue
        // meaning for the document).
        if (opName === '$set') {
          // Our own address is the node itself; anything under it is a field.
          const sel = typeof msg.to === 'string' && msg.to !== addr ? msg.to : '';
          if (sel) return; // field-targeted set — none declared on these kinds
          const value = setValue(op, msg.ty);
          node.nodeValue = value == null ? '' : String(value);
          Promise.resolve().then(() => route({ id, ...selfReply(addr), fr: addr, to: from }));
          return;
        }
        if (typeof opName !== 'string' || !isPublicOp(opName)) return;
        // Node-level mutators (currently just `normalize!`). On non-element
        // nodes the call is a spec no-op (no children to merge) but still
        // replies self so chaining works uniformly across node kinds.
        if (opName === 'normalize!') {
          node.normalize();
          Promise.resolve().then(() => route({ id, ...selfReply(addr), fr: addr, to: from }));
          return;
        }
        const accessorName = opName;
        const result = readNodeAccessor(node, accessorName, op, msg.ty);
        if (result === undefined) return;
        Promise.resolve().then(() => route({ id, ...hostRe(result), fr: addr, to: from }));
      } catch {
        if (typeof opName === 'string' && opName.length > 0) {
          Promise.resolve().then(() => route({ id, ex: { [opName]: 'error' }, fr: addr, to: from }));
        }
      }
    });
    return addr;
  }
  function registerTextNodeActor(node)    { return registerNonElementNodeActor('text', node); }
  function registerCommentNodeActor(node) { return registerNonElementNodeActor('comment', node); }

  // Shared Node-level accessors. Returns the reply value, or `undefined`
  // when the accessor isn't recognised on the Node surface (caller stays
  // silent, mirroring missing-accessor behaviour elsewhere). `op` is the
  // raw op so contains/compare_document_position can read their payload.
  function readNodeAccessor(node, accessorName, op, ty) {
    switch (accessorName) {
      case 'node_name':       return node.nodeName;
      case 'node_type':       return BigInt(node.nodeType);
      case 'node_value':      return node.nodeValue;
      case 'is_connected':    return node.isConnected;
      case 'parent_node':     return tokenForNode(node.parentNode);
      case 'parent_element':  return tokenForNode(node.parentElement);
      case 'first_child':     return tokenForNode(node.firstChild);
      case 'last_child':      return tokenForNode(node.lastChild);
      case 'next_sibling':    return tokenForNode(node.nextSibling);
      case 'previous_sibling':return tokenForNode(node.previousSibling);
      case 'owner_document':  return tokenForNode(node.ownerDocument);
      case 'get_root_node':   return tokenForNode(node.getRootNode());
      case 'child_nodes': {
        const out = [];
        for (const c of node.childNodes) { const t = tokenForNode(c); if (t) out.push(t); }
        return out;
      }
      case 'contains': {
        const payload = argsOf(op, ty);
        const other = extractSingle(payload, 'other');
        return other instanceof Node ? node.contains(other) : false;
      }
      case 'compare_document_position': {
        const payload = argsOf(op, ty);
        const other = extractSingle(payload, 'other');
        return other instanceof Node ? BigInt(node.compareDocumentPosition(other)) : null;
      }
      case 'clone_node': {
        // The clone is a fresh DOM Node; addrForNode mints a new actor for
        // it on first lookup, so two consecutive clone_node() calls return
        // distinct addresses (not identity-preserving by design — clones
        // are different nodes).
        const payload = argsOf(op, ty);
        const deep = extractSingle(payload, 'deep');
        return tokenForNode(node.cloneNode(typeof deep === 'boolean' ? deep : false));
      }
      case 'is_equal_node': {
        const payload = argsOf(op, ty);
        const other = extractSingle(payload, 'other');
        return other instanceof Node ? node.isEqualNode(other) : false;
      }
      case 'is_same_node': {
        const payload = argsOf(op, ty);
        const other = extractSingle(payload, 'other');
        return other instanceof Node ? node.isSameNode(other) : false;
      }
      default: return undefined;
    }
  }

  // Geometry/scroll readers — Element-only. Integer-typed dimensions cross
  // as BigInt (codegen represents Brevity Integer as BigInt); Decimal
  // scroll positions cross as Number (BvDecimal.from at the type boundary
  // wraps them on the Brevity side). DOMRect serialises as a flat
  // Object with all 8 fields the spec exposes.
  function rectToStruct(r) {
    return {
      x: r.x, y: r.y,
      width: r.width, height: r.height,
      top: r.top, right: r.right, bottom: r.bottom, left: r.left,
    };
  }
  function readElementGeometry(el, accessorName) {
    switch (accessorName) {
      case 'client_width':   return BigInt(el.clientWidth);
      case 'client_height':  return BigInt(el.clientHeight);
      case 'client_top':     return BigInt(el.clientTop);
      case 'client_left':    return BigInt(el.clientLeft);
      case 'offset_width':   return BigInt(el.offsetWidth);
      case 'offset_height':  return BigInt(el.offsetHeight);
      case 'offset_top':     return BigInt(el.offsetTop);
      case 'offset_left':    return BigInt(el.offsetLeft);
      case 'offset_parent':  return tokenForNode(el.offsetParent);
      case 'scroll_width':   return BigInt(el.scrollWidth);
      case 'scroll_height':  return BigInt(el.scrollHeight);
      case 'scroll_top':     return el.scrollTop;
      case 'scroll_left':    return el.scrollLeft;
      case 'bounding_client_rect': return rectToStruct(el.getBoundingClientRect());
      case 'client_rects': {
        const out = [];
        for (const r of el.getClientRects()) out.push(rectToStruct(r));
        return out;
      }
      default: return undefined;
    }
  }

  // Element-narrowed traversal — only valid on Elements, not Text/Comment.
  function readElementTraversal(el, accessorName) {
    switch (accessorName) {
      case 'children': {
        const out = [];
        for (const c of el.children) { const t = tokenForNode(c); if (t) out.push(t); }
        return out;
      }
      case 'first_element_child':    return tokenForNode(el.firstElementChild);
      case 'last_element_child':     return tokenForNode(el.lastElementChild);
      case 'next_element_sibling':   return tokenForNode(el.nextElementSibling);
      case 'previous_element_sibling': return tokenForNode(el.previousElementSibling);
      case 'child_element_count':    return BigInt(el.childElementCount);
      default: return undefined;
    }
  }

  // Selector-based queries. Apply to Element (all six) and Document
  // (querySelector/querySelectorAll/getElementsBy*). Results route through
  // tokenForNode → addrForNode so an Element already known under a CAM
  // address surfaces with that same token (identity preservation), and
  // never-seen Elements get an actor minted on demand. Lists are
  // snapshots (the spec's HTMLCollection live-update is not exposed —
  // CAM is message-passing). Invalid selectors throw SyntaxError; the
  // caller's try/catch converts that to an ex-shaped reply.
  function readQueryAccessor(node, accessorName, op, ty) {
    const payload = argsOf(op, ty);
    switch (accessorName) {
      case 'query_selector': {
        const selector = extractSingle(payload, 'selector');
        if (typeof selector !== 'string') return null;
        return tokenForNode(node.querySelector(selector));
      }
      case 'query_selector_all': {
        const selector = extractSingle(payload, 'selector');
        if (typeof selector !== 'string') return [];
        const out = [];
        for (const m of node.querySelectorAll(selector)) {
          const t = tokenForNode(m);
          if (t) out.push(t);
        }
        return out;
      }
      case 'closest': {
        const selector = extractSingle(payload, 'selector');
        if (typeof selector !== 'string') return null;
        return tokenForNode(node.closest(selector));
      }
      case 'matches': {
        const selector = extractSingle(payload, 'selector');
        if (typeof selector !== 'string') return false;
        return node.matches(selector);
      }
      case 'get_elements_by_tag_name': {
        const name = extractSingle(payload, 'name');
        if (typeof name !== 'string') return [];
        const out = [];
        for (const m of node.getElementsByTagName(name)) {
          const t = tokenForNode(m);
          if (t) out.push(t);
        }
        return out;
      }
      case 'get_elements_by_class_name': {
        const names = extractSingle(payload, 'names');
        if (typeof names !== 'string') return [];
        const out = [];
        for (const m of node.getElementsByClassName(names)) {
          const t = tokenForNode(m);
          if (t) out.push(t);
        }
        return out;
      }
      default: return undefined;
    }
  }

  // Wire token → live DOM Node, or pass the value through if it's not an
  // address token. Used to translate `:children`-style payload entries
  // into Nodes that DOM mutator methods accept.
  function resolveWireItem(item) {
    if (typeof item === 'string' && item.startsWith('#<') && item.endsWith('>')) {
      const inner = item.slice(2, -1);
      return elements.get(inner) || null;
    }
    return item;
  }

  // Items come as one positional List (`[[...]]`), one positional item
  // (`[x]`, or a bare `x` payload), or named (`{items: [...]}`). Return the
  // resolved array of Nodes-or-strings ready to spread into a DOM method.
  function extractItems(payload) {
    if (typeof payload === 'string') return [resolveWireItem(payload)].filter(v => v !== null);
    if (Array.isArray(payload) && Array.isArray(payload[0])) return payload[0].map(resolveWireItem).filter(v => v !== null);
    if (Array.isArray(payload) && payload.length === 1) return [resolveWireItem(payload[0])].filter(v => v !== null);
    if (payload && typeof payload === 'object' && Array.isArray(payload.items)) return payload.items.map(resolveWireItem).filter(v => v !== null);
    return [];
  }

  // Single-arg helpers: positional (`[val]`) or named keyed by `key`.
  // An op's arg list, as the readers here take it: one its tags say is named only
  // (`ty: {k: T}`) is its fields, any other list itself; no arg list is null. The
  // values never say: a positional value may be an object. A List is read by its tag, an
  // array of its items (a List of one is that element), and a Text unescaped (_bv_text_unesc), as
  // the wire carries it escaped.
  function argsOf(op, ty) {
    if (!Array.isArray(op) || op.length < 2 || !Array.isArray(op[0])) return null;
    const a = op[0];
    const tags = _bv_arg_tags(a, _bv_op_tys({ op, ty })?.[0]);
    const arg = (x, t) => listsOf(_bv_text_map(x, t, _bv_text_unesc), t);
    if (Array.isArray(tags) && tags.length === 1 && _bv_plain(tags[0]) && a.length === 1) return arg(a[0], tags[0]);
    return Array.isArray(tags) ? a.map((x, i) => arg(x, tags[i])) : a;
  }
  // A `$set`'s one value, read as any arg is (argsOf); none, null.
  function setValue(op, ty) {
    const given = argsOf(op, ty);
    const value = Array.isArray(given) ? given[0] : given;
    return value === undefined ? null : value;
  }
  function listsOf(v, t) {
    if (_bv_is_list_tag(t)) return _bv_items(_bv_from_wire(t, v));
    if (_bv_plain(v) && _bv_plain(t)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, listsOf(x, t[k])]));
    return v;
  }
  // An arg tuple is a list of values: anything else where one belongs, or an empty one, is no op's.
  function badArgs(op, ty) {
    return Array.isArray(op) && op.length > 1 && (!Array.isArray(op[0]) || op[0].length === 0);
  }

  function extractSingle(payload, key) {
    if (Array.isArray(payload)) return resolveWireItem(payload[0]);
    if (payload && typeof payload === 'object' && key in payload) return resolveWireItem(payload[key]);
    return null;
  }
  // Two-arg positional/named helper. Returns [first, second] resolved.
  function extractPair(payload, keys) {
    if (Array.isArray(payload)) {
      return [resolveWireItem(payload[0]), payload[1] != null ? resolveWireItem(payload[1]) : null];
    }
    if (payload && typeof payload === 'object') {
      return [
        keys[0] in payload ? resolveWireItem(payload[keys[0]]) : null,
        keys[1] in payload ? resolveWireItem(payload[keys[1]]) : null,
      ];
    }
    return [null, null];
  }

  const SIBLING_POSITIONS = new Set(['beforebegin', 'afterend']);
  const ALL_POSITIONS = new Set(['beforebegin', 'afterbegin', 'beforeend', 'afterend']);
  function positionAllowed(cls, position) {
    if (typeof position !== 'string') return false;
    return cls === 'void' ? SIBLING_POSITIONS.has(position) : ALL_POSITIONS.has(position);
  }

  // Build a ScrollToOptions object from either positional `[left, top]`
  // or named `{left, top, behavior}` payload. Numeric values are coerced
  // through Number; missing fields are simply omitted (browser defaults
  // to current scroll position for the missing axis).
  function scrollOptionsFromPayload(payload) {
    if (Array.isArray(payload)) {
      const opts = {};
      if (payload.length > 0 && payload[0] != null) opts.left = Number(payload[0]) || 0;
      if (payload.length > 1 && payload[1] != null) opts.top  = Number(payload[1]) || 0;
      return opts;
    }
    if (payload && typeof payload === 'object') {
      const opts = {};
      if ('left' in payload && payload.left != null)         opts.left = Number(payload.left) || 0;
      if ('top' in payload && payload.top != null)           opts.top  = Number(payload.top)  || 0;
      if (typeof payload.behavior === 'string')              opts.behavior = payload.behavior;
      return opts;
    }
    return {};
  }

  // Tree-mutator dispatch. Returns true when an op was recognized AND
  // executed (caller routes a `self` reply); false when the op name
  // doesn't match anything for this tag's classification (caller stays
  // silent — same shape as missing-accessor today).
  function handleElementMutator(tag, cls, el, opName, payload) {
    // Generic-attribute writers — Element layer, every classification.
    if (opName === 'set_attribute!') {
      let name = null, value = null;
      if (Array.isArray(payload)) { name = payload[0]; value = payload[1]; }
      else if (payload && typeof payload === 'object') { name = payload.name; value = payload.value; }
      if (typeof name !== 'string' || typeof value !== 'string') return false;
      el.setAttribute(name, value);
      return true;
    }
    if (opName === 'remove_attribute!') {
      const name = extractSingle(payload, 'name');
      if (typeof name !== 'string') return false;
      el.removeAttribute(name);
      return true;
    }
    if (opName === 'toggle_attribute!') {
      let name = null, force;
      if (Array.isArray(payload)) { name = payload[0]; if (payload.length > 1) force = payload[1]; }
      else if (payload && typeof payload === 'object') { name = payload.name; if ('force' in payload) force = payload.force; }
      if (typeof name !== 'string') return false;
      if (typeof force === 'boolean') el.toggleAttribute(name, force);
      else el.toggleAttribute(name);
      return true;
    }
    // Element-level methods — every classification, including void.
    if (opName === 'before!')        { el.before(...extractItems(payload));        return true; }
    if (opName === 'after!')         { el.after(...extractItems(payload));         return true; }
    if (opName === 'replace_with!')  { el.replaceWith(...extractItems(payload));   return true; }
    if (opName === 'remove!')        { el.remove();                                return true; }
    if (opName === 'normalize!')     { el.normalize();                             return true; }
    if (opName === 'blur!')          { el.blur();                                  return true; }
    if (opName === 'click!')         { el.click();                                 return true; }
    if (opName === 'focus!') {
      // Optional named arg `prevent_scroll` translates to FocusOptions
      // `{preventScroll: true}` (camelCase boundary). No-arg form passes
      // undefined so the browser uses its defaults.
      const opts = (payload && typeof payload === 'object' && !Array.isArray(payload) && 'prevent_scroll' in payload)
        ? { preventScroll: !!payload.prevent_scroll }
        : undefined;
      el.focus(opts);
      return true;
    }
    if (opName === 'scroll!' || opName === 'scroll_to!' || opName === 'scroll_by!') {
      // Two payload shapes: positional `[left, top]` or named
      // `{left, top, behavior}`. ScrollToOptions takes camelCase fields
      // with the same names (left/top), so only `behavior` passes through
      // verbatim. Empty named form becomes `{}` which scrolls to (0, 0).
      const opts = scrollOptionsFromPayload(payload);
      const fn = opName === 'scroll!' ? 'scroll'
              : opName === 'scroll_to!' ? 'scrollTo'
              : 'scrollBy';
      el[fn](opts);
      return true;
    }
    if (opName === 'scroll_into_view!') {
      // Three forms: no args (default-aligned), positional Boolean
      // (alignToTop legacy form), or named `{behavior, block, inline}`.
      if (payload == null) { el.scrollIntoView(); return true; }
      if (Array.isArray(payload)) {
        const arg = payload[0];
        if (typeof arg === 'boolean') el.scrollIntoView(arg);
        else el.scrollIntoView();
        return true;
      }
      if (typeof payload === 'object') {
        const opts = {};
        if (typeof payload.behavior === 'string') opts.behavior = payload.behavior;
        if (typeof payload.block === 'string')    opts.block    = payload.block;
        if (typeof payload.inline === 'string')   opts.inline   = payload.inline;
        el.scrollIntoView(Object.keys(opts).length ? opts : undefined);
        return true;
      }
      el.scrollIntoView();
      return true;
    }
    if (opName === 'insert_adjacent_element!') {
      const position = payload && typeof payload === 'object' ? payload.position : null;
      const target = payload && typeof payload === 'object' ? resolveWireItem(payload.element) : null;
      if (!positionAllowed(cls, position) || !(target instanceof Node)) return false;
      el.insertAdjacentElement(position, target);
      return true;
    }
    if (opName === 'insert_adjacent_text!') {
      const position = payload && typeof payload === 'object' ? payload.position : null;
      const text = payload && typeof payload === 'object' ? payload.text : null;
      if (!positionAllowed(cls, position) || typeof text !== 'string') return false;
      el.insertAdjacentText(position, text);
      return true;
    }
    if (opName === 'insert_adjacent_html!') {
      const position = payload && typeof payload === 'object' ? payload.position : null;
      const html = payload && typeof payload === 'object' ? payload.html : null;
      if (!positionAllowed(cls, position) || typeof html !== 'string') return false;
      el.insertAdjacentHTML(position, html);
      return true;
    }

    // Children-affecting methods — only on Parent and Text classes.
    // Text-class is restricted: nodes resolve to `null` (not text strings)
    // so `el.append(node)` would inject elements; we filter to strings.
    if (cls === 'parent' || cls === 'text') {
      if (opName === 'append!' || opName === 'prepend!' || opName === 'replace_children!') {
        let items = extractItems(payload);
        if (cls === 'text') items = items.filter(v => typeof v === 'string');
        const m = opName === 'append!' ? 'append'
                : opName === 'prepend!' ? 'prepend'
                : 'replaceChildren';
        el[m](...items);
        return true;
      }
    }

    // Single-element node operations — Parent only.
    if (cls === 'parent') {
      if (opName === 'append_child!') {
        const child = extractSingle(payload, 'child');
        if (child instanceof Node) el.appendChild(child);
        return true;
      }
      if (opName === 'remove_child!') {
        const child = extractSingle(payload, 'child');
        if (child instanceof Node && child.parentNode === el) el.removeChild(child);
        return true;
      }
      if (opName === 'insert_before!') {
        const [newChild, refChild] = extractPair(payload, ['new_child', 'ref_child']);
        if (newChild instanceof Node) el.insertBefore(newChild, refChild instanceof Node ? refChild : null);
        return true;
      }
      if (opName === 'replace_child!') {
        const [newChild, oldChild] = extractPair(payload, ['new_child', 'old_child']);
        if (newChild instanceof Node && oldChild instanceof Node && oldChild.parentNode === el) {
          el.replaceChild(newChild, oldChild);
        }
        return true;
      }
    }

    return false;
  }

  // Apply one HTML attribute to an element, mapping JS values to attribute
  // string conventions:
  //   - null / false / undefined → omit (boolean-attr false; absent slot)
  //   - true                    → present with empty value
  //   - Array                   → space-joined string (List[Text] → class="a b")
  //   - other                   → String(value)
  function applyDomAttribute(el, name, value) {
    if (value == null || value === false) return;
    if (value === true) { el.setAttribute(name, ''); return; }
    if (Array.isArray(value)) { el.setAttribute(name, value.map(v => String(v)).join(' ')); return; }
    el.setAttribute(name, String(value));
  }

  // Build the HTML::Event value the HTML actor emits for one native dispatch.
  // Readable properties are snapshotted as plain value fields (reading them is
  // not a message — the consumer never leaves the native frame). The three
  // default-action controls are endpoint fields: ephemeral addresses registered
  // under the HTML alias, each bound to this live event and torn down once the
  // current task settles. Invoking one (a fire-and-forget send to its address)
  // posts synchronously, reaching the native method while still in-frame. See
  // notes/event-as-value-type-2026-10-25.
  function buildEventValue(ev) {
    const n = ++subCounter;
    const endpoints = [];
    const mint = (tag, fn) => {
      const sel = `@__evt_${tag}_${n}`;
      addresses.set('HTML:' + sel, () => { try { fn(); } catch { /* event gone */ } });
      endpoints.push('HTML:' + sel);
      return '#<HTML:' + sel + '>';
    };
    const value = {
      prevent: mint('prevent', () => ev.preventDefault()),
      stop: mint('stop', () => ev.stopPropagation()),
      stop_immediate: mint('stopimm', () => ev.stopImmediatePropagation()),
      kind: _bv_text_esc(ev.type),
      phase: BigInt(ev.eventPhase),
      bubbles: !!ev.bubbles,
      cancelable: !!ev.cancelable,
      composed: !!ev.composed,
      default_prevented: !!ev.defaultPrevented,
      is_trusted: !!ev.isTrusted,
      time_stamp: ev.timeStamp,
    };
    // Element-reference fields — snapshot the target(s) as the element actor's
    // address (minted on demand via tokenForNode). Reading the field is a free
    // value access; sending to the address interacts with the live element —
    // the reference-field shape (like prevent/stop) pointed at a durable
    // element actor rather than an ephemeral endpoint. Absent targets, and
    // non-actor targets (window, a DocumentFragment), drop out.
    const tgt = tokenForNode(ev.target);
    if (tgt != null) value.target = tgt.token;
    const cur = tokenForNode(ev.currentTarget);
    if (cur != null) value.current_target = cur.token;
    const rel = tokenForNode(ev.relatedTarget);
    if (rel != null) value.related_target = rel.token;
    // Keyboard value fields — present only on keyboard events; absent on mouse. Each Text as the
    // wire carries it, escaped (a `\` key is `\\`).
    if (typeof ev.key === 'string') value.key = _bv_text_esc(ev.key);
    if (typeof ev.code === 'string') value.code = _bv_text_esc(ev.code);
    if (typeof ev.repeat === 'boolean') value.repeat = ev.repeat;
    if (typeof ev.location === 'number') value.location = BigInt(ev.location);
    if (typeof ev.isComposing === 'boolean') value.is_composing = ev.isComposing;
    // Modifier flags — carried by both keyboard and mouse events.
    if (typeof ev.altKey === 'boolean') value.alt_key = ev.altKey;
    if (typeof ev.ctrlKey === 'boolean') value.ctrl_key = ev.ctrlKey;
    if (typeof ev.shiftKey === 'boolean') value.shift_key = ev.shiftKey;
    if (typeof ev.metaKey === 'boolean') value.meta_key = ev.metaKey;
    // Mouse/pointer value fields — present only on pointer events.
    if (typeof ev.button === 'number') value.button = BigInt(ev.button);
    if (typeof ev.buttons === 'number') value.buttons = BigInt(ev.buttons);
    if (typeof ev.clientX === 'number') value.client_x = ev.clientX;
    if (typeof ev.clientY === 'number') value.client_y = ev.clientY;
    if (typeof ev.screenX === 'number') value.screen_x = ev.screenX;
    if (typeof ev.screenY === 'number') value.screen_y = ev.screenY;
    if (typeof ev.pageX === 'number') value.page_x = ev.pageX;
    if (typeof ev.pageY === 'number') value.page_y = ev.pageY;
    if (typeof ev.offsetX === 'number') value.offset_x = ev.offsetX;
    if (typeof ev.offsetY === 'number') value.offset_y = ev.offsetY;
    // Endpoints are single-tick: valid only for the synchronous prefix of the
    // consumer (the note's ordering rule). Reclaim them after the task.
    Promise.resolve().then(() => { for (const a of endpoints) addresses.delete(a); });
    return value;
  }

  // An element's hole, `sub` (where its replies go, and `to`, what it reads), subscribed to from
  // the element's address: a subscription the element keeps by its id.
  function holeSub(elemSubs, addr, sub) {
    const subId = `_sub_${++subCounter}`;
    elemSubs.set(subId, sub);
    Promise.resolve().then(() => route({ id: subId, op: '$sub', to: sub.to, fr: addr }));
  }

  // An element taken off the page ends its holes' subscriptions, each with an `$unsub`, so only
  // what is on the page is told of changes; put back on, each is subscribed to again
  // (notes/reactive-dom-lifecycle-2026-04-13.md). One observer of the document sees every way a
  // node leaves it: a slot's nodes replaced, `remove!`, `replace_with!`, a parent taken off. A
  // node moved in one go is on the page when it's seen, and is left as it is.
  function eachHeld(node, f) {
    if (node.nodeType !== 1) return;
    for (const e of [node, ...node.querySelectorAll('*')]) {
      const addr = nodeToAddr.get(e);
      const subs = addr && elemSubsByAddr.get(addr);
      if (subs?.size) f(addr, subs);
    }
  }
  const endHoles = (addr, subs) => {
    for (const [id, sub] of subs) if (!sub.ended) {
      sub.ended = true;
      route({ id, op: '$unsub', to: sub.to, fr: addr });
    }
  };
  const reopenHoles = (addr, subs) => {
    for (const [id, sub] of [...subs]) if (sub.ended) {
      subs.delete(id);
      delete sub.ended;
      holeSub(subs, addr, sub);
    }
  };
  if (typeof MutationObserver === 'function') {
    new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.removedNodes) if (!n.isConnected) eachHeld(n, endHoles);
        for (const n of r.addedNodes) if (n.isConnected) eachHeld(n, reopenHoles);
      }
    }).observe(document, { childList: true, subtree: true });
  }

  // Walk the `new` payload and stamp HTML attributes on the element:
  //   - top-level keys (excluding `children`, `aria`, `data`) → bare attrs;
  //     closure-address values (`#<…>`) become reactive subscriptions instead
  //   - `aria` sub-object  → `aria-{key}` for each, except `role` → bare `role`
  //   - `data` sub-object  → `data-{key}` for each
  const ATTR_BUCKETS = new Set(['children', 'aria', 'data']);
  function applyDomAttributes(el, payload, addr, elemSubs) {
    if (!payload || typeof payload !== 'object') return;
    const isHole = (x) => typeof x === 'string' && x.startsWith('#<') && x.endsWith('>');
    for (const [k, v] of Object.entries(payload)) {
      if (ATTR_BUCKETS.has(k)) continue;
      // A live value's parts: its text, and holes each subscribed to, the value their join. (A
      // List of Text, a class list, has no hole.)
      if (addr && Array.isArray(v) && v.some(isHole)) {
        const parts = v.map(p => (isHole(p) ? '' : String(p)));
        applyDomAttribute(el, k, parts.join(''));
        v.forEach((p, i) => {
          if (!isHole(p)) return;
          holeSub(elemSubs, addr, { attrName: k, parts, at: i, to: unbracket(p) });
        });
        continue;
      }
      if (addr && typeof v === 'string' && v.startsWith('#<') && v.endsWith('>')) {
        if (k.startsWith('on')) {
          const eventName = k.slice(2);
          const selector = split(v.slice(2, -1)).pop();
          el.addEventListener(eventName, (ev) => {
            // Emit the native event to the handler address as an HTML::Event
            // value (positional arg, tagged with its authority address). The
            // consumer reads value fields freely and invokes endpoint fields
            // in-frame; see buildEventValue.
            route({ id: `_evt_${++subCounter}`, op: [[buildEventValue(ev)], selector], to: unbracket(v), fr: addr, 'ty': 'HTML:Event' });
          });
        } else {
          holeSub(elemSubs, addr, { attrName: k, to: unbracket(v) });
        }
      } else {
        applyDomAttribute(el, k, v);
      }
    }
    if (payload.aria && typeof payload.aria === 'object') {
      for (const [k, v] of Object.entries(payload.aria)) {
        applyDomAttribute(el, k === 'role' ? 'role' : 'aria-' + k, v);
      }
    }
    // A Map[Text, Text], in its wire form: its [k, v] pairs, or one entry's pair alone.
    if (Array.isArray(payload.data)) {
      const pairs = payload.data.length === 2 && !Array.isArray(payload.data[0]) ? [payload.data] : payload.data;
      for (const [k, v] of pairs) applyDomAttribute(el, 'data-' + k, v);
    }
  }

  // Children is an ordered array: text runs, closure addresses `#<actor:@N>`
  // (subscribe + text node), and already-live element addresses
  // `#<HTML:tag:N>` (appendChild). Matches XML Infoset's [children] property.
  // Each child's type, in `types` (the `$new` arg's ty, one per position),
  // says which it is: a Text is text even when it reads `#<…>`. Caller
  // pre-dispatches nested element `new`s and passes their returned addresses
  // here; by the time the parent's dispatch lands, all child element actors
  // are already registered.
  // A child's nodes, by its tag: a Text is text, even reading `#<…>`; a List, each of its items'
  // nodes in order; a value naming a live element, that element; anything else, its text.
  function childNodes(v, t) {
    if (v == null) return [];
    if (_bv_is_list_tag(t) || (t === undefined && (Array.isArray(v) || (typeof v === 'object' && 'head' in v)))) {
      // A List of one is its one element, its tag saying it's a List.
      const items = t !== undefined && _bv_list_one(t) ? [v] : _bv_items(v);
      const tags = t === undefined ? [] : _bv_list_tags(t, items.length);
      return items.flatMap((x, i) => childNodes(x, tags[i]));
    }
    if (t === 'Text') return [document.createTextNode(String(v))];
    // An address the program holds reads as its text, `#<…>`.
    const ref = typeof v === 'string' ? v : typeof v === 'object' ? String(v) : null;
    const live = ref && ref.startsWith('#<') && ref.endsWith('>') ? elements.get(ref.slice(2, -1)) : null;
    return [live || document.createTextNode(String(v))];
  }

  // A hole's child: the nodes it last replied, an empty text standing in for none.
  function replaceChildRange(range, nodes) {
    const next = nodes.length ? nodes : [document.createTextNode('')];
    const first = range.nodes[0];
    for (const n of next) first.parentNode?.insertBefore(n, first);
    for (const n of range.nodes) if (!next.includes(n)) n.remove();
    range.nodes = next;
  }

  function constructElementFromPayload(tag, payload, types = []) {
    const el = document.createElement(tag);
    const { addr, elemSubs } = registerElementActor(tag, el);
    applyDomAttributes(el, payload, addr, elemSubs);
    const kids = payload?.children;
    (Array.isArray(kids) ? kids : kids == null ? [] : [kids]).forEach((child, i) => {
      if (typeof child !== 'string' || _bv_is_list_tag(types[i])) { for (const n of childNodes(child, types[i])) el.appendChild(n); return; }
      if (types[i] === 'Text') { el.appendChild(document.createTextNode(child)); return; }
      if (child.startsWith('#<') && child.endsWith('>')) {
        const inner = child.slice(2, -1);
        const existingEl = elements.get(inner);
        if (existingEl) {
          el.appendChild(existingEl);
          return;
        }
        const textNode = document.createTextNode('');
        el.appendChild(textNode);
        holeSub(elemSubs, addr, { range: { nodes: [textNode] }, to: inner });
        return;
      }
      el.appendChild(document.createTextNode(child));
    });
    return { addr, el };
  }

  function handleDomNew(tag, msg) {
    const { id, op, fr: from } = msg;
    // Its arg's Texts unescaped, by its ty (argsOf; notes/untyped-messages-are-suspect-2026-11-27.md).
    const payload = argsOf(op, msg.ty) ?? {};
    const argTy = Array.isArray(op) && Array.isArray(op[0]) ? _bv_arg_tags(op[0], _bv_op_tys(msg)?.[0])?.[0] : undefined;
    // Its children, read out by their tag (argsOf): each child's tag by its position.
    // A text-only element's are one Text, typed as one value.
    const ct = argTy?.children;
    const childTags = _bv_is_list_tag(ct) ? (ct.length < 3 ? [] : _bv_lone_tag(ct[2]) ? [ct[2]] : ct[2])
      : Array.isArray(ct) && !_bv_lone_tag(ct) ? ct : ct === undefined ? [] : [ct];
    const { addr } = constructElementFromPayload(tag, payload, childTags);
    Promise.resolve().then(() => route({
      id, re: '#<' + addr + '>', 'ty': 'HTML:' + tag, fr: 'HTML', to: from,
    }));
  }

  // Extract the destination's alias from a `to` field: its head token
  // (`ALIAS:sel`). Returns null for a relative address (`:sel`): it names no
  // outer alias to strip.
  function destAliasOf(to) {
    if (typeof to !== 'string' || to === '' || isRelative(to)) return null;
    // The head token as it is written: a quoted source (`'a:b':x`) holds a `:`.
    let head;
    try { [head] = split(to); } catch { return null; }
    return head == null ? null : quote(head);
  }

  // Strip the destination's alias from embedded `#<ALIAS:sel>` tokens in
  // payload strings — the inbound mirror of `rewriteAddressStrings`'s
  // outbound resolve: `#<ALIAS:x>` → `#<:x>`, `#<ALIAS>` → `#<:>`. After
  // strip, HTML's receive handler sees its own elements in relative form
  // (`#<:p:1>`), which the dual-keyed `elements`
  // map resolves without needing knowledge of its own alias.
  function stripMatchingAlias(v, alias) {
    if (typeof v === 'string') {
      return mapBracketed(v, (a) => (a === alias ? ':' : a.startsWith(alias + ':') ? a.slice(alias.length) : a));
    }
    if (Array.isArray(v)) return v.map(el => stripMatchingAlias(el, alias));
    if (v && typeof v === 'object') {
      // Each key defined: one named `__proto__` is a key, not a prototype.
      return Object.fromEntries(Object.keys(v).map(k => [k, stripMatchingAlias(v[k], alias)]));
    }
    return v;
  }

  // A one-slot tuple is its value here as everywhere (notes/wire-one-slot-inside-2026-12-10.md): a
  // message holding one in brackets is refused. A reply's one value goes bare; a List the host
  // replies is tagged a List, its elements unread, as its tag says what an array is; named values
  // are a tuple of names only, `[{ … }]`.
  function hostRe(v) {
    if (_bv_plain(v)) return { re: [v] };
    // One value, tagged by its kind: every reply carries its tags.
    if (!Array.isArray(v)) return { re: hostWire(v), 'ty': hostTag(v) };
    // A List: its elements' tags by position, a List of one that element.
    const tags = v.map(hostTag);
    const items = v.map(hostWire);
    return { re: items.length === 1 ? items[0] : items, 'ty': _bv_list_tag(tags) };
  }
  // A value as the wire has it: a Text escaped (_bv_text_esc), an address its token.
  function hostWire(x) {
    if (x instanceof HostAddress) return x.token;
    return typeof x === 'string' ? _bv_text_esc(x) : x;
  }
  // A value the host replies, by its own kind: an address an actor, Text, a number, a truth. An
  // address is one the page made (hostAddress): a Text is Text, even when it reads `#<…>`.
  function hostTag(x) {
    if (x === null || x === undefined) return 'null';
    if (x instanceof HostAddress) return '*';
    if (typeof x === 'string') return 'Text';
    if (typeof x === 'boolean') return 'Boolean';
    if (typeof x === 'number' || typeof x === 'bigint') return Number.isInteger(Number(x)) ? 'Integer' : 'Float';
    return 'Anything';
  }
  // A message onto the page's bus, its call as the wire has it (_bv_op_in): held as
  // \`[args, name]\` here, and as the wire has it again where it leaves for an actor or the host
  // (_bv_op_out).
  function inward(wire) {
    const msg = _bv_op_in(wire);
    if (msg.refused) {
      if (wire.id !== undefined) Promise.resolve().then(() => route({ id: wire.id, ex: { [msg.refused.key]: msg.refused.code }, to: wire.fr }));
      return;
    }
    if (!_bv_malformed(msg)) { route(msg); return; }
    const name = Array.isArray(msg.op) ? msg.op[msg.op.length - 1] : msg.op;
    if ('op' in msg && msg.id !== undefined && typeof name === 'string') {
      Promise.resolve().then(() => inward({ id: msg.id, ex: { [name]: 'bad_op' }, to: msg.fr }));
    }
  }

  function route(originalMsg) {
    // A bracketed `to`, `fr` or `ty` is malformed: rejected, never routed.
    if (badAddress(originalMsg)) {
      const op = Array.isArray(originalMsg.op) ? originalMsg.op[originalMsg.op.length - 1] : originalMsg.op;
      if (originalMsg.id !== undefined && typeof op === 'string') {
        Promise.resolve().then(() => route({ id: originalMsg.id, ex: { [op]: 'bad_address' }, to: unbracket(originalMsg.fr) }));
      }
      return;
    }
    const destAlias = destAliasOf(originalMsg.to);
    let msg = originalMsg;
    if (destAlias) {
      // Strip matching alias from embedded `#<ALIAS:sel>` tokens in payload
      // fields only. Leaves `to` and `fr` untouched — those identify the
      // dispatch endpoints, not payload content. `to` is decoded below by
      // the alias-aware dispatch paths; `fr` names the sender's global
      // address, which replies need in unstripped form to route back.
      msg = { ...originalMsg };
      for (const k of Object.keys(originalMsg)) {
        if (k === 'to' || k === 'fr') continue;
        msg[k] = stripMatchingAlias(originalMsg[k], destAlias);
      }
    }
    const to = msg.to;
    if (badArgs(msg.op, msg.ty)) {
      const name = msg.op[msg.op.length - 1];
      if (msg.id !== undefined) Promise.resolve().then(() => route({ id: msg.id, ex: { [name]: 'bad_op' }, to: msg.fr }));
      return;
    }
    // An op with args and no tags is malformed, as a compiled actor takes it
    // (notes/untyped-messages-are-suspect-2026-11-27.md): its args are read by their \`ty\` alone.
    if (Array.isArray(msg.op) && msg.op.length > 1 && (!Array.isArray(msg.op[0]) || msg.op[0].length > 0) && !('ty' in msg)) {
      const name = msg.op[msg.op.length - 1];
      if (msg.id !== undefined) Promise.resolve().then(() => route({ id: msg.id, ex: { [name]: 'schema_required' }, to: msg.fr }));
      return;
    }

    // `HTML:tag` form resolves to the tag's element constructor.
    let domTag = null;
    if (typeof to === 'string' && !addresses.has(to)) {
      const sepMatch = /^HTML:(\w+)$/.exec(to);
      if (sepMatch) domTag = sepMatch[1];
    }
    if (domTag) {
      const { op } = msg;
      const opName = typeof op === 'string' ? op : op[op.length - 1];
      if (opName === '$new') {
        handleDomNew(domTag, msg);
        return;
      }
    }
    // Direct address match takes precedence (legacy + registered actors).
    if (to && addresses.has(to)) {
      addresses.get(to)(msg);
      return;
    }
    // A multi-token address: deliver to its longest registered prefix, with
    // the rest relative to it as the new `to` (`HTML:div:1:field` reaches
    // `HTML:div:1` as `:field`; `/factory:color` reaches `/factory` as
    // `:color`). Tokens, so a quoted source (`'a:b':x`) splits right.
    if (typeof to === 'string' && to !== '' && !isRelative(to)) {
      let toks;
      try { toks = split(to); } catch { return; }
      for (let n = toks.length - 1; n > 0; n--) {
        const prefix = join(toks.slice(0, n));
        if (addresses.has(prefix)) {
          addresses.get(prefix)({ ...msg, to: join([null, ...toks.slice(n)]) });
          return;
        }
      }
    }
  }

  // Register document as an addressable actor. The lowercase singleton is
  // typed against HTML.Document (which extends Node), so its surface is:
  //   - existing: @title, @first, @body
  //   - inherited from Node: parent_node, child_nodes, contains, etc.
  //   - declared on Document: query_selector(_all), get_elements_by_*
  // Errors (invalid selectors most commonly) become an `ex`-shaped reply.
  // Arbitrary JavaScript, granted by \`use :eval = JS\`: its text runs at global scope
  // (an indirect eval, with no access to the runtime's locals), and its result is
  // replied as Text.
  addresses.set('JS', msg => {
    const { id, op, fr: from } = msg;
    const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
    if (opName !== 'eval') {
      if (typeof opName === 'string') Promise.resolve().then(() => route({ id, ex: { [opName]: 'unhandled' }, fr: 'JS', to: from }));
      return;
    }
    try {
      const js = extractSingle(argsOf(op, msg.ty), 'js');
      const result = (0, eval)(typeof js === 'string' ? js : '');
      const text = result == null ? '' : String(result);
      Promise.resolve().then(() => route({ id, re: _bv_text_esc(text), 'ty': 'Text', fr: 'JS', to: from }));
    } catch {
      Promise.resolve().then(() => route({ id, ex: { eval: 'error' }, fr: 'JS', to: from }));
    }
  });

  // HTTP's `get`: the URL read, its body replied as Text once it's answered, escaped as a Text on
  // the wire is (_bv_text_esc); a status not 2xx, or no response, an `ex` (`{ get: 'status 404' }`,
  // `{ get: 'failed' }`). Many are in flight at once, each replying as it's answered.
  addresses.set('HTTP', msg => {
    const { id, op, fr: from } = msg;
    const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
    const fail = (why) => route({ id, ex: { [opName]: why }, fr: 'HTTP', to: from });
    if (opName !== 'get') { if (typeof opName === 'string') Promise.resolve().then(() => fail('unhandled')); return; }
    const url = extractSingle(argsOf(op, msg.ty), 'url');
    if (typeof url !== 'string') { Promise.resolve().then(() => fail('no url')); return; }
    fetch(url).then(
      (res) => (res.ok ? res.text().then((text) => route({ id, re: _bv_text_esc(text), ty: 'Text', fr: 'HTTP', to: from })) : fail(`status ${res.status}`)),
      () => fail('failed'),
    ).catch(() => fail('failed'));
  });

  // Storage's `get`, `put!` and `remove!`, on the page's localStorage: a key's Text, or null; a
  // Text kept under a key; a key's dropped. Its args read as any arg is (argsOf), its reply as any reply (hostRe).
  // Where the page's storage is blocked, reaching it throws (a SecurityError): each op replies an
  // `ex`, `blocked`, as `put!` does `full` when the store has no room.
  addresses.set('Storage', msg => {
    const { id, op, fr: from } = msg;
    const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
    const answer = (m) => Promise.resolve().then(() => route({ id, ...m, fr: 'Storage', to: from }));
    const args = argsOf(op, msg.ty);
    const [key, text] = Array.isArray(args) ? args : [args];
    const ours = (opName === 'get' || opName === 'remove!') ? typeof key === 'string' : opName === 'put!' && typeof key === 'string' && typeof text === 'string';
    if (!ours) { if (typeof opName === 'string') answer({ ex: { [opName]: 'unhandled' } }); return; }
    let store;
    try { store = globalThis.localStorage; } catch { answer({ ex: { [opName]: 'blocked' } }); return; }
    if (!store) { answer({ ex: { [opName]: 'blocked' } }); return; }
    try {
      if (opName === 'get') {
        const kept = store.getItem(key);
        answer(kept === null ? { re: null, ty: 'null' } : hostRe(kept));
      } else if (opName === 'put!') {
        store.setItem(key, text);
        answer({ re: [] });
      } else {
        store.removeItem(key);
        answer({ re: [] });
      }
    } catch (e) {
      answer({ ex: { [opName]: e?.name === 'SecurityError' || opName !== 'put!' ? 'blocked' : 'full' } });
    }
  });

  // Markdown's `html`: the text as HTML, by marked (GitHub's flavour), then made safe by DOMPurify,
  // so whatever a text holds, set as an element's `inner_html` it runs nothing. Both are vendored
  // (vendor/README.md) and loaded at the first call, so a page that doesn't use Markdown never
  // loads them; replies keep their calls' order. A text that isn't one, or a converter that fails
  // to load, is an `ex`.
  let markdown = null;
  const markdownToHtml = () => markdown ??= Promise.all([import('./vendor/marked.esm.js'), import('./vendor/purify.es.mjs')])
    .then(([{ Marked }, { default: purify }]) => {
      const marked = new Marked({ gfm: true });
      return (text) => purify.sanitize(marked.parse(text));
    });
  addresses.set('Markdown', msg => {
    const { id, op, fr: from } = msg;
    const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
    const fail = (why) => Promise.resolve().then(() => route({ id, ex: { [opName]: why }, fr: 'Markdown', to: from }));
    if (opName !== 'html') { if (typeof opName === 'string') fail('unhandled'); return; }
    const text = extractSingle(argsOf(op, msg.ty), 'text');
    if (typeof text !== 'string') { fail('no text'); return; }
    markdownToHtml().then(
      (toHtml) => route({ id, re: _bv_text_esc(toHtml(text)), ty: 'Text', fr: 'Markdown', to: from }),
      () => fail('failed'),
    );
  });

  // Clock's `every`, answered as a subscription (`$sub.`) on its id: the time, ISO-8601, after
  // each interval, and at once too when `immediate` asks; `seconds` not above 0 is an `ex`.
  // `$unsub` ends it. The page's timers,
  // or a test's (`__bv_timers__`: setInterval, clearInterval, now), so a test ticks it by hand.
  const timers = globalThis.__bv_timers__ ?? { setInterval: (f, ms) => setInterval(f, ms), clearInterval: (t) => clearInterval(t), now: () => Date.now() };
  const ticking = [];
  addresses.set('Clock', msg => {
    const { id, op, fr: from } = msg;
    const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
    if (msg.to === ':every' && opName === '$unsub') {
      const at = ticking.findIndex((t) => t.id === id && t.to === from);
      if (at >= 0) { timers.clearInterval(ticking[at].timer); ticking.splice(at, 1); }
      return;
    }
    if (msg.to !== ':every' || opName !== '$sub.') {
      if (id !== undefined && typeof opName === 'string') Promise.resolve().then(() => route({ id, ex: { [opName]: 'unhandled' }, fr: 'Clock', to: from }));
      return;
    }
    const given = argsOf(op, msg.ty);
    const { seconds, immediate = false } = (Array.isArray(given) ? given[0] : given) ?? {};
    // An interval of no time would flood the page: refused, the subscription never begun.
    if (!(Number(seconds) > 0)) { Promise.resolve().then(() => route({ id, ex: { [opName]: 'seconds not positive' }, fr: 'Clock:every', to: from })); return; }
    const tick = () => route({ id, re: new Date(Number(timers.now())).toISOString(), ty: 'Text', fr: 'Clock:every', to: from });
    ticking.push({ id, to: from, timer: timers.setInterval(tick, Number(seconds) * 1000) });
    if (immediate) Promise.resolve().then(tick);
  });

  addresses.set('document', msg => {
    const { id, op, fr: from } = msg;
    const opName = typeof op === 'string' ? op : (Array.isArray(op) ? op[op.length - 1] : null);
    try {
      if (opName === 'title') {
        Promise.resolve().then(() => route({ id, ...hostRe(document.title), fr: 'document', to: from }));
        return;
      }
      if (opName === 'first') {
        const payload = (argsOf(op, msg.ty) ?? {});
        const selector = payload.selector;
        const el = document.querySelector(selector);
        if (el) {
          const addr = addrForNode(el);
          Promise.resolve().then(() => route({ id, re: '#<' + addr + '>', 'ty': 'HTML:' + el.localName, fr: 'document', to: from }));
        }
        return;
      }
      if (opName === 'body') {
        const el = document.body;
        if (el) {
          const addr = addrForNode(el);
          Promise.resolve().then(() => route({ id, re: '#<' + addr + '>', 'ty': 'HTML:body', fr: 'document', to: from }));
        }
        return;
      }
      if (opName === 'normalize!') {
        document.normalize();
        Promise.resolve().then(() => route({ id, re: '#<document>', 'ty': '*', fr: 'document', to: from }));
        return;
      }
      if (typeof opName !== 'string' || !isPublicOp(opName)) return;
      const accessorName = opName;
      // Selector queries on the document scope to descendants of <html>.
      const queryValue = readQueryAccessor(document, accessorName, op, msg.ty);
      if (queryValue !== undefined) {
        Promise.resolve().then(() => route({ id, ...hostRe(queryValue), fr: 'document', to: from }));
        return;
      }
      // Node-level surface (parent_node, child_nodes, contains, ...).
      const nodeValue = readNodeAccessor(document, accessorName, op, msg.ty);
      if (nodeValue !== undefined) {
        Promise.resolve().then(() => route({ id, ...hostRe(nodeValue), fr: 'document', to: from }));
        return;
      }
    } catch {
      if (typeof opName === 'string' && opName.length > 0) {
        Promise.resolve().then(() => route({ id, ex: { [opName]: 'error' }, fr: 'document', to: from }));
      }
    }
  });

  // Global-boundary address translation for runtime-loaded actors: each sits
  // at the boundary, so the leading `:` (self) becomes its own address. Payload
  // `#<:>` / `#<:x>` → `#<selfAddr>` / `#<selfAddr:x>`; a missing `fr` is
  // filled in and a relative one (`:x`) resolved; `ty` has no brackets, so a
  // relative tag (`:`, `:Box`, `:Point`) is resolved whole. An address
  // that doesn't start with `:` is global and passes through. Structural walk
  // (not JSON round-trip) so BigInt and other non-JSON primitives survive.
  // See notes/wire-colon-separator-2026-11-14.md.
  function rewriteAddressStrings(v, selfAddr) {
    if (typeof v === 'string') return mapBracketed(v, (a) => resolve(a, selfAddr));
    if (Array.isArray(v)) return v.map(el => rewriteAddressStrings(el, selfAddr));
    if (v && typeof v === 'object') {
      // Each key defined: one named `__proto__` is a key, not a prototype.
      return Object.fromEntries(Object.keys(v).map(k => [k, rewriteAddressStrings(v[k], selfAddr)]));
    }
    return v;
  }
  function rewriteTyTags(v, selfAddr) {
    if (typeof v === 'string') return resolve(v, selfAddr);
    if (Array.isArray(v)) return v.map(x => rewriteTyTags(x, selfAddr));
    if (v && typeof v === 'object') {
      // Each key defined: one named `__proto__` is a key, not a prototype.
      return Object.fromEntries(Object.keys(v).map(k => [k, rewriteTyTags(v[k], selfAddr)]));
    }
    return v;
  }
  // A file a `use` names by its path from the using file (`./lib`, `../x/lib`): that file's
  // address, from the page's root (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
  function fromFile(to, selfAddr) {
    if (typeof to !== 'string' || !(to.startsWith('./') || to.startsWith('../'))) return to;
    const [path, ...rest] = split(to);
    const file = split(selfAddr)[0];
    return join([new URL(path, `http://page${file}`).pathname, ...rest]);
  }
  function translateOutbound(msg, selfAddr) {
    const { ty, ...rest } = msg;
    const out = rewriteAddressStrings(rest, selfAddr);
    if ('to' in out) out.to = fromFile(out.to, selfAddr);
    if ('ty' in msg) out['ty'] = rewriteTyTags(ty, selfAddr);
    if (out.fr == null || out.fr === '') {
      out.fr = selfAddr;
    } else if (typeof out.fr === 'string') {
      out.fr = resolve(out.fr, selfAddr);
    }
    return out;
  }

  let anonCounter = 0;
  for (const { id, src, ActorClass } of classes) {
    // Every actor needs a routable address — even anonymous inline scripts.
    // Without one, replies to the actor's own init-time messages have
    // nowhere to land, and the await on (e.g.) document.body() never resolves.
    //
    // Address scheme (one token each, quoted if it holds a colon):
    //   - external src=path → the path as a `use` writes it: from the page's root,
    //     without its extension (`src="/app.bv"` is `/app`)
    //   - inline with id    → `script#id` (CSS-selector-shaped, single token)
    //   - anonymous inline  → `script#__bv_anon_N`
    let addr;
    if (src) {
      addr = quote(scriptAddress(document, src));
    } else if (id) {
      addr = quote(`script#${id}`);
    } else {
      addr = `script#__bv_anon_${++anonCounter}`;
    }
    const binding = {
      post(msg) { inward(translateOutbound(msg, addr)); },
      // A message that failed: the console has it, as any of the page's errors, even when the
      // message was fired and no reply goes back.
      fault(why) { console.error(`brevity: ${addr} failed:`, why); },
      created(inst) {
        // Register address as soon as the instance exists (before #init),
        // so deferred replies during init can reach the actor.
        addresses.set(addr, msg => inst.receive(_bv_op_out(msg)));
      },
    };
    await ActorClass.create(binding, ...fileActorArgs);
  }

  return {
    send: inward,
    register(id, handler) {
      addresses.set(id, msg => handler(_bv_op_out(msg)));
    },
  };
}
