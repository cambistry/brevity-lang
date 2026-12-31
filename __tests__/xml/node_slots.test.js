import { compileActor, expectActorBehavior } from '../helpers.js';

// `{ expr }` in an element's content is a node slot (notes/element-content-by-type-2026-12-27.md):
// its value is made where the element is, so it reads what's in scope there (a param), and goes
// in the element's `$new` as one of its children, typed by its own type: a Text, an element, or a
// List of them. `children` is a List, tagged as one (notes/wire-list-tags-2026-12-10.md): one
// child travels as itself. The host here declares no children slot, so its content is nodes.

const SCENE = { public: { node: [{ args: ['Anything'], re: ['Anything'], writes: false }] } };
const remotes = [{ path: 'Scene', service: SCENE }];

const scene = `
  use :node = "Scene"
  @one. = (t Text) -> { <node>a { t } b</node> }
  @many. = (xs List[Text]) -> { <node>{ xs }</node> }
  @escaped. = { <node>a \\{ b }</node> }
  word = () -> "w"
  @called. = { <node>{ word() }</node> }
`;

describe('a node slot goes in the element\'s children, typed by its value', () => {
  it('a Text from a param, between runs', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: { 'one.': 'x' }, ty: 'Text', fr: 'caller' } },
      { output: { id: expect.any(String), op: { $new: { children: ['a ', 'x', ' b'] } }, ty: { children: ['%t', 'List', ['Text', 'Text', 'Text']] }, to: 'Scene:node', fr: ':one.' } },
    );
  });

  it('a List, as one child', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: { 'many.': ['p', 'q'] }, ty: ['%t', 'List', ['Text', 'Text']], fr: 'caller' } },
      { output: { id: expect.any(String), op: { $new: { children: ['p', 'q'] } }, ty: { children: ['%t', 'List', ['%t', 'List', ['Text', 'Text']]] }, to: 'Scene:node', fr: ':many.' } },
    );
  });

  it('a call\'s value', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'called.', fr: 'caller' } },
      { output: { id: expect.any(String), op: { $new: { children: 'w' } }, ty: { children: ['%t', 'List', 'Text'] }, to: 'Scene:node', fr: ':called.' } },
    );
  });

  it('`\\{` is a literal brace', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'escaped.', fr: 'caller' } },
      { output: { id: expect.any(String), op: { $new: { children: 'a { b }' } }, ty: { children: ['%t', 'List', 'Text'] }, to: 'Scene:node', fr: ':escaped.' } },
    );
  });
});
