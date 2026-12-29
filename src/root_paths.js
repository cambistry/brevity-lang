// Where each class of the program is in the file: its address tokens from the file's root, when
// they're fixed (notes/class-of-and-self-return-2026-11-23.md). A singleton's (`~Outer`,
// `~Outer:~Inner`) is its root path, `rootPath` on its actor, which each target's routing reads to
// find it (erlang's `bv_rooted_pid_` rows); one declared in an instance body has none.
import { homeOf } from './outer_reads.js';

// A singleton's class (`Outer_singleton`) is at its cell's address (src/singleton_classes.js nameClassCells).
const tokenOf = (a) => a.cellToken ?? classToken(a);

export const classToken = (a) =>
  (a.isPublic ? (a.selector ?? (a.sourceName ?? a.name).replace(/^@/, '')) : '~' + (a.sourceName ?? a.name).replace(/^@/, ''));

// The path to a class from the file, its tokens, or null when it has none fixed (declared in an
// instance body). \`byName\`: the program's actors by name.
export function pathIn(byName) {
  const pathOf = (node, seen = new Set()) => {
    if (!node || seen.has(node)) return null;
    seen.add(node);
    // A class block stands for its class.
    if (node.membersOf) return pathOf(byName.get(node.membersOf), seen);
    const site = homeOf(node);
    if (site === null) return [tokenOf(node)];
    const encl = byName.get(site);
    if (!encl) return null;
    // Declared in an instance body: no fixed path.
    if (!encl.singletonOf && !encl.membersOf) return null;
    const above = pathOf(encl, seen);
    return above && [...above, tokenOf(node)];
  };
  return pathOf;
}

// Each singleton's root path, on its actor (`rootPath`), where it has one.
export function nameRootPaths(ast) {
  const actors = ast?.actors || [];
  const pathOf = pathIn(new Map(actors.filter(a => a.name).map(a => [a.name, a])));
  for (const a of actors) {
    if (!a.name || a.cellToken === undefined) continue;
    const path = pathOf(a);
    if (path) a.rootPath = path.join(':');
  }
}
