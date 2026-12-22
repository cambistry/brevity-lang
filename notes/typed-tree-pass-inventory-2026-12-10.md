# The typed tree: what each pass needs of types — 2026-12-10

Answers "which of today's ~100 validate passes need types, and so where each falls in the new
order" (`typed-tree-2026-12-09.md`, Open): every pass run from `extract` to codegen, what it reads
and writes of types, and its place in decision 4's order (parse, resolve, lower-untyped, type,
check, lower-typed, generate). `vp` is `src/validate.js`. Line numbers are as of `e6a3ec91`.

## For phase 1

- **Where the typing pass runs first.** Today's types are settled only at the end of validate:
  lowerings after typing (`lowerAs`, `lowerBranchOrder`, `lowerListDestructureCalls`,
  `lowerTypeValueReads`) change the tree, and reply shapes are computed after them (C.7, D.6). Run
  alongside today's passes, the typing pass goes at the end of `validate`, before
  `holdShapesAsTuples`, on the tree codegen sees: that's the tree the check mode compares on. The
  move to decision 4's place, ahead of the checks, follows once its answers agree.
- **Declared and inferred stay apart.** Four passes write an inferred type as if written
  (`Assign` into `TypedAssign`, D.8). A binding's `ty` says which it is, so the check mode can
  compare inference with what's written, and a check can tell a written type's refusal from an
  inferred one's.
- **The check mode's comparisons are ordered.** `inferType` answers from marks earlier passes
  left (D.9), so the same call answers differently mid-validate and in codegen. Compared at the
  end of validate and in codegen, not in the early checks.
- **What moves after typing** (phase 2 and on): the 11 checks that read computed types and the
  checking parts of the 19 mixed passes (E); extract's lowerings by type (`lowerTypeNamespaces`,
  `synthesizeTemplateClosures`) and the service document (D.2, D.3, D.7); reply shapes and
  `lowerFnRefReplies`' wire tags (D.2). The 12 checks that read no types move to just after resolve.
- **Gaps a typed tree closes as it lands,** each a check that passes an unknown type today
  (D.1, D.10, D.12): argument, method, field, List-element and Text-operand checks on a type found
  late; the 8-round cap on bind typing that stops silently; bodies added after `validateBody` runs.
  These are unsound compiles today, not only ordering risks: a field read's type reaches no check
  (D.1, the compiles shown there).

## Conventions

- A type **written** in the source (`typeEnc`/`typeNameEnc` set by the parser's `encodeAstTypes`, parser_types.js:57, called at parser.js:7647; `declaredReturnEnc`; `paramTypeEnc`) is resolve output. "Declared only" marks a pass that reads nothing else. Only a **computed** type, from `inferType`, `valueTypeOf`, `returnShapes`, `scopeTypesEnc`, `buildTypeEnv(Enc)` or a mark written by an earlier typing pass, makes a pass need the typing pass.
- A check that reads no types is bucketed `check` and marked "(no types)". It can run anywhere after resolve.
- A lowering that throws only on declared types keeps its lowering bucket. `mixed` is kept for passes whose parts land in different places in the new order.
- Sub-rows (validateBody's parts; refuseUntypedBinds' four internal runs) are listed but not counted separately in E.
- Where a pass was too large to follow to the end, it says "unsettled".

---

## A. The pass table

### A.1 `extract` (index.js:78) → `runExtractPasses` (src/extract_passes.js:879)

| # | pass | def | call | reads of types | writes types | lowers / checks | bucket |
|---|---|---|---|---|---|---|---|
| E1 | lowerSpreadReads | spread_reads.js:13 | extract_passes.js:881 | written `s.typeNameEnc`, only carried into the pattern (spread_reads.js:16) | pattern item `typeEnc` (:16) | `x = ...v` becomes a DestructureAssign `spreadRead`; a SpreadRead source is unwrapped (:25-26). Throws on a stray `...v` (:32) | lower-untyped |
| E2 | lowerObjectBinds | object_binds.js:27 | :883 | the literal's node kind (object_binds.js:10-11) | pattern `typeEnc` from the literal's kind (:40-41) | throws on tuple arity (:47) | mixed: type (:40-41) + check (:47) |
| E3 | typeParamsFromDefaults (run 1) | param_defaults.js:64 | :885 | cell `typeNameEnc` (:68), param `typeEnc` (:73), `inferType(p.defaultValue, env)` (:76) | param `typeEnc` (:78); deletes `typeFromDefault` (:79) | throws when a default can't be typed (:86) | mixed: type (:76-80) + check (:86) |
| E4 | settleDefaults | type_defaults.js:47 | :887 | declared `paramTypeEnc` (:52), param `typeEnc` (:73) | none | adds a `null` default and `optional` (:54, :58, :75). Throws when a literal default doesn't fit (:59-61) or on default order (:67-69) | lower-untyped (declared-only check) |
| E5 | lowerEntryGrants | entry_grants.js:24 | :889 | declared param `typeEnc` (:28-29, :76); doc params (:143) | **overwrites param `typeEnc = 'Actor'`** (:81); `resultTypeEnc` on the `at__` read (:85) | ref-param reads become `$get` (:107), writes become `set_at__!` (:111), grants become EntryAddress/CellAddress (:144, :180-184). Throws on grant mismatches (:104-183) | lower-untyped (declared-only check) |
| E6 | applyDeclaredReturns | declared_returns.js:43 | :891 | `fn.declaredReturnEnc` (:13), tail `typeNameEnc` (:39) | reply field `typeEnc` (:21, :31, :39) | tail value becomes a `Reply` (:39). Throws on a silent fn with a return type (:16) and on a bare `return` (:20) | lower-untyped |
| E7 | bindRequestFields | extract_passes.js:839 | :892 | none | `typeNameEnc: 'Text'` on the synthesized bind (:848) | prepends `from Text = RequestFrom`; reads are renamed (:859-878) | lower-untyped |
| E8 | lowerSubscriptionRefs | extract_passes.js:803 | :893 | none (copies params, :818) | copied param `typeEnc` (:818) | `sub s, &f` becomes a handler lambda (:819-823); throws (:816) | lower-untyped |
| E9 | injectFileParamsIntoFileActor | extract_passes.js:697 | :894 | declared `paramTypeEnc` (:707) | file actor params' `typeEnc` (:707) | FileParams mirrored into `initParams` (:717-718) | lower-untyped |
| E10 | liftReactiveElements | extract_passes.js:516 | :895 | `isRef` only (:540, :543, :554) | none | an AnonymousHtmlActor becomes a DomConstructor; cells and functions are lifted (:531-596) | lower-untyped |
| E11 | assignClosureAddresses (+renameClosureCalls) | extract_passes.js:637, :668 | :896 | none | none | ref-reading fns renamed `@N` (:656-661); calls renamed (:683-692) | lower-untyped |
| E12 | synthesizeReactiveElementBodies | extract_passes.js:605 | :897 | none | none | `closure_ref` becomes `@N` (:617-619) | lower-untyped |
| E13 | synthesizeTemplateClosures | extract_passes.js:236 | :898 | **declared** cell `typeNameEnc === 'Text'` picks a text splice or a reactive closure (:262); `d.typeNameEnc` (:85-90); `grant.of` from E5 (:177, :181) | `typeNameEnc: 'Text'` on `snapN__` cells (:59); `wireTag` (:124) | `{{ }}` becomes `closure_ref`, `strinterp` or an inlined DomConstructor (:236-470). Throws (:90, :107, :202, :211, :298, :342, :177, :181) | lower-typed: it decides by a type, today the declared one only (hazard D7) |
| E14 | rewriteTypeConstructions | extract_passes.js:762 | :899 | none | `typeNameEnc` (:775) | a call naming a type becomes a TypeConstruction (:779-788) | resolve |
| E15 | coerceObjectsToTypes | extract_passes.js:723 | :900 | declared `TypedAssign.typeNameEnc` (:743-746) | TypeConstruction `typeNameEnc` (:736) | `p T = (1, 2)` becomes `T(1, 2)` (:746) | lower-untyped (declared) |
| E16 | lowerTypeNamespaces | type_namespaces.js:273 | :902 | its own per-body scope: declared `typeEnc`/`typeNameEnc` (:567-583), `inferType` (:579, :641, :648, :772), `ownCallType` (:648), `returnShapes` (:297, :324), `paramTypeEnc` (:338-339, :742) | `resultTypeEnc` (:711), `keyEnc` (:772), types on synthesized params and binds (:409-459, :1050-1336) | by receiver type: `x[k]` becomes a List `at` (:701), an entry call (:706) or an `at__` DotCallExpr (:657-690); method sugar (:720-727); cell chains, `<|`, `T.f(…)`, File views (:560-956). Throws (:299-320, :642, :707, :714) | mixed: type (private scope, :573-583, :641-648) + lower-typed + check |
| E17 | refuseKeptArgs | type_namespaces.js:957 | :903 | none | none | throws on a stray `_` (:960) | check (no types) |

`extract` then builds the service document: `serviceShape` (index.js:92) reads reply types through `returnShapes` → `inferType` (service_shape.js:36) on a tree no typing pass has run over (hazard D2).

### A.2 `compileAst` (src/compile_ast.js), before and after validate

| # | pass | def | call | reads of types | writes types | lowers / checks | bucket |
|---|---|---|---|---|---|---|---|
| C1 | documentClassTypes (per remote) | service_doc.js:173 | compile_ast.js:19 | remote docs' `$new` (service_doc.js:176) | `ast.instanceTypes` (:176) | none | resolve |
| C2 | withInstanceTypes | type_enc.js:165 | compile_ast.js:20 | none | the global INSTANCE_TYPES (type_enc.js:167) | none | environment setup (not counted) |
| C3 | settleOverrideTables | service_shape.js:358 | compile_ast.js:21 | param `typeEnc` (:28); **computed** reply types via `returnShapes(withTailReply(fn))` (:36) → `scopeTypesEnc` (return_shapes.js:21), `inferType` (return_shapes.js:83, :88, :182); field `typeEnc` (:458) | non-enumerable `overrideTable` etc. (:370, :375, :387, :418) | throws on override clashes: field type (:459), arity (:466), arg type (:470), reply type (:473-475) | mixed: lower-untyped (name tables) + check on computed reply types |
| C4 | renamePublicClasses | subclass.js:146 | compile_ast.js:22 | none | rewrites `@Name` in every non-selector string, type encodings included (subclass.js:174-177) | `@C` becomes `C__pub`. Throws on a duplicate class (:153) or a class that is also a function (:157) | resolve |
| C5 | validateWithSourceNames → validate | subclass.js:188 → vp:85 | compile_ast.js:23 | — | — | see A.3, A.4 | — |
| C6 | holdShapesAsTuples | shape_holds.js:18 | compile_ast.js:24 | `typeNameEnc` of TypedAssign, RefDecl and cells (:23); param `typeEnc` (:29) | a shape becomes `'Tuple'` in `typeNameEnc`/`typeEnc`; the original goes to `shapeEnc` (:25, :31) | none | lower-typed |
| C7 | flattenClasses (rust and erlang by default; index.js `flattens`) | flatten_classes.js:282 | compile_ast.js:25 | carries `resultTypeEnc` (:272-275); param `typeEnc` (:259, :267) | `typeNameEnc` on new cells and binds (:259, :267); `resultTypeEnc` on rewritten calls (:275) | single-instance class becomes cells and functions of its holder; DotCallExpr becomes FunctionCallExpr (:275). Refuses to flatten, without throwing, a call with unknown keys (:133, :189) | lower-untyped (structural; it carries types, computes none) |
| C8 | reserveClosureSelectors | codegen/lambda_numbers.js:8 | compile_ast.js:27 | none | none | records the `@N` names taken (:10) | lower-untyped |

### A.3 `validate` preamble (vp:85)

| # | pass | def | call | reads of types | writes types | lowers / checks | bucket |
|---|---|---|---|---|---|---|---|
| V1 | typeParamsFromDefaults (run 2) | param_defaults.js:64 | vp:89 | as E3 | as E3 | as E3. A no-op after extract, since E3 cleared `typeFromDefault` (param_defaults.js:79). It runs for an AST that skipped extract (comment vp:87-88) | mixed: type + check (redundant on the extract path) |
| V2 | refuseUntypedParams | vp:106 | vp:90 | whether a type is written: `p.type`, `typeEnc`, `typeTree`, `defaultValue` (vp:109) | none | throws on an untyped param (vp:111) | check (declared only) |

### A.4 `validateProgram` (vp:812), in run order

| # | pass | def | call | reads of types | writes types | lowers / checks | bucket |
|---|---|---|---|---|---|---|---|
| 1 | checkValueIfReturns | vp:136 | vp:814 | none | none | throws on `return` in a value `if` (vp:142) | check (no types) |
| 2 | lowerTailIfValues | vp:753 | vp:815 | `last.typeNameEnc`, only to skip (vp:801) | none | tail `if` branches become `Return`s; a value after a guard becomes a `Reply` (vp:772-808) | lower-untyped |
| 3 | hoistArgAs | vp:665 | vp:816 | declared `attestedAsEnc` (vp:690-735) | synthetic `TypedAssign.typeNameEnc` (vp:670) | hoists `x as T` args to `__asargN` | lower-untyped |
| 4 | lowerCellMemberReads | vp:167 | vp:817 | cell `typeNameEnc` (vp:175-176), `isInstance` | none | `c.m` on an instance cell becomes a DotCallExpr (vp:191-195) | lower-typed (today reads the declared type only; hazard D5) |
| 5 | lowerPointerWrites | vp:472 | vp:818 | cell `typeNameEnc` (vp:567); RefDecl/TypedAssign `typeNameEnc` (vp:502, :507); param `typeEnc` (vp:512, :575); a local's class from its construction syntax (vp:501) | `pointer`, `cell`, `className` (vp:507, :516, :521, :534) | `SetStatement` becomes `ActorSetStatement` (vp:528). Throws (vp:518-548) | lower-typed (syntactic class guess) |
| 6 | checkNullGuards | vp:318 | vp:819 | `walkGuarded` scope (vp:332-348): declared types only | none | throws on a call through a nullable name with no guard (vp:322-324) | check (declared only; untyped binds are left to #63, comment vp:432-433) |
| 7 | lowerFnRefReplies | vp:234 | vp:820 | cell `typeNameEnc === 'Function'` (vp:238); `fnSignatureForm` (codegen/fn_signature.js:17) → `returnShapes` → `inferType`/`scopeTypesEnc` (return_shapes.js:21, :83, :88, :182) | `FnAddress.typeEnc` (vp:241); reply field `wireTag` (vp:285-301) | `FnRef` becomes `FnAddress`; a tail lambda becomes a `Reply` (vp:263, :266) | mixed: rewrite is lower-untyped; `typeEnc`/`wireTag` are lower-typed (hazard D2) |
| 8 | checkOwnCellSubscriptions | vp:201 | vp:821 | none | none | throws (vp:217-219) | check (no types) |
| 9 | lowerBareCalls | bare_calls.js:48 | vp:823 | declared arg `typeEnc`, `attestedAsEnc` (bare_calls.js:85, :113) | carries `attestedAsEnc` (:94) | a bare fn name becomes a call. Throws (:86, :91) | lower-untyped |
| 10 | spreadObjectReturns | vp:6308 | vp:824 | declared `typeNameEnc`/`typeEnc`, `isShapeEnc` (vp:6327-6351) | synthetic `typeNameEnc = 'Tuple'` (vp:6316) | a reply of a Tuple-typed name is spread (vp:6355-6363) | lower-typed (declared only; hazard D5) |
| 11 | bindTupleSlots | tuple_slots.js:8 | vp:825 | none | synthetic `typeNameEnc = 'Tuple'` (tuple_slots.js:16) | an ObjectConstructor arg or reply field is bound to `__tuple_slotN` | lower-untyped |
| 12 | lowerFunctionAs | vp:6290 | vp:826 | declared `attestedAsEnc` (vp:6296) | deletes `attestedAsEnc` | `f as Function` becomes `FnRef` | lower-untyped |
| 13 | checkParamSubscribes | vp:54 | vp:827 | none | none | throws on `sub` of a param (vp:67-70) | check (no types) |
| 14 | remotes ingestion + missing interface | inline | vp:837-902 | dep docs (declared) | `remotesParsed`, `factoryDecls` | throws (vp:897-902) | resolve |
| 15 | lowerRemotePointerWrites | vp:587 | vp:903 | item `typeEnc` (vp:617); doc `$set` (vp:636); a local's class from construction syntax (vp:588-602) | `typeNameEnc` (vp:618, :636); `heldRemote` (vp:648) | `:m = f` and `f <- v` on a remote. Throws (vp:610, :632-634) | lower-typed (syntactic class guess) |
| 16 | DI body-form bindings | inline | vp:905-1144 | none | `typeNameEnc` renamed (vp:971) | hidden names, binding statements dropped. Throws (vp:956, :1049, :1134) | resolve |
| 17 | spread expansion | inline | vp:1145-1199 | none | none | expands `...`. Throws (vp:1172, :1179) | resolve |
| 18 | checkTypeClassConflicts | type_paths.js:255 | vp:1201 | none | none | throws (type_paths.js:262) | resolve |
| 19 | checkCaseOnlyClassNames | vp:7190 | vp:1202 | none | none | throws (vp:7198) | resolve |
| 20 | resolveTypePaths | type_paths.js:42 | vp:1203 | `*Enc` addresses; a local's class from declared types (type_paths.js:100-106) or construction syntax (:72-83) | rewrites `typeNameEnc`/`typeEnc`/`paramTypeEnc` (:228-250); `ast.crossModuleTypes` (:172) | throws (:127, :134, :217) | resolve (`w::X` through a local needs the local's class: syntactic today, hazard D5) |
| 21 | lowerPublicClassCalls | public_classes.js:46 | vp:1204 | declared `typeNameEnc` (:116-159), param `typeEnc` (:234) | deletes `typeNameEnc` (:151-161); `resultTypeEnc` (:204); cell `typeNameEnc` (:217); **narrows a written `Anything` param** to its callers' class (inferActorParams :263) | constructions become dependency calls (:102-109); chains (chains.js:164). Throws (:124-169) | mixed: construction lowering is lower-untyped; markConstructions (:197-208), cell typing (:212-219) and inferActorParams (:226-266) are type; checkQualifiedType is a declared-only check |
| 22 | destructuredMembers index | inline | vp:1206-1226 | none | none | throws on a collision (vp:1219) | resolve |
| 23 | callServiceFunctionsInInitializers | vp:4183 | vp:1227 | none | none | member calls in init bodies become DotCallExprs | lower-untyped |
| 24 | resolveNames | names.js:138 | vp:1230 | none | none | throws on unbound names (names.js:184-262) | resolve |
| 25 | imported types | inline, vp:3729 | vp:1243-1263 | doc `__typeDecls` | `ast.importedTypes`; TypeConstruction `typeNameEnc` (vp:3742, :3751) | throws (vp:1255) | resolve |
| 26 | validateCrossModuleTypeRefs | vp:3762 | vp:1270 | declared (vp:3804-3807) | `ast.crossModuleTypes` (vp:3792) | throws (vp:3780, :3784) | resolve |
| 27 | resolveTypeNames | type_names.js:18 | vp:1272 | type encodings by key (type_names.js:15) | none | throws `'X' is not a type` | resolve |
| 28 | refuseShapeCells | vp:2121 | vp:1273 | declared (vp:2131, :2134) | none | throws on a cell of a shape | check (declared only) |
| 29 | template-tag import check | inline | vp:1275-1321 | none | none | throws (vp:1311) | resolve |
| 30 | overload validation | inline | vp:1323-1373 | none | none | throws (vp:1346-1367) | check (no types) |
| 31 | optional-arg ordering | inline | vp:1374-1400 | none | none | throws (vp:1384, :1395) | check (no types) |
| 32 | signature tables | inline | vp:1401-1696 | reply `field.typeEnc` copied into `returns` (vp:1415, :1601); doc types (vp:1462, :1689) | `run.classEncByName`, `ast.instanceTypes` (vp:1481-1482); `functionsByName` (vp:1628-1634) | none | resolve (a snapshot of declared signatures; hazard D6) |
| 33 | text-only template children | inline | vp:1486-1513 | declared `children` type (vp:1495-1497) | none | throws (vp:1505) | check (declared only) |
| 34 | subclass parent is a class | inline | vp:1697-1711 | none | none | throws (vp:1708-1709) | resolve |
| 35 | subclass override checks + checkPrivateAccess | inline; vp:4127 | vp:1713-1793 | declared param/reply types (vp:1723, :1753, :1771); tail `typeNameEnc ?? inferType(expr, new Map())` (vp:1743-1744, :1772) | none | throws (vp:1724-1778, :4136, :4139) | check (computed, with an empty scope: hazard D1) |
| 36 | checkPublishedParams | vp:6867 | vp:1805 | none | none | throws (vp:6875, :6883) | resolve |
| 37 | settleElidedDots | vp:2943 | vp:1806 | none; `receiverDoc` follows names into docs (plover.js:279) | none | strips an elided `.` (vp:2944-2948) | lower-untyped (by name; a local holding a dep instance is missed) |
| 38 | lowerBareMemberCalls | bare_calls.js:164 | vp:1807 | actor-ness from declared `typeNameEnc`/`typeEnc` or construction shape (bare_calls.js:196-209); `memberCellType` (:175-177); `ownCallType` → `returnShapes` (call_types.js:83-95) | `resultTypeEnc` (bare_calls.js:229, :233; also :244, :249); synthesized lambda param `typeEnc` (:222-223) | `obj.m` becomes a DotCallExpr (:230-234); `&Svc.f` becomes a lambda (:216-225). Throws (:217, :219) | mixed: lowering needs the receiver's type (lower-typed, hazard D5) + `resultTypeEnc` is type |
| 39 | lowerRemoteCalls | plover.js:93 | vp:1809 | none (construction shape, plover.js:108-109) | none (`call.plover`) | gives each remote call its address (plover.js:179-205) | lower-untyped |
| 40 | typeRemoteDestructures (run 1, `orSelf:false`) | vp:1980 | vp:1813 | declared cell/param/bind types (vp:1989-2006); doc reply types (vp:2016-2039) | item `typeEnc` (vp:2018, :2039); Assign becomes TypedAssign `typeNameEnc` (vp:2027-2030) | none | type |
| 41 | inferCallBinds (run 1) | vp:4359 | vp:1818 | fixed point (vp:4364) of `validateBody(…, inferOnly=true)`: `buildTypeEnv` (codegen/javascript/types.js:27), `actorStateTypes` (vp:4320), `callReturns` → `returnShapes`/`remoteReturnShapes`/`scopeTypesEnc` (vp:5501-5525), `inferType` (vp:5565-5627), `binaryResultTypeEnc` (vp:5580) | Assign becomes TypedAssign `typeNameEnc` (vp:5654-5655); constructor bind and decl `typeNameEnc` (vp:4376); `keptReplyEnc` (vp:5602); lambda `p.typeEnc` via typeSlotLambdas (vp:6125) | typeSlotLambdas throws (vp:6129-6130, :6145) | mixed: type + check (the typeSlotLambdas throws) |
| 42 | tagConstructions | inline | vp:1823-1829 | declared `TypeConstruction.typeNameEnc` (vp:1826) | non-enumerable `decl` (vp:1826) | none | resolve |
| 43 | validateActor → validateOneActor → validateBody | vp:4207, :4212, :4932 | vp:1831-1833 | sub-rows 43a-h | sub-rows | sub-rows | mixed: type (43b, 43c) + check (the rest) |
| 43a | › checkTypeConsistency | vp:6192 | vp:4933 | declared only | none | throws (vp:6196) | check (declared) |
| 43b | › typeSlotLambdas | vp:6118 | vp:4934 | `inferType` (vp:6120), `replySlotsOf` (vp:6148) | lambda `p.typeEnc` (vp:6125) | throws (vp:6129, :6145) | mixed: type + check |
| 43c | › class-of-bind env | inline | vp:4942-4950 | `soleRemoteClassOf` → `remoteReturnShapes` (vp:6513-6515) | local `typeEnv` only (vp:4949) | none | type (not kept) |
| 43d | › walkForMethodChecks | vp:5055 | vp:5069 | `inferType` (vp:4991), `resolveObjType` (vp:4971) → `receiverClasses` (vp:6434), `valueTypeOf` (vp:4960-4962) | none | throws: no such method, field read/write (vp:4994-5053) | check |
| 43e | › walkForInstanceFits | vp:5213 | vp:5249 | `inferExpressionTypeEnc` (vp:5118-5119), `inferType` (vp:5200), `assignableEnc` (vp:5124) | none | throws: not assignable (vp:5178ff) | check |
| 43f | › walkForCallChecks | vp:5337 | vp:5537 | `argTypeOf`, `soleCallType` (vp:5528), `resolveCall` (vp:5398), `decl` (vp:5367) | non-enumerable `paramWanted` (vp:5138) | throws on arg type, arity, clause (vp:5151, :5163) | check |
| 43g | › main statement loop | inline | vp:5776-6044 | `checkRebind` → `callReturns`, `replyType` (vp:5703-5706), `valueType` (vp:5552) | local `typeEnv` (vp:5759); `lateCheck` (vp:5908) | throws on rebind, reply shape, annotation, as-clause, coercion, remote send | check. Unsettled: the ref-param checks (vp:5778-5877) and coercion checks (vp:5958-5985) build scopes of their own and were not followed to the end |
| 43h | › recursion into lambdas and blocks | inline | vp:6036-6064 | `buildTypeEnv` per scope (vp:6038, :6050, :6060) | as above | as above | check |
| 44 | typeRemoteDestructures (run 2) | vp:1980 | vp:1835 | as #40, plus the binds #41 typed | as #40, now also orSelf replies (vp:2025) | none | type |
| 45 | reply grounding check | inline | vp:1836-1876 | doc `returns`; item `typeEnc` (vp:1853); reply field `typeEnc` (vp:1866, :1869) | none | throws "cannot be inferred … annotate" (vp:1867, :1872) | check |
| 46 | checkDecimalTermination | vp:3819 | vp:1878 | literal kinds only (vp:3826-3846) | none | throws (vp:3834, :3848) | check (no types) |
| 47 | checkListMethodArgs | vp:3895 | vp:1880 | `inferType` (vp:3906-3987); `buildTypeEnvEnc` (vp:3926, def :4828: an untyped Assign typed only from a literal or a dep construction, vp:4846-4853) | none | throws on element, index or join type (vp:3907-3991) | check |
| 48 | checkTextArgsAndOperands | vp:4035 | vp:1881 | `inferType` (vp:4043, :4061-4062); `buildTypeEnvEnc` (vp:4100); untyped lambda params are deleted from the env (vp:4080) | none | throws (vp:4047, :4070) | check |
| 49 | checkTypeDecls | vp:3030 | vp:1883 | none | none | throws on a duplicate (vp:3034, :3040) | check (no types) |
| 50 | inferRemoteCallbackLambdas | vp:3148 | vp:1885 | `buildTypeEnv` (vp:3192-3195), `depOfEnc` (vp:3158); doc param types (vp:3176-3178) | lambda `typeEnc` (vp:3127); `returnType = '.'` (vp:3108); `ast.crossModuleTypes` (vp:3229) | throws (vp:3117) | mixed: type (lambda params) + resolve (vp:3117, :3229) |
| 51 | checkTypeConstructions | vp:3269 | vp:1887 | declared `typeNameEnc` → decl (vp:3297), `paramTypeEnc` (vp:3358) | lambda `typeEnc` (vp:3360 → :3127) | throws (vp:3299-3343); strips a silent key's `.` (vp:3324-3326); fills omitted fields' defaults into args (vp:3345-3354) | mixed: check (declared) + lower-untyped (defaults) + type (callback params) |
| 52 | checkTypeFieldAccess | vp:3383 | vp:1889 | `objStaticType` → `buildTypeEnv` (vp:3418, :3500-3503) or `inferType` (vp:3394) | none | throws (vp:3445-3497); sets `silentField` by the receiver's type (vp:3471-3474) | mixed: check + lower-typed |
| 53 | checkTypeDestructure | vp:3609 | vp:1891 | `buildTypeEnv` + cell types (vp:3728-3729); `inferType` (vp:3626, :3640) | TypedAssign `typeNameEnc` (vp:3629); item `typeEnc` (vp:3666-3669) | `(x) = v` becomes a TypedAssign when v's type is known (vp:3654-3655). Throws (vp:3646-3698) | mixed: lower-typed + type + check |
| 54 | lowerPrefixDestructures | vp:3589 | vp:1892 | none | none | `sole`, `prefix` (vp:3594-3598); throws (vp:3596) | lower-untyped |
| 55 | checkSilentRefOrdering | vp:3521 | vp:1894 | `objStaticType` (vp:3527-3528, :3567, :3577) | none | throws (vp:3570) | check |
| 56 | checkSilentCallForm | vp:2988 | vp:1895 | none (names, docs; vp:3000, :3013) | none | throws (vp:3002, :3010, :3015); marks `launched` (vp:3005) | check (no types) |
| 57 | checkEffects | effects.js:85 | vp:1897 | cell/param types → instance class (effects.js:133, :135); bind `typeNameEnc` (:184), including the binds #41 typed; `paramTypeEnc` (:218); callee param types (:326-548) | none | throws (effects.js:97-615) | check |
| 58 | lowerReturnedIfs | vp:2282 | vp:1898 | `returnShapes` over `fnOuterTypes` (vp:2287, :6502-6508) → `inferType` (return_shapes.js:21, :80-88, :182) | none | `return if…` becomes a tail `if` of `Return`s (vp:2296-2314) | lower-typed |
| 59 | rejectUnusedValues | unused_values.js:75 | vp:1899 | none (syntactic, :13) | none | throws (:96, :100) | check (no types) |
| 60 | addConstructHandlers | public_classes.js:269 | vp:1901 | declared (copies initParams, :276, :286) | copied `typeEnc` | adds `new`/`new@C` FunctionDecls (:277, :288) | lower-untyped |
| 61 | lowerParamScope | param_scope.js:79 | vp:1902 | none | none | renames a shadowing param to `x_param`; RefRead becomes Identifier (param_scope.js:18-62); throws (:16) | resolve (a second name resolution) |
| 62 | lowerOwnCellWrites | published_cells.js:53 | vp:1903 | cell `typeNameEnc` | `CellNotify.cellTypeEnc` (published_cells.js:98, :107) | inserts FnReplay/CellNotify (:94-108); throws (:105) | lower-untyped (copies a type snapshot; hazard D4) |
| 63 | markOuterReads | outer_reads.js:165 | vp:1904 | outer bindings' types (outer_reads.js:35-36, :106-113) | `outerTypeEnc` (:237, :286); `outer*` marks (:233-237) | resolves outer names; throws (:180-182, :246, :278); `x <- v` becomes OuterSet, `updateOp` by scalar type (:284-286) | mixed: resolve (outer binding) + type (`outerTypeEnc`) + lower-typed (OuterSet) |
| 64 | markFieldTypes (run 1) | call_types.js:349 | vp:1905 | scope from cells, params, binds, `inferType` of an untyped Assign (call_types.js:365-386); receiver `attestedAsEnc`/`fieldTypeEnc`/`resultTypeEnc ?? valueTypeEnc ?? inferType` (:391-394); `returnShapes` (:406) | `fieldTypeEnc` (:451); item `typeEnc` (:414, :429, :439) | none | type |
| 65 | markElementTypes | vp:7209 | vp:1907 | doc reply types (vp:7211-7233) | `DomConstructor.resultTypeEnc` (vp:7235) | none | type |
| 66 | markCallResultTypes (run 1) | call_types.js:116 | vp:1908 | cells (:75-78); `soleReplyType` → `returnShapes` (:91); `scopeTypesEnc` (:103); `receiverClassesBy` (:149); declared types (:152-165); `outerTypeEnc` (:221); `paramTypeEnc` (:190-194) | `resultTypeEnc` (:226, :232, :310, :322), with an inner fixed point that throws if unsettled (:241-254); `typedAsTail` (:336) | marks send operands (:236) | type |
| 67 | bind loop: typeUntypedBinds + markFieldTypes + markCallResultTypes, ≤8 rounds | vp:2867; call_types.js:349, :116 | vp:1910-1913 | `literalShape`/`inferType` (vp:2886-2887); scope (vp:2921-2929) | Assign becomes TypedAssign `typeNameEnc` (vp:2889-2891); then `fieldTypeEnc`, `resultTypeEnc`, item `typeEnc` again | node kind rewrite (vp:2889) | type |
| 68 | typeHoleReplies | vp:2100 | vp:1914 | `inferType(f.expr, cells)` (vp:2111) | reply `field.typeEnc` (vp:2112) | none | type |
| 69 | checkNullableUses | vp:391 | vp:1915 | `walkGuarded` scope (vp:342-350; untyped Assigns not collected); `inferType` (vp:398, :456); `paramWanted` (vp:5138) | none | throws on a maybe-null use (vp:405-457) | check |
| 70 | typeFileActorBindings | vp:2052 | vp:1917 | `inferType(s.value, cells)` (vp:2063) | cell `typeNameEnc` (vp:2066); deletes `typeUnknown` (vp:2067) | none | type |
| 71 | typeRemoteDestructures (run 3) | vp:1980 | vp:1919 | as #40, with the cells #70 typed | as #40 | node kind rewrite (vp:2029) | type |
| 72 | inferCallBinds (run 2) | vp:4359 | vp:1921 | as #41 (unsettled how far validateBody's infer mode reaches) | as #41 | as #41 | type (its typeSlotLambdas throws are #41's) |
| 73 | typeLambdaParams | vp:2765 | vp:1923 | `inferType` (vp:2791, :2805); `replySlotsOf`, `receiverDoc`, `oneReplyShape` (vp:2777-2793); `fnSignature` (vp:2819) | lambda/sub param `typeEnc` (vp:2768) | throws on an untyped lambda param (vp:2842) | mixed: type (vp:2766-2831) + check (vp:2834-2861) |
| 74 | checkInitOrder | init_order.js:145 | vp:1926 | none | none | throws on a read above its declaration (init_order.js:237, :246, :276) | check (no types; placed here so its error wins, vp:1925) |
| 75 | refuseUntypedBinds | vp:2159 | vp:1928 | sub-rows 75a-d | sub-rows | sub-rows | mixed: type (75a, 75b) + check (75b-d) |
| 75a | › markCallValues (mark) | vp:2324 | vp:2167 | `inferType`/`valueTypeOf` (vp:2337-2338); scope (vp:2356-2365) | `valueTypeEnc` (vp:2341, via markValueType vp:2276) | throws via `oneValue` (vp:2447) | mixed: type + check |
| 75b | › typeUntypedBinds (onUntyped) | vp:2867 | vp:2170 | `valueTypeOf` (vp:2174, :2186); `destructureSlots` (vp:2202) | `valueTypeEnc` (vp:2177); `Anything` binds become TypedAssign (vp:2180); item `typeEnc` (vp:2193, :2201, :2213) | throws (vp:2191-2192, :2206-2212) | mixed: type + check |
| 75c | › typeUntypedBinds (refuse) | vp:2867 | vp:2216 | `inferType` (vp:2887) | none | throws "needs a type" (vp:2218) | check |
| 75d | › markCallValues (`check: true`) | vp:2324 | vp:2221 | as 75a, plus reply fields (vp:2419-2424) | `valueTypeEnc` (vp:2381, :2421, :2425) | throws "has no type" (vp:2428) | mixed: type + check |
| 76 | checkLateNameBinds | vp:6774 | vp:1930 | bind `typeNameEnc`, `inferType` (vp:6782); `lateCheck` (vp:5908) | none | throws (vp:6806-6808) | check |
| 77 | lowerListDestructureCalls | vp:6740 | vp:1932 | item `typeEnc` (vp:6745-6748) | inserted `__ldN` `typeNameEnc` (vp:6759) | splices a bind; the source becomes an Identifier (vp:6759-6760) | lower-typed |
| 78 | registerServiceTypes | vp:3207 | vp:1933 | `typeNameEnc`, `typeEnc`, `valueTypeEnc`, `resultTypeEnc` everywhere (vp:3214) | `ast.crossModuleTypes` (vp:3229) | none | lower-typed (a registry for codegen) |
| 79 | markFieldTypes (run 3) | call_types.js:349 | vp:1935 | as #64 | as #64, only where unset (call_types.js:446) | none | type |
| 80 | checkDeclaredReturns | vp:3241 | vp:1936 | `declaredReturnEnc` (vp:3247); `returnPaths` → `scopeTypesEnc` (return_shapes.js:45-60); `resultTypeEnc ?? inferType` (vp:3253) | none | throws (vp:3255) | check |
| 81 | checkFunctionTypeClauses | vp:6657 | vp:1937 | declared; `returnShapes(…, fnOuterTypes(fn))` (vp:6680) | none | throws (vp:6696) | check |
| 82 | lowerTypeValueReads | type_value_reads.js:27 | vp:1939 (env builder vp:1939-1952) | `inferType` (type_value_reads.js:64, :108); env: `buildTypeEnv`, `valueTypeEnc` (vp:1945), cells, initParams (vp:1948-1949) | `resultTypeEnc` on the synthesized call (type_value_reads.js:52) | `x T = v`, `v as T` become a presentation-clause call (:118); throws (:44, :49) | mixed: lower-typed + check |
| 83 | checkUniqueNames | vp:4719 | vp:1953 | none | none | throws (vp:4726) | check (no types) |
| 84 | checkReplyAnnotations | vp:4744 | vp:1954 | `outerTypeEnc` (vp:4757-4759); `inferType` (vp:4773, :4796, :4907); `bindLocalType` (type_infer.js:145) | none | throws (vp:4774) | check |
| 85 | lowerAs | as_check.js:96 | vp:1956 | `inferType` (as_check.js:130-318); `receiverClassesBy` (:212); `ownCallShapes` (:233); `resultTypeEnc ?? fieldTypeEnc` (:255) | `typeNameEnc` on new nodes (:154-155); reply `typeEnc` (:256), deleted (:248, :283); `fieldTypeEnc` (:684) | binds calls to `asrawN` (:243), forwarding fields become `spread`/`localObject` (:249), tail call becomes Reply (:275), scalar becomes Tuple (:320). Throws (:101, :167) | mixed: lower-typed + check + type |
| 86 | lowerBranchOrder | branch_order.js:67 | vp:1957 | none | none | moves what follows a guard into its `else`; Reply copied as Return by spread (branch_order.js:29, :50-51) | lower-untyped |
| 87 | markForwardedReplies | call_types.js:463 | vp:1959 | `receiverClassesBy` (:524); `outerTypeEnc` (:528); `returnShapes` in class scope (:518); `docReturnShapes`; `localObject` from #85 | `forwardFields` (:588) | none | type (on the lowered tree) |
| 88 | markReplyShapes | call_types.js:14 | vp:1960 | `returnShapes(withTailReply(f))`, no scope (:24, :39) | `replyShape`, `replyOrSelf` (:50, :54-55) | none | type |
| 89 | markFunctionValues | type_infer.js:79 | vp:1961 | none | `functionValue` (type_infer.js:68, :88-94), a usage mark | none | lower-untyped |

### Why passes repeat (the code's comments)

- **typeParamsFromDefaults:** E3 in extract; V1 in validate "as extract does: a parse compiled without it" (vp:87-88).
- **typeRemoteDestructures**
  - #40 (vp:1811-1812): "A dependency's reply types its binds first … one that can reply self too is left to the checks". Hence `orSelf:false`.
  - #44 (vp:1835): no comment. It runs after validateActor with orSelf on, and picks up what #41 typed.
  - #71 (vp:1918): "Again, for the calls on file bindings it just typed".
- **inferCallBinds**
  - #41 (vp:4355-4358): "Before the checks, so they and every backend see `x T = f()`. A bind's type can make another callee's return known, so this goes until nothing changes".
  - #72 (vp:1920): "Again, for the calls the passes since have typed".
- **markFieldTypes / markCallResultTypes**
  - #64 and #66 come after markElementTypes (vp:1906: "An element's type, before the calls that reply one take their types from it").
  - #67 (vp:1909): "A type found for a local types the calls and field reads on it, which may type more".
  - #79 (vp:1934): "Again, for the field reads on the values typed since".
- **typeUntypedBinds:** #67 has no callbacks. In refuseUntypedBinds, 75b marks `valueTypeEnc` "where `inferType` gives none" (vp:2168) and 75c refuses what's left (vp:2216).
- **markCallValues:** 75a marks; 75d (`check:true`, vp:2220) refuses "a reply's value of no type".

---

## B. The type fields

Counts are occurrences of `\b<field>\b` (`grep -rEo … | wc -l`): reads plus object-literal keys, an upper bound on reads. Columns: js = src/codegen/javascript, erl = src/codegen/erlang, rs = src/codegen/rust, shared = src/codegen/*.js + browser.

The parser writes declared types via `encodeAstTypes` (parser_types.js:57, called at parser.js:7647). It turns each of `typeName`, `paramType`, `targetType`, `attestedAs`, `valueType`, `returnType`, `declaredType` and `declaredReturn` into `<key>Enc` (parser_types.js:30, :34-41), and a param's or field's `type` into `typeEnc` (:101). A type with no encoding gets `<key>Unencoded/Kind/Tree` (:36-39).

| field | on | written by | front-end readers (sample) | codegen js / erl / rs / shared |
|---|---|---|---|---|
| `typeEnc` | Param, TypeField, reply field, destructure item | parse (parser_types.js:101, :143; parser.js:8106-8107; singleton_classes.js:699, :706). Passes: E2 (object_binds.js:41), E3/V1 (param_defaults.js:78), E5 (entry_grants.js:81), E6 (declared_returns.js:21, :31), #21 (public_classes.js:263), #40/44/71 (vp:2017, :2042), #68 (vp:2112), #75 (vp:2193, :2201, :2213), #73 (vp:2768), #50/#51 (vp:3118), #53 (vp:3666), #43b (vp:6126), #64/67/79 (call_types.js:414, :429, :439), #85 (as_check.js:256), C6 (shape_holds.js:31) | 559 front hits: validate.js 184, service_shape.js 24, call_types.js 24, type_namespaces.js 21, as_check.js 19, … | 61 / 41 / 121 / 13 |
| `typeNameEnc` | TypedAssign, cell decl, RefDecl, TypeConstruction, ImplicitReturn, Dependency | parse (parser_types.js:94). Passes: E14 (extract_passes.js:775), #16 (vp:971), #20 (type_paths.js:228), #25 (vp:3742, :3751), #40/44/71 (vp:2030), #70 (vp:2066), #75b (vp:2180), #67 (vp:2890), #41/72 (vp:4377, :5655), C6 (shape_holds.js:25), C7 (flatten_classes.js:259, :267) | 347 front: validate.js 124, type_namespaces.js 25, as_check.js 23, call_types.js 14, … | 44 / 64 / 247 / 0 |
| `paramTypeEnc` | TypeField | parse; service_doc.js:329 | E4, E9, E16, #49, #50, #26, #53, #64 (+12) | 5 / 6 / 8 / 0 |
| `targetTypeEnc` | AsClause | parse | checkAsClauses (vp:4404, :4416), `inferExpressionTypeEnc` (vp:4904), #82 (type_value_reads.js:30), serviceShape (service_shape.js:345) | 6 / 8 / 6 / 0 |
| `attestedAsEnc` | any expression (`v as T`) | parse; moved by #3 (vp:669), #9 (bare_calls.js:89), #82 (type_value_reads.js:85, :113); stripped by #3 (vp:687-722), #85 (as_check.js:694) | #12, #69, #75, #43, #64, #85, `inferType` (type_infer.js:293) | 0 / 2 / 4 / 0 |
| `valueTypeEnc` | parse key `valueType` (parser.js:6900) **and** a non-enumerable mark on value nodes: one name, two meanings | markValueType (vp:2276) from #75a/75b/75d (vp:2177, :2341, :2381, :2421, :2425) | `inferType` returns it (type_infer.js:203); #82 env (vp:1945); #58 (vp:2320); #64 (call_types.js:393); #78 (vp:3214) | 2 / 2 / 5 / 0 |
| `resultTypeEnc` | FunctionCallExpr, DotCallExpr, DomConstructor | E5 (entry_grants.js:85), E16 (type_namespaces.js:711), #21 (public_classes.js:204), #38 (bare_calls.js:229-249), #65 (vp:7235), #66/67 (call_types.js:226, :232, :310, :322), #82 (type_value_reads.js:52), C7 (flatten_classes.js:275) | #66, #64, #88 (call_types.js:70), #80 (vp:3252), #78, #43 (vp:5706), `valueTypeOf` (vp:2497), `inferType` (type_infer.js:221), #85, C7 | 0 / 0 / 4 / 0 |
| `fieldTypeEnc` | DotAccessExpr | #64/67/79 (call_types.js:451); #85 (as_check.js:684) | #64, #66 (call_types.js:348), `inferType` (type_infer.js:226), `returnShapes` (return_shapes.js:80, :191), #85 | 0 / 2 / 2 / 0 |
| `outerTypeEnc` | Identifier/RefRead of an outer cell; OuterSet | parse (singleton_classes.js:300, :327, :567); #63 (outer_reads.js:237, :286) | `inferType` (type_infer.js:239), #66 (call_types.js:221), #87 (:528), #84 (vp:4757) | 2 / 2 / 10 / 0 |
| `keptReplyEnc` | call (non-enumerable) | #43 / #41 infer mode (vp:5602) | vp:5599; `valueTypeOf` (vp:2471) | 0 / 0 / 0 / 0 |
| `declaredReturnEnc` | Function, FunctionDecl | parse (parser.js:7811) | E6, writer_body.js:143, vp:4291, #80 (vp:3246), C7 (flatten_classes.js:108) | 0 / 0 / 1 / 0 |
| `returnTypeEnc` | FunctionDecl | parse | vp:4819, vp:7180-7181 | 0 / 0 / 1 / 1 (enc_names.js:137) |
| `declaredTypeEnc` | empty-overload Function | parse | #81 (vp:6699, :6713) | 0 / 0 / 0 / 0 |
| `cellTypeEnc` | CellNotify | #62 (published_cells.js:98, :107) | none | 1 / 1 / 1 / 0 |
| `keyEnc` | IndexSet path part | E16 (type_namespaces.js:772) | — | not counted |
| `shapeEnc` | TypedAssign, RefDecl, Param | C6 (shape_holds.js:25, :31), after validate | none | 0 / 0 / 0 / 0 |
| `replyShape`, `replyOrSelf` | call (non-enumerable) | #88 (call_types.js:50, :54-55) | none | replyShape 6 / 3 / 5; replyOrSelf 0 / 1 / 0 |
| `forwardFields` | Reply and its field (non-enumerable) | #87 (call_types.js:588) | none | 13 / 4 / 2 |
| `functionValue` | expression (non-enumerable) | #89 (type_infer.js:68, :88-94) | type_infer.js:55, :102-103 | 0 / 0 / 0 |
| `inheritedTys` | block actor (non-enumerable) | parse, lowerBlockDelegation (singleton_classes.js:521) | none | 0 / 2 / 2 |
| `decl` | TypeConstruction (non-enumerable; a declaration, not an encoding) | #42 (vp:1826) | #43 (vp:5367) | not counted |
| `typeKind`, `typeTree`, `typeUnencoded` | Param | parse (parser_types.js:36-39) | `valueTypeOf` env (vp:2627), vp:2874, V2 (vp:111), #43b (vp:6126) | typeKind 0 / 0 / 1 / 2; typeTree 0 / 0 / 0 / 2 |
| `rhsType` | — | never written in src/ | vp:4370, :4944 (always falsy) | — |

**Context: calls into inference** (js / erl / rs / shared; front end)
- `inferType(`: 16 / 14 / 74 / 0; front end 98.
- `receiverClassesBy(`: 0 / 1 / 1 / 1; front end 5.
- `resolveObjType(`: front end 3 only.
- `buildTypeEnv` is a codegen helper (codegen/javascript/types.js:27) that the front end imports and calls per check (vp:4224, :4273, :4385, :6038, :6050, :6060).

**Written by more than one pass:** `typeEnc` (15+ writers, three of them checks or lowerings: #51, #53, #85), `typeNameEnc` (11), `resultTypeEnc` (8), `fieldTypeEnc` (2), `outerTypeEnc` (parse + #63), `valueTypeEnc` (#75a/b/d via markValueType), `attestedAsEnc` (parse, then moved or stripped by #3, #9, #82, #85).

**Reaches the wire or the document:** `typeEnc` (params, reply fields: javascript/expressions.js:677), `typeNameEnc` (cells: javascript/classes.js:1695; an `Anything` bind goes out tagged, vp:2180), `paramTypeEnc` (service_doc.js:80), `targetTypeEnc` (service_shape.js:345), `returnTypeEnc`/`declaredReturnEnc` (codegen/enc_names.js:137). `forwardFields`, `replyShape` and `replyOrSelf` decide the packing.

**Read by codegen, wire use unsettled:** `outerTypeEnc`, `cellTypeEnc`, `attestedAsEnc`, `fieldTypeEnc`, `valueTypeEnc`, `resultTypeEnc`, `inheritedTys`.

**Compile-time only:** `keptReplyEnc`, `functionValue`, `shapeEnc`, `declaredTypeEnc`, `typeTree`, `typeUnencoded`, `keyEnc`, `decl`, `rhsType`.

---

## C. Folds into the one typing pass

**Whole passes** (each computes a type the typing pass would give):
- **Binds from values:** #67 typeUntypedBinds loop, #70 typeFileActorBindings, #41/#72 inferCallBinds, #40/#44/#71 typeRemoteDestructures, #75a/b marks (`valueTypeEnc`), E3/V1 typeParamsFromDefaults, E2's literal slot typing (object_binds.js:40-41), #53's item types (vp:3629, :3666).
- **Receivers and call replies:** #66 markCallResultTypes, #64/#79 markFieldTypes, #65 markElementTypes, #38's `resultTypeEnc` (bare_calls.js:229), #21's markConstructions and file-cell typing (public_classes.js:197-219), #68 typeHoleReplies.
- **Lambda params from where they're passed:** #73 typeLambdaParams (vp:2766-2831), #43b typeSlotLambdas (vp:6118), #50 inferRemoteCallbackLambdas and #51's `inferLambdaParamsFromCallbackType` (vp:3127).
- **Names → bindings (decision 2):** #63's `outerTypeEnc` (outer_reads.js:237), #62's `cellTypeEnc` (published_cells.js:98): copies of the binding's type, replaced by a reference.
- **Reply shapes:** #88 markReplyShapes, #87 markForwardedReplies (needs #85's `localObject`, as_check.js:249), C3's and serviceShape's `returnShapes`, #7's `fnSignatureForm`.
- **Private scope builders the `ty` lookup replaces:** E16's per-body scope (type_namespaces.js:567-583), `buildTypeEnv(Enc)` (vp:4828; codegen/javascript/types.js:27), `walkGuarded` (vp:332-350), `fnOuterTypes` (vp:6502), #82's env (vp:1939-1952), `actorStateTypes` (vp:4320), and the syntactic "a local's class" in #5 (vp:501), #15 (vp:588-602) and #20 (type_paths.js:72-108).

**Order constraints today** (what each needs first; the one pass solves these together):
1. Element types (#65) before call results (#66) (vp:1906).
2. Bind ↔ call/field types are one fixed point: #67 caps it at 8 rounds (vp:1910); #66 has its own (call_types.js:241-254); #41 iterates until stable (vp:4364).
3. File cells (#70) before remote destructures run 3 (#71) (vp:1918).
4. Every call typed before inferCallBinds run 2 (#72) (vp:1920) and before typeLambdaParams (#73) (vp:1922).
5. All of the above before refuseUntypedBinds (#75) (vp:1927), and #75 before markFieldTypes run 3 (#79).
6. Receiver classes need dependency docs (#14) and the class tables (#32), which are resolve output.
7. Reply shapes (#87, #88) need the final return positions after #85 lowerAs and #86 lowerBranchOrder (vp:1958). They are a typing step after a typed lowering, so the new order needs either reply shapes recomputed after lower-typed, or #85/#86's tree changes moved ahead of typing.
8. E5 (lowerEntryGrants) retypes a ref param to `Actor` (entry_grants.js:81) before any typing. The typing pass must run on its output, or model a grant itself.

---

## D. Ordering hazards

1. **Checks run before the types they read exist, and an unknown type passes.**
   - Checks before 1905: validateBody (#43, vp:1831), checkListMethodArgs (#47), checkTextArgsAndOperands (#48), checkTypeFieldAccess (#52), checkTypeDestructure (#53), checkSilentRefOrdering (#55), checkEffects (#57), the subclass override check (#35: `inferType(expr, new Map())`, vp:1743).
   - What they need comes later: field and call types and untyped binds (#64-#67, vp:1905-1913), file cells (#70, vp:1917), lambda params (#73, vp:1923), and `valueTypeEnc` (#75, vp:1928).
   - An unknown type is accepted: `if (argType === undefined) continue` (vp:5149, :5161), `if (!typeName) return` (vp:5000-5002), and #48 deletes untyped lambda params from its env (vp:4080).
   - Only name binds are re-checked: `lateCheck` (vp:5908) → checkLateNameBinds (#76, vp:1930; comment vp:1929). Argument, method, field, List-element and Text-operand checks on late types never run.
   - checkNullableUses (#69, vp:1915) runs before #73 and #75, so a nullable lambda param is unchecked (vp:345-350).
   - Compiled at `e6a3ec91`, the same on js, erlang and rust. A field read is typed only at #64 (vp:1905), after the argument check (#43f) and checkLateNameBinds, so a wrong type through one compiles:

     ```brevity
     term Point(x: Integer, y: Integer)
     want = (n Text) -> { return result: n }
     @go = (p Point) -> {
       return want(p.x)        // compiles: an Integer as the Text param
     }
     ```

     `v = p.x` then `want(v)` compiles too, and so does `n Integer = v + "a"`. The arg check does refuse `want(3)`, `want(k)` with `k Integer`, `v Integer = p.x; want(v)`, and `v = two()` with `two` replying Integer, then `want(v)`.
2. **Reply types are computed on an untyped tree before validate, and these feed the wire and the document.**
   - settleOverrideTables (C3, compile_ast.js:21) checks override reply types through `returnShapes` (service_shape.js:36, :473).
   - extract's service document does the same (index.js:92), with no validate at all.
   - lowerFnRefReplies (#7, vp:820) writes `FnAddress.typeEnc` and reply `wireTag` from `fnSignatureForm` (vp:241, :285-301).
   - All three run before any bind typing, so a slot that is an untyped local comes out `Anything` or missing (return_shapes.js:222).
3. **Lowering decides by type in extract, before resolveNames and any typing.** lowerTypeNamespaces (E16) picks List `at`, entry call or actor `at__` by receiver type (type_namespaces.js:690-714). Its scope counts an untyped bind only when `inferType` already gives a type (:578-580), so a receiver typed later gets "has no '[]'" (:714) or no lowering. Its `resultTypeEnc` (:711) is a second, earlier source of call types.
4. **Type snapshots go stale.**
   - markOuterReads (#63) copies a file cell's type into `outerTypeEnc` (outer_reads.js:36, :237) and lowerOwnCellWrites (#62) into `cellTypeEnc` (published_cells.js:98). Both run at vp:1903-1904, before typeFileActorBindings retypes `typeUnknown` cells (vp:2066, called :1917). checkEffects reads the same pre-retype type (effects.js:133).
   - The signature tables (#32) copy reply `typeEnc` (vp:1415, :1601) before typeHoleReplies (vp:2112) and lowerAs (as_check.js:256) write more.
5. **Lowerings that need a type use declared types or syntax.**
   - lowerCellMemberReads (#4, vp:175) and lowerPointerWrites (#5, vp:567) read cell types before file cells are typed (vp:2066).
   - spreadObjectReturns (#10, vp:6347-6351) misses a bind later typed to a shape.
   - lowerBareMemberCalls (#38, bare_calls.js:196-209) leaves `x.m` a field read when `x`'s actor type is inferred.
   - #5, #15 and #20 guess a local's class from construction syntax (vp:501, :588; type_paths.js:72).
   - checkTypeDestructure (#53, vp:3654) lowers `(x) = v` only when v is already typed.
6. **Lowerings after typing and refusal change the typed tree.**
   - lowerAs (#85) adds an untyped `Assign` (as_check.js:243-244) after refuseUntypedBinds (vp:1928), and makes a tail call into a Reply (:275) after #75d's reply check (vp:2221).
   - lowerListDestructureCalls (#77, vp:6759) and lowerTypeValueReads (#82, type_value_reads.js:52, :118) splice in nodes typed by hand.
   - lowerBranchOrder (#86) copies Replies by spread (branch_order.js:29), which drops non-enumerable marks. None are set there yet.
   - holdShapesAsTuples (C6) rewrites `typeNameEnc`/`typeEnc` to `Tuple` after validate (shape_holds.js:25, :31) but leaves shapes in `resultTypeEnc`, `valueTypeEnc` and reply `typeEnc`.
   - flattenClasses (C7) rewrites typed calls (flatten_classes.js:275) and carries only `resultTypeEnc`.
7. **synthesizeTemplateClosures (E13) chooses text vs reactive by the declared type only** (extract_passes.js:262). A cell typed by inference goes reactive.
8. **Inferred types are written as declared.**
   - #67 (vp:2889), #75b (vp:2180), #40/44/71 (vp:2029) and #41/72 (vp:5654) rewrite Assign into TypedAssign. Later passes can't tell a written type from an inferred one.
   - inferActorParams (#21, public_classes.js:263) narrows a written `Anything` param, before resolveNames (vp:1230).
   - lowerEntryGrants (E5, entry_grants.js:81) overwrites a written param type with `Actor`.
9. **`inferType` depends on order.** It returns `valueTypeEnc` (type_infer.js:203), `resultTypeEnc` (:221), `fieldTypeEnc` (:226) and `outerTypeEnc` (:239) when present, so the same call answers differently before and after the mark passes.
10. **Silent caps.** The bind loop at vp:1910 stops after 8 rounds without an error; markCallResultTypes' own loop throws (call_types.js:249). The reply grounding check (#45, vp:1853) reads item types as of #44, so an item typed by #71 (vp:1919) is refused.
11. **Name resolution runs twice.** lowerParamScope (#61, vp:1902) renames params after resolveNames (vp:1230), inferCallBinds (#41) and validateActor (#43). It belongs in resolve.
12. **Bodies added late skip early checks.** addConstructHandlers (#60, vp:1901) adds FunctionDecls after #43, so validateBody never checks them. #51 inserts default args (vp:3345-3354) after #43.

---

## E. Counts

114 counted rows: 17 extract, 6 compileAst outside validate (C2's setup and C5 not counted), 2 validate preamble, 88 validateProgram (sub-rows 43a-h and 75a-d not counted separately). In validateProgram, 63 distinct passes or inline blocks make 70 runs, plus refuseUntypedBinds' 4 internal runs.

| bucket | extract | compileAst | preamble | validateProgram | total |
|---|---|---|---|---|---|
| resolve | 1 | 2 | 0 | 17 | **20** |
| lower-untyped | 11 | 2 | 0 | 13 | **26** |
| type | 0 | 0 | 0 | 13 | **13** |
| check | 1 | 0 | 1 | 25 | **27** |
| lower-typed | 1 | 1 | 0 | 7 | **9** |
| mixed | 3 | 1 | 1 | 14 | **19** |
| **total** | 17 | 6 | 2 | 89 | **114** |

(validateProgram here is #1-#89 less #43a-h and #75a-d, which leaves 89 rows: 88 numbered plus #43 counted as one.)

**Checks (27), by what they read:**
- 12 read no types (E17, #1, #8, #13, #30, #31, #46, #49, #56, #59, #74, #83). They can move to just after resolve.
- 4 read declared types only (V2, #6, #28, #33).
- 11 read computed types (#35, #45, #47, #48, #55, #57, #69, #76, #80, #81, #84). validateBody (#43) and the other checking parts of mixed passes are counted under mixed.

**The 19 mixed passes, by the split they need:**
- **type + check:** E2, E3, V1, #41, #73, #75, #43.
- **lower + type** (± check):
  - E16 and #85 (lower-typed + type + check).
  - #21 (lower-untyped + type + check).
  - #38 and #50 (lowering or resolve + type).
  - #51 (check + lower-untyped + type).
  - #53 (lower-typed + type + check).
  - #63 (resolve + type + lower-typed).
- **lower + check:** C3, #7, #52, #82.

Repeated passes (runs): typeRemoteDestructures 3; inferCallBinds 2; markFieldTypes 2 + loop (up to 8 more); markCallResultTypes 1 + loop; typeUntypedBinds loop + 2 inside #75; markCallValues 2 inside #75; typeParamsFromDefaults 2.
