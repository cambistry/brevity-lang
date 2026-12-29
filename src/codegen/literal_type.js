// A literal's encoded type, as its syntax gives it, one answer for every target; undefined for
// anything else. A `(x)?` is a Boolean.
export function inferLiteralType(expr) {
  switch (expr?.type) {
    case 'IntLiteral': return 'Integer';
    case 'StringLiteral': return 'Text';
    case 'DecimalLiteral': return 'Decimal';
    case 'FloatLiteral': return 'Float';
    case 'BoolLiteral': return 'Boolean';
    case 'NullLiteral': return null;
    case 'TypeConstruction': return expr.ty;
    case 'PresenceCheck': return 'Boolean';
    default: return undefined;
  }
}
