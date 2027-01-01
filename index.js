import { compileAst } from './src/compile_ast.js';
import { loadTargets, getTarget, getTargetNames } from './src/codegen/targets.js';
import { RUNTIME_MODULE } from './src/codegen/erlang/preambles.js';
import { settleOverrideTables } from './src/service_shape.js';
import { extract } from './src/extract.js';
import { collectWarnings } from './src/warnings.js';

await loadTargets();

export { extract };

// The Erlang target's shared runtime, brevity_rt.erl. Every module the Erlang
// target emits imports it, so it is compiled and loaded beside them.
export function erlangRuntime() {
  return RUNTIME_MODULE;
}

export { settleOverrideTables };

// Whether compiling for `target` flattens single-instance classes (src/flatten_classes.js):
// on the targets that give each instance its own state. `flatten: false`, or
// BREVITY_FLATTEN=off, turns it off; BREVITY_FLATTEN=all turns it on for every target.
function flattens(target, options) {
  const env = process.env.BREVITY_FLATTEN;
  if (options.flatten === false || env === 'off') return false;
  return env === 'all' || options.flatten === true || target === 'rust' || target === 'erlang';
}

// Whether the compile marks the calls that may go direct (src/direct_calls.js;
// notes/local-calls-go-direct-2026-12-31.md decision 7): `direct: true`, or BREVITY_DIRECT=on;
// `direct: false`, or BREVITY_DIRECT=off, turns it off. Off by default.
function directs(options) {
  const env = process.env.BREVITY_DIRECT;
  if (options.direct === false || env === 'off') return false;
  return options.direct === true || env === 'on';
}

export function compile(ast, options = {}) {
  const name = options.target || process.env.BREVITY_TARGET || 'js';
  return collectWarnings(options.warnings, () => compileAst(ast, options, (passed, opts) => {
    const target = getTarget(name);
    if (!target) {
      throw new Error(`Unknown BREVITY_TARGET: '${name}'. Valid targets: ${getTargetNames().join(', ')}`);
    }
    return target.codegen(passed, opts);
  }, { flatten: flattens(name, options), direct: directs(options) }));
}
