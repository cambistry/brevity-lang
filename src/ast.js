// ═══════════════════════════════════════════════════════════════════════════════
// AST Node Constructors
//
// Every AST node is created through these functions. This is the contract
// between the parser (producer) and validate/codegen (consumers).
//
// Adding a new node type: add a constructor here first. If codegen doesn't
// handle it, you'll know immediately.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Program ──────────────────────────────────────────────────────────────────

export const program = (actors, dependencies, types = []) =>
  ({ type: 'Program', actors, dependencies, types });

export const typeDecl = (name, fields) =>
  ({ type: 'TypeDecl', name, fields });

export const typeField = (name, paramType, { optional = false, named = false, defaultValue } = {}) =>
  ({ type: 'TypeField', name, paramType, ...(optional && { optional }), ...(named && { named }), ...(defaultValue !== undefined && { defaultValue }) });

export const typeConstruction = (typeName, args) =>
  ({ type: 'TypeConstruction', typeName, args });

export const presenceCheck = (expr) =>
  ({ type: 'PresenceCheck', expr });

// The request fields a function's or a class's second group binds (`(x)(:fr)`), carried on its
// params list by the parser (notes/receiving-from-2026-11-30.md).
const requestFieldsOf = (params) => (params?.requestFields ? { requestFields: params.requestFields } : {});

export const actor = (name, { params = [], functions = [], stateVarDecls = [], initBody = [], initParams = [], constructorBody = [], asClauses = [], supertypes = [], overloadMode = 'create' } = {}) =>
  ({ type: 'Actor', name, params, functions, stateVarDecls, initBody, initParams, constructorBody, asClauses, supertypes, ...(overloadMode !== 'create' && { overloadMode }), ...requestFieldsOf(params) });


export const dependency = (name, { interface: iface = null, constructorParams = null, constructorArrow = null, path = null, destructures = null } = {}) =>
  ({ type: 'Dependency', name, interface: iface, constructorParams, ...(constructorArrow && { constructorArrow }), path, ...(destructures && { destructures }) });

// Type names that never need an import.
export const BUILTIN_TYPE_NAMES = new Set([
  'Integer', 'Text', 'Boolean', 'Decimal', 'Float', 'Blob', 'GraphemeText', 'Anything', 'class', 'Actor',
  'Function', 'List', 'Map', 'Array', 'Tuple', 'Null', 'Timestamp', 'Duration',
]);

export const fileParam = (name, { type = null, positional = false, defaultValue = null, accessor = null, key = null, typeOrLocal = false } = {}) =>
  ({ type: 'FileParam', name, paramType: type, positional, ...(defaultValue && { defaultValue }), ...(accessor && { accessor }), ...(key && { key }), ...(typeOrLocal && { typeOrLocal }) });

// ── Declarations ─────────────────────────────────────────────────────────────

export const functionDecl = (name, params, body, { overloadMode = 'create', actorDef = null, emptyOverload = false } = {}) =>
  ({ type: 'FunctionDecl', name, params, body, ...(overloadMode !== 'create' && { overloadMode }), ...(actorDef && { actorDef }), ...(emptyOverload && { emptyOverload }), ...requestFieldsOf(params) });

// A subscription: each delivery binds `params` and runs `body`, or, with a
// `handlerRef` (a function reference, `&f`), calls that function with it.
export const subscribeCall = (target, params, body, args = [], handlerRef = null, quiet = false) =>
  ({ type: 'SubscribeCall', target, params, body, args, ...(handlerRef && { handlerRef }), ...(quiet && { quiet }) });

export const refDecl = (name, typeName, value) =>
  ({ type: 'RefDecl', name, typeName, value });

export const bareTypeDecl = (name, typeName) =>
  ({ type: 'BareTypeDecl', name, typeName });

// A bind. Its type is always set once the checks have run (src/validate.js typeEveryBind);
// `declared` when it's the declaration the value is checked against: a type written in the source
// (`n T = …`), or by a pass that makes the bind. One the checks type from its value is
// `typeInferred`, not `declared`.
export const assign = (name, value, typeName = null) =>
  (typeName != null ? { type: 'Assign', name, typeName, declared: true, value } : { type: 'Assign', name, value });

export const declaredBind = (n) => n?.type === 'Assign' && n.declared === true;
export const undeclaredBind = (n) => n?.type === 'Assign' && n.declared !== true;
// A bind its type is taken from as written: one written (`declared`), or one a check typed from
// its value (`typeInferred`, src/validate.js typeBind). The paths that read a bind's type by this
// read it from its binding once codegen does (codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding).
export const typedBind = (n) => n?.type === 'Assign' && (n.declared === true || n.typeInferred === true);
export const untypedBind = (n) => n?.type === 'Assign' && !typedBind(n);

export const stateAssign = (name, value, { isRef = false } = {}) =>
  ({ type: 'StateAssign', name, value, ...(isRef && { isRef }) });

export const asClause = (targetType, negated, expr) =>
  ({ type: 'AsClause', targetType, negated, expr });

export const serviceCoercion = (name, ref, constraint, constructorParams = null) =>
  ({ type: 'ServiceCoercion', name, ref, constraint, constructorParams });

// ── Statements ───────────────────────────────────────────────────────────────

export const exprStatement = (expr) =>
  ({ type: 'ExprStatement', expr });

export const setStatement = (name, value, { updateOp = undefined, waits = false } = {}) =>
  ({ type: 'SetStatement', name, value, ...(updateOp && { updateOp }), ...(waits && { waits: true }) });

export const actorSetStatement = (name, args, { updateOp = undefined, waits = false } = {}) =>
  ({ type: 'ActorSetStatement', name, args, ...(updateOp && { updateOp }), ...(waits && { waits: true }) });

export const actorFieldSet = (objectName, fieldName, value, { updateOp = undefined, waits = false } = {}) =>
  ({ type: 'ActorFieldSet', objectName, fieldName, value, ...(updateOp && { updateOp }), ...(waits && { waits: true }) });

export const selfValue = () => ({ type: 'SelfValue' });


export const whileStatement = (cond, body, negated) =>
  ({ type: 'WhileStatement', cond, body, negated });

// `fn...` on one of the actor's own functions: a self-send nobody waits on.
export const launchStatement = (call) =>
  ({ type: 'LaunchStatement', call });

// ── Returns ──────────────────────────────────────────────────────────────────

export const reply = (fields) =>
  ({ type: 'Reply', fields });

export const returnNode = (fields) =>
  ({ type: 'Return', fields });

export const implicitReturn = (expr, typeName = null) =>
  ({ type: 'ImplicitReturn', expr, typeName });

export const silentTerminator = () =>
  ({ type: 'SilentTerminator' });

// ── Expressions ──────────────────────────────────────────────────────────────

export const identifier = (name) =>
  ({ type: 'Identifier', name });

export const intLiteral = (value) =>
  ({ type: 'IntLiteral', value });

export const decimalLiteral = (value) =>
  ({ type: 'DecimalLiteral', value });

export const floatLiteral = (value) =>
  ({ type: 'FloatLiteral', value });

export const stringLiteral = (value) =>
  ({ type: 'StringLiteral', value });

export const interpolatedString = (parts) =>
  ({ type: 'InterpolatedString', parts });

export const htmlLiteral = (value) =>
  ({ type: 'HtmlLiteral', value });

export const domConstructor = (tag, children, attrs = []) =>
  ({ type: 'DomConstructor', tag, children, attrs });

export const anonymousHtmlActor = (tag, actorBody, children) =>
  ({ type: 'AnonymousHtmlActor', tag, actorBody, children });

export const boolLiteral = (value) =>
  ({ type: 'BoolLiteral', value });

export const nullLiteral = () =>
  ({ type: 'NullLiteral' });

export const listLiteral = (elements) =>
  ({ type: 'ListLiteral', elements });

export const binaryExpr = (op, left, right) =>
  ({ type: 'BinaryExpr', op, left, right });

export const functionCallExpr = (callee, args) =>
  ({ type: 'FunctionCallExpr', callee, args });

export const dotCallExpr = (object, method, args) =>
  ({ type: 'DotCallExpr', object, method, args });


export const dotAccessExpr = (object, property) =>
  ({ type: 'DotAccessExpr', object, property });

export const indexExpr = (object, { index = null, key = null } = {}) =>
  ({ type: 'IndexExpr', object, index, key });

export const ifExpr = (cond, thenBranch, elseBranch) =>
  ({ type: 'IfExpr', cond, then: thenBranch, else: elseBranch });

export const catchExpr = (label, body, { isVoid = true, valueType = null } = {}) =>
  ({ type: 'CatchExpr', label, body, isVoid, ...(valueType && { valueType }) });

export const labelInvoke = (label, valueExpr = null) =>
  ({ type: 'LabelInvoke', label, ...(valueExpr && { valueExpr }) });

export const ifBranch = ({ body = null, expr = null, typeName = null } = {}) =>
  ({ type: 'IfBranch', ...(body && { body }), ...(expr && { expr }), ...(typeName && { typeName }) });

export const overExpr = (collection, fn) =>
  ({ type: 'OverExpr', collection, fn });

export const reduceExpr = (initial, collection, fn) =>
  ({ type: 'ReduceExpr', initial, collection, fn });

export const sizeExpr = (arg) =>
  ({ type: 'SizeExpr', arg });

export const textMethodExpr = (method, args, { bang = false } = {}) =>
  ({ type: 'TextMethodExpr', method, args, ...(bang && { bang }) });

export const blobMethodExpr = (method, args, { bang = false } = {}) =>
  ({ type: 'BlobMethodExpr', method, args, ...(bang && { bang }) });

export const graphemeTextMethodExpr = (method, args, { bang = false } = {}) =>
  ({ type: 'GraphemeTextMethodExpr', method, args, ...(bang && { bang }) });

export const listMethodExpr = (method, args, { bang = false } = {}) =>
  ({ type: 'ListMethodExpr', method, args, ...(bang && { bang }) });

export const mathMethodExpr = (method, args) =>
  ({ type: 'MathMethodExpr', method, args });

export const regexLiteral = (pattern, flags) =>
  ({ type: 'RegexLiteral', pattern, flags });

export const fnRef = (name) =>
  ({ type: 'FnRef', name });

export const refArg = (name) =>
  ({ type: 'RefArg', name });

export const refRead = (name) =>
  ({ type: 'RefRead', name });

export const stateVar = (name) =>
  ({ type: 'StateVar', name });

// ── Function types ───────────────────────────────────────────────────────────

export const functionType = (inputs, outputs, silent = false) =>
  ({ type: 'FunctionType', inputs, outputs, ...(silent ? { silent: true } : {}) });

export const functionNode = (params, body, { returnType = null, expr = null } = {}) =>
  ({ type: 'Function', params, body, returnType, ...(expr && { expr }), ...requestFieldsOf(params) });

export const typedValue = (expr, typeName) =>
  ({ type: 'TypedValue', expr, typeName });

// ── Tuples ──────────────────────────────────────────────────────────────────

export const objectConstructor = (args) =>
  ({ type: 'ObjectConstructor', args });

export const objectLiteral = (args) =>
  ({ type: 'ObjectLiteral', args });

export const namedArgsBag = (fields) =>
  ({ type: 'NamedArgsBag', fields });

// ── Destructuring ────────────────────────────────────────────────────────────

export const destructureAssign = (pattern, source) =>
  ({ type: 'DestructureAssign', pattern, source });

export const listDestructure = (pattern, source) =>
  ({ type: 'ListDestructure', pattern, source });

// A constructor-block statement calling one of the actor's own functions, by a
// name in `names`: `@reg!(1)`, `#mark!()`, `bump!()`.
export const isOwnCallStatement = (s, names) => s.type === 'ExprStatement' && s.expr?.type === 'FunctionCallExpr'
  && s.expr.callee?.type === 'Identifier' && names.has(s.expr.callee.name);
