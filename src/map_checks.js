// A Map's rules the front end judges (notes/map-and-collection-literals-2026-12-26.md): its key is
// Text or Integer, a literal names each constant key once, and a function's key fits the Map's.
// What a Map's type is, and where an empty one or a composed one may stand, is src/typing.js's,
// src/empty_lists.js's and src/composed_types.js's.

import { MAP_METHODS } from './map_methods.js';
import { MAP_KEY_TYPES, isMap, mapKey, members, show } from './type_enc.js';
import { typesCompatible, withoutNull } from './type_infer.js';

// Whether a key's type is one a Map holds: Text, Integer, or a union of them.
export const mapKeyFits = (t) => t === undefined || members(t).every(m => MAP_KEY_TYPES.has(m));

export const mapKeyRefusal = (shown, key) => new Error(`'${shown}': a Map's key is Text or Integer, and this is ${show(key)}`);

// A constant key, as the Map holds it: its kind is part of it (\`"1"\` and \`1\` are two keys).
const constantKey = (e) => (e?.type === 'StringLiteral' ? `t${e.value}`
  : e?.type === 'IntLiteral' ? `i${BigInt(e.value)}` : undefined);
const shownKey = (e) => (e.type === 'StringLiteral' ? JSON.stringify(e.value) : String(e.value));

// The functions that seek a key: it must be of the Map's key's type.
const SEEKS = new Set(['has?', 'get', 'remove']);

function checkLiteral(n) {
  const seen = new Set();
  for (const { key } of n.entries || []) {
    const k = constantKey(key);
    if (k === undefined) continue;
    if (seen.has(k)) throw new Error(`A Map literal names the key ${shownKey(key)} twice${key.loc?.line ? ` (line ${key.loc.line})` : ''}`);
    seen.add(k);
  }
  if (isMap(n.ty) && n.ty[2]?.length && !mapKeyFits(mapKey(n.ty))) throw mapKeyRefusal('{ … }', mapKey(n.ty));
}

function checkCall(n) {
  const recv = n.args[0]?.ty;
  const what = `Map.${n.method}`;
  if (recv !== undefined && recv !== 'Anything' && !isMap(recv)) throw new Error(`'${what}' takes a Map, got ${show(recv)}`);
  if (!isMap(recv)) return;
  if (SEEKS.has(n.method)) {
    const key = n.args[1]?.ty;
    const k = members(key).includes(null) ? withoutNull(key) : key;
    if (!typesCompatible(k, mapKey(recv))) throw new Error(`'${what}' on ${show(recv)}: a key of ${show(k)} is no ${show(mapKey(recv))}`);
  }
  // A put composes the Map's type in transit; its key must still be one a Map holds.
  if (MAP_METHODS.get(n.method)?.returns === 'Map' && isMap(n.ty) && !mapKeyFits(mapKey(n.ty))) throw mapKeyRefusal(what, mapKey(n.ty));
}

export function checkMaps(ast) {
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'MapLiteral') checkLiteral(n);
    if (n.type === 'MapMethodExpr') checkCall(n);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}
