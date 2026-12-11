// Messages as JSON lines, between a host's js side and an actor in another process (opre's
// erlang and rust actors). As a message is held in js: an Integer is a BigInt, so every
// integer literal reads as one, and a List may be its cells (`{ head, tail }`), which go as an
// array.
import { bigintJsonParse } from './bigint_json.js';

const isCell = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 2 && 'head' in v && 'tail' in v;

export function wireStringify(msg) {
  const text = JSON.stringify(msg, function (_, v) {
    if (typeof v === 'bigint') return `__BIGINT__${v}__`;
    if (isCell(v)) {
      const items = [];
      let c = v;
      for (; isCell(c); c = c.tail) items.push(c.head);
      return Array.isArray(c) ? [...items, ...c] : items;
    }
    return v;
  });
  return text.replace(/"__BIGINT__(-?\d+)__"/g, '$1');
}

export function wireParse(line) {
  return bigintJsonParse(line, { integers: 'bigint' });
}
