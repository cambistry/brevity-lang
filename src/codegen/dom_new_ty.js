// The `ty` of an element's `$new` arg: each value's own type, as the sender knows it. A
// Text run (text and `#{…}` pieces merged) is `Text`, a hole its function's signature (`sigTy`, src/carried_ty.js), a
// nested element the host's class it was made as. A mixed element's `children` is a List, tagged
// as one: its children's tags by position, one child's its tag alone, none's none
// (notes/wire-list-tags-2026-12-10.md; untyped-messages-are-suspect-2026-11-27.md):
//
//   { children: ['%t', 'List', ['Text', ['%f', { re: ['Text'], writes: false }], 'HTML:span']], class: 'Text' }
//   { children: ['%t', 'List', 'Text'] }      one child
//   { children: ['%t', 'List'] }              none
//
// The runs here are the ones each target's codegen builds its children from.

// `program`: the AST, whose actors hold each hole's function (`@N`); `hostOf(tag)`: the
// host's class for a tag, as the target addresses its `$new`; `tagOf(t)`: a type's tag
// (src/codegen/enc_names.js typeTag), for a node slot's value, typed by its own type. A
// text-only element's `children` is one Text, typed as one value
// (notes/element-content-by-type-2026-12-27.md).
// A List's tag, of its elements' tags by position.
export const listTag = (tags) => (tags.length === 0 ? ['%t', 'List'] : ['%t', 'List', tags.length === 1 ? tags[0] : tags]);

export function domNewTy(dc, program, hostOf, tagOf) {
  const holeTy = (name) => {
    const fn = (program?.actors || []).flatMap(a => a.functions || []).find(f => f.name === name);
    if (fn?.sigTy === undefined) throw new Error(`internal: no type for the hole '${name}'`);
    return fn.sigTy;
  };
  const children = [];
  let inRun = false;
  for (const c of dc.children || []) {
    if (c.type === 'text' || c.type === 'strinterp') {
      if (!inRun) children.push('Text');
      inRun = true;
      continue;
    }
    inRun = false;
    if (c.type === 'closure_ref') children.push(holeTy(c.name));
    else if (c.type === 'DomConstructor') children.push(hostOf(c.tag));
    else if (c.type === 'value') children.push(tagOf(c.expr.ty));
    else throw new Error('Unexpected DomConstructor child: ' + (c && c.type));
  }
  const ty = { children: dc.textOnly ? (children[0] ?? 'Text') : listTag(children) };
  for (const a of dc.attrs || []) {
    const v = a.value;
    if (v.type === 'text' || v.type === 'strinterp') ty[a.name] = 'Text';
    else if (v.type === 'closure_ref') ty[a.name] = holeTy(v.name);
    // A live value's parts, a List as children are.
    else if (v.type === 'parts') ty[a.name] = listTag(v.parts.map(p => (p.type === 'closure_ref' ? holeTy(p.name) : 'Text')));
    else throw new Error('Unexpected DomConstructor attr value type: ' + v.type);
  }
  return [[ty]];
}
