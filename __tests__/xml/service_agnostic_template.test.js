import { compileActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════
// Service-agnostic XML templating (js / rust / erlang).
//
// An XML element `<tag …>…</tag>` is a LANGUAGE form, not a DOM form. It lowers
// to a single Plover message: the generic `$new` construction op, a structured
// tuple payload `{children: [...], ...attrs}`, sent to the element factory
// address of *whatever service the tag was imported from*. There is no DOM, no
// browser, and — crucially — no hard-coded `HTML` anywhere in the language: the
// host service name comes from the author's DI import.
//
// These tests prove that by using fully fictional host services (`Scene`,
// `Canvas`) and asserting the behaviour is parametric in the service name: the
// SAME template body routes to `Scene:node` or `Canvas:node` purely by its
// import. If the language still privileged `HTML`, one of these would throw (the
// validate gate) or mis-route (`HTML:node`).
//
// A reactive hole in the template becomes a local-form lambda reference
// `#<:fn:@N>` (a lambda of the function that makes the element) carried in the payload — a lambda passed BY REFERENCE to the
// host service. The service invokes it back through Plover (the same mechanism as
// lambda_ref_invocation.test.js, here via the template carrier), and the actor
// replies with the live value.
// ═══════════════════════════════════════════════════════════════════════════

// A fictional host service exporting one element factory, `node`. The signature
// is a placeholder — element construction uses the generic `$new` op, not this
// method — it exists only so the `use :node = "Scene"` destructure resolves.
const HOST = { public: { node: [{ args: ['Anything'], re: ['Anything'], writes: false }] } };

// Scene exports two factories, for the nested-element case.
const SCENE = {
  public: {
    node: [{ args: ['Anything'], re: ['Anything'], writes: false }],
    leaf: [{ args: ['Anything'], re: ['Anything'], writes: false }],
  },
};

// One Scene script for both describes: the plain template, a nested one, and one
// with a reactive hole. Canvas compiles the same `build.` body on its own.
const scene = `
  use :node, :leaf = "Scene"
  status *Text = "ready"
  @build. = { <node x="1">hello</node> }
  @nested. = { <node><leaf>deep</leaf></node> }
  @hole. = { <node label={ status }>x</node> }
`;
const remotes = [{ path: 'Scene', service: SCENE }];

// ── The de-coupling proof: addressing tracks the imported service name ────────

describe('service-agnostic templating — `$new` routes to the imported service', () => {
  it('routes to `Scene node` when the tag is imported from Scene', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'build.', fr: 'caller' } },
      { output: { id: expect.any(String), op: { $new: { children: 'hello', x: '1' } }, ty: { children: ['%t', 'List', 'Text'], x: 'Text' }, to: 'Scene:node', fr: ':build.' } },
    );
  });

  it('routes the SAME template body to `Canvas node` when imported from Canvas', async () => {
    const src = `
      use :node = "Canvas"
      @build. = { <node x="1">hello</node> }
    `;
    const actor = await (await compileActor(src, { compileOptions: { remotes: [{ path: 'Canvas', service: HOST }] } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'build.', fr: 'caller' } },
      { output: { id: expect.any(String), op: { $new: { children: 'hello', x: '1' } }, ty: { children: ['%t', 'List', 'Text'], x: 'Text' }, to: 'Canvas:node', fr: ':build.' } },
    );
  });

  it('routes a nested child element to the host service too', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await actor.sendAsync({ id: '1', op: 'nested.', fr: 'caller' });
    // The inner <leaf> is pre-dispatched as its own $new to `Scene:leaf`; the
    // outer <node> $new awaits that child's address before it can fire, so with
    // no service answering, only the child send is observable here. That it
    // routes to the imported host (not a privileged `HTML`) is the point.
    const leafSend = actor.posts.find(p => p.op !== null && typeof p.op === 'object' && '$new' in p.op && p.to === 'Scene:leaf');
    expect(leafSend).toBeTruthy();
    expect(leafSend.op.$new).toEqual({ children: 'deep' });
  });
});

// ── Lambda by reference, through the template, invoked back over Plover ───────────

describe('service-agnostic templating — reactive hole is a lambda ref invoked over Plover', () => {
  it('carries the reactive hole to the host service as a local-form lambda ref', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await actor.sendAsync({ id: '1', op: 'hole.', fr: 'caller' });
    const post = actor.posts.find(p => p.op !== null && typeof p.op === 'object' && '$new' in p.op);
    expect(post.to).toBe('Scene:node');
    // The hole is a lambda of `hole.`'s, at its address.
    expect(post.op.$new.label).toBe('#<:hole.:@0>');
  });

  it('runs the reactive lambda when the host invokes the reference through Plover', async () => {
    const actor = await (await compileActor(scene, { compileOptions: { remotes } })).spawn();
    await actor.sendAsync({ id: '1', op: 'hole.', fr: 'caller' });
    const post = actor.posts.find(p => p.op !== null && typeof p.op === 'object' && '$new' in p.op);
    expect(post.op.$new.label).toBe('#<:hole.:@0>');

    const before = actor.posts.length;
    // Host promoted our #<:hole.:@0> to a full address and now invokes the callback
    // through Plover (no args — a reactive read), delivered to us relative to us.
    // The actor replies with the value.
    await actor.sendAsync({ id: '9', op: '@0', to: ':hole.:@0', fr: 'Scene' });
    const fired = actor.posts.slice(before);
    expect(fired).toContainEqual(
      expect.objectContaining({ re: 'ready', to: 'Scene' }),
    );
  });
});
