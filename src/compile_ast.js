// What a compile does to an extracted AST before a target generates it: index.js's compile for
// the targets in Node, and src/codegen/browser/brevity.js's in a page. One list for both, so
// the page runs every pass the targets do.

import { typeCarried, tagFunctions } from './carried_ty.js';
import { validate } from './validate.js';
import { renamePublicClasses, validateWithSourceNames } from './subclass.js';
import { settleOverrideTables } from './service_shape.js';
import { documentClassTypes } from './service_doc.js';
import { withInstanceTypes } from './type_enc.js';
import { flattenClasses } from './flatten_classes.js';
import { nameClassCells } from './singleton_classes.js';
import { nameFnArms } from './fn_arms.js';
import { lowerCaptures } from './captures.js';
import { lowerCallAddresses } from './call_to.js';
import { addressActorValues } from './actor_values.js';
import { tagSlots } from './slot_tags.js';
import { nameRootPaths } from './root_paths.js';
import { markInPlaceWrites } from './in_place_writes.js';
import { markDirectCalls } from './direct_calls.js';

// `codegen(ast, options)` generates it; `flatten`, for a target that runs classes as one actor;
// `direct`, to mark the calls that may go direct (src/direct_calls.js), by the `direct` option where
// the caller doesn't say.
export function compileAst(ast, options, codegen, { flatten = false, direct = options.direct === true } = {}) {
  // The classes of the documents it's compiled against are instances' types too.
  if (!ast.instanceTypes) Object.defineProperty(ast, 'instanceTypes', { value: new Set(), configurable: true, enumerable: false });
  const remotes = Array.isArray(options.remotes) ? options.remotes.map(r => [r?.path, r?.service]) : Object.entries(options.remotes || {});
  for (const [path, service] of remotes) if (service && typeof service === 'object') documentClassTypes(service, path, ast.instanceTypes);
  return withInstanceTypes(ast.instanceTypes, () => {
    settleOverrideTables(ast);
    renamePublicClasses(ast);
    nameClassCells(ast);
    validateWithSourceNames(validate, ast, options);
    if (flatten) flattenClasses(ast);
    // Each declared actor's value, its address.
    addressActorValues(ast, options.fileName);
    // Each singleton's root path, where it is in the file.
    nameRootPaths(ast);
    // Each call's address and op, once the calls are what codegen gets.
    lowerCallAddresses(ast);
    // Each function value's address and arm, and each node's sending scope.
    nameFnArms(ast);
    // Each node's type, as codegen reads it.
    typeCarried(ast);
    tagFunctions(ast);
    // What each function value captures.
    lowerCaptures(ast);
    // Which calls of an actor's own code may go direct, and which functions may wait.
    if (direct) markDirectCalls(ast);
    // Each reply slot's wire tag.
    tagSlots(ast);
    // Where a `*Map` cell is written in place.
    markInPlaceWrites(ast);
    return codegen(ast, options);
  });
}
