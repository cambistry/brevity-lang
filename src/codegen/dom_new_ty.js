// The `ty` of an element's `$new` arg: each value's own type, as the sender knows it. A
// Text run (text and `#{…}` pieces merged) is `Text`, a hole its function's signature, a
// nested element the host's class it was made as. `children` is a List, tagged as one: its
// children's types by position, one child's its tag alone, none's none
// (notes/opre-list-tags-2026-12-10.md; untyped-messages-are-suspect-2026-11-27.md):
//
//   { children: ['%t', 'List', ['Text', ['%f', { re: ['Text'], writes: false }], 'HTML:span']], class: 'Text' }
//   { children: ['%t', 'List', 'Text'] }      one child
//   { children: ['%t', 'List'] }              none
//
// The runs here are the ones each target's codegen builds its children from.
import { fnSignatureForm } from './fn_signature.js';

// `program`: the AST, whose actors hold each hole's function (`@N`); `hostOf(tag)`: the
// host's class for a tag, as the target addresses its `$new`.
// A List's tag, of its elements' tags by position.
export const listTag = (tags) => (tags.length === 0 ? ['%t', 'List'] : ['%t', 'List', tags.length === 1 ? tags[0] : tags]);

export function domNewTy(dc, program, hostOf) {
  const holeTy = (name) => {
    const fn = (program?.actors || []).flatMap(a => a.functions || []).find(f => f.name === name);
    if (!fn) throw new Error(`internal: no function for the hole '${name}'`);
    return fnSignatureForm(fn);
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
    else throw new Error('Unexpected DomConstructor child: ' + (c && c.type));
  }
  const ty = { children: listTag(children) };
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
