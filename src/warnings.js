// The compiler's warnings: what compiles but is likely a mistake. A caller passes a
// list (`compile(ast, { warnings })`) and each is pushed onto it as `{ message, line }`;
// with no list they're dropped. A warning never stops a compile.

let sink = null;

// Runs `fn` with `list` collecting the warnings it raises.
export function collectWarnings(list, fn) {
  const saved = sink;
  sink = Array.isArray(list) ? list : null;
  try { return fn(); } finally { sink = saved; }
}

export function warn(message, line) {
  sink?.push(line === undefined ? { message } : { message, line });
}
