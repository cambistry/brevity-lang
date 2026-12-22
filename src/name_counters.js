// The counters a compile numbers the names it makes up with (`file3_text`, `__tuple_slot2`,
// `WireE1_`). Each starts again from 0 when a program's parse begins (parser.js `parse`), so a
// file's generated code depends on its source alone, never on what the process compiled before
// it: plover reuses a binary while the code it was built from is unchanged (plover/kept_builds.mjs).
const counters = [];

// A counter: `next()` gives 1, 2, … within one program's compile.
export function nameCounter() {
  const c = { n: 0, next: () => ++c.n };
  counters.push(c);
  return c;
}

export function restartNameCounters() {
  for (const c of counters) c.n = 0;
}
