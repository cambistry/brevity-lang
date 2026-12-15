import { heldTy, held } from '../../shape_holds.js';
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


// A scope's names and their types: each one's binding's (src/names.js `declares`, typed by
// src/typing.js), else its type written, a shape held as a Tuple. A name bound with no type is in
// scope, its type unknown.
export function buildTypeEnv(params, body, stateVarEnv = null) {
  const env = new Map(stateVarEnv ?? []);
  const tyOf = (d, written) => {
    const t = d.declares?.ty ?? written;
    return t === undefined ? undefined : held(t);
  };
  const add = (name, t) => { if (t !== undefined) env.set(name, t); };
  for (const p of params) if (!p.rest && p.name) add(p.name, tyOf(p, envTypeOf(p)));
  for (const s of body) {
    if (s.type === 'TypedAssign' || s.type === 'BareTypeDecl') env.set(s.name, tyOf(s, s.typeNameEnc));
    else if (s.type === 'Assign' && typeof s.name === 'string') add(s.name, tyOf(s, heldTy(s.value)));
    else if (s.type === 'RefDecl') add(s.name, tyOf(s, s.typeNameEnc));
    else if (s.type === 'DestructureAssign' || s.type === 'ListDestructure') {
      for (const item of s.pattern) if (!item.discard && item.name) add(item.name, tyOf(item, item.typeEnc));
    }
  }
  return env;
}
