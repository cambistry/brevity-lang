import { instanceValueType } from '../../type_infer.js';
import { fieldAcrossReturns } from '../../return_shapes.js';
import { isInstance, isList, listElement } from '../../type_enc.js';
import { envTypeOf } from '../enc_names.js';

// The JavaScript generator reads encoded types (src/type_enc.js): a type env maps a
// name to its encoded type, and `typeDecls` keys a declared type by its address.


// A literal's encoded type; undefined for anything else.
export function inferLiteralType(expr) {
  switch (expr?.type) {
    case 'IntLiteral': return 'Integer';
    case 'StringLiteral': return 'Text';
    case 'DecimalLiteral': return 'Decimal';
    case 'FloatLiteral': return 'Float';
    case 'BoolLiteral': return 'Boolean';
    case 'NullLiteral': return null;
    case 'TypeConstruction': return expr.typeNameEnc;
    default: return undefined;
  }
}


// A scope's names and their encoded types. `remotes`, the documents of this file's
// dependencies by alias, as the compiler reads them; `typeDecls`, by address.
export function buildTypeEnv(params, body, stateVarEnv = null, remotes = null, typeDecls = null) {
  const env = new Map(stateVarEnv ?? []);
  const remoteInferred = new Set();
  const known = (t) => t !== undefined;
  for (const p of params) {
    if (p.rest) continue;
    if (p.name && known(envTypeOf(p))) env.set(p.name, envTypeOf(p));
  }
  for (const s of body) {
    if (s.type === 'TypedAssign' || s.type === 'BareTypeDecl') {
      // An unannotated one is in scope with no type, as its text was.
      env.set(s.name, s.typeNameEnc);
    } else if (s.type === 'Assign' && typeof s.name === 'string' && instanceValueType(s.value, isInstance, env)) {
      // A local bound to an actor: one it makes (\`f = File(p)\`), or a call or an \`if\` gives.
      env.set(s.name, instanceValueType(s.value, isInstance, env));
    } else if (s.type === 'DestructureAssign') {
      const src = s.source;
      // Typed-value source: propagate each field's declared type to the
      // destructured local so downstream emission (`as`-less returns,
      // arithmetic, etc.) sees the right type without explicit annotation.
      const srcType = src.type === 'TypeConstruction' ? src.typeNameEnc
        : src.type === 'Identifier' ? env.get(src.name) : undefined;
      const srcDecl = typeDecls && known(srcType) ? typeDecls.get(srcType) ?? null : null;
      for (const item of s.pattern) {
        if (item.discard || !item.name) continue;
        let t = item.typeEnc;
        if (!known(t) && srcDecl) {
          const fields = srcDecl.fields || [];
          let field;
          if (item.named) field = fields.find(f => f.name === item.name);
          else if (item.key !== undefined) field = fields.find(f => f.name === item.key);
          else if (item.positional) field = fields[item.idx];
          // Skip propagation for optional fields — the local must stay
          // polymorphic so `??` and `(expr)?` see the absent state.
          if (known(field?.paramTypeEnc) && !(field.optional && field.defaultValue === undefined)) t = field.paramTypeEnc;
        }
        // Propagate explicit types from ObjectConstructor RHS when LHS has no annotation
        if (!known(t) && src.type === 'ObjectConstructor') {
          if (item.positional) t = src.args.filter(a => a.positional)[item.idx]?.typeEnc;
          else if (item.named) t = src.args.find(a => a.key === item.name)?.typeEnc;
          else if (item.key !== undefined) t = src.args.find(a => a.key === item.key)?.typeEnc;
        }
        // Infer type from remote interface when LHS has no annotation
        if (!known(t) && remotes && src.type === 'DotCallExpr') {
          const actorName = src.object?.name;
          const parsed = remotes?.[actorName];
          // Op-form: parsed[method] = [{ params, returns }, ...]. Type-form:
          // parsed.__types[actorName].functions, where the dep alias names a typed
          // singleton (e.g. document).
          const sig = parsed?.[src.method]?.[0]
            || parsed?.__types?.[actorName]?.functions?.find(f => f.name === src.method);
          const match = sig ? fieldAcrossReturns(sig, item.name) : null;
          if (match && known(match.typeEnc) && match.typeEnc !== 'Anything') {
            t = match.typeEnc;
            remoteInferred.add(item.name);
          }
        }
        if (known(t)) env.set(item.name, t);
      }
    } else if (s.type === 'ListDestructure') {
      // An item with no type of its own takes the list's: its element, or (\`...t\`) the list.
      const list = s.source?.type === 'Identifier' || s.source?.type === 'RefRead' ? env.get(s.source.name) : undefined;
      for (const item of s.pattern) {
        if (item.discard || !item.name) continue;
        if (known(item.typeEnc)) env.set(item.name, item.typeEnc);
        else if (isList(list)) env.set(item.name, item.rest ? list : listElement(list));
      }
    } else if (s.type === 'Assign') {
      const inferred = inferLiteralType(s.value);
      if (known(inferred)) env.set(s.name, inferred);
    } else if (s.type === 'RefDecl' && known(s.typeNameEnc)) {
      env.set(s.name, s.typeNameEnc);
    }
  }
  return { env, remoteInferred };
}
