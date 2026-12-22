// A dependency's wire address is its source, never its local name: `use Svc =
// "./svc"` is addressed as `./svc`, `use HTML` as `HTML`. The local name only
// binds. A source is one Plover token, quoted on the wire when it needs it
// (`'a:./b'`); see plover_tokens.js.
//
// A class reached through a dependency (src/public_classes.js) already carries
// its full wire address as `wireTarget` (`./svc:Counter`).
import { _plover_quote } from './plover_tokens.js';

export function dependencyAddressing(ast) {
  const byName = new Map((ast.dependencies || []).filter(d => d.type === 'Dependency').map(d => [d.name, d]));
  // The source, as a token for an address's token list: unquoted.
  const source = (name) => {
    const d = byName.get(name);
    return d && !d.wireTarget ? (d.path ?? d.name) : name;
  };
  // The whole address, as it goes on the wire. A name that isn't a dependency
  // is returned as it is.
  const address = (name) => {
    const d = byName.get(name);
    if (!d) return name;
    if (d.wireTarget) return d.wireTarget;
    return _plover_quote(d.path ?? d.name);
  };
  // Each name a request to the file can address it by (`:Svc`), with its source (unquoted): a class
  // reached through one, and a `use` that only destructures (`use :inc = "./math"`), names none.
  const useSources = [...byName.values()].filter(d => !d.wireTarget && !d.destructures).map(d => [d.name, source(d.name)]);
  return { source, address, useSources, isDependency: (name) => byName.has(name) };
}

// Is a name read as a value (`node`) a dependency (not a local, a cell or a member)?
export function isDependencyValue(ctx, node) {
  if (!ctx.depIsDependency?.(node.name) || ctx.stateVarNames?.has(node.name)) return false;
  if (ctx.destructuredMembers?.has(node.name)) return false;
  // A local of the name hides it.
  return !node.binding || node.binding.decl?.type === 'Dependency';
}
