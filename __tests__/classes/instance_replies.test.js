import { expectBehavior } from '../helpers.js';

// An instance's reply is its value wherever the caller puts it: in a field of a tuple it
// replies too, a List of records and a List mapped from them alike, as a cell of its own is.
// A read of its public cell alike: typed as the cell is; of a constructor param it publishes, as
// the param.
describe('an instance\'s List reply, put in a reply\'s field', () => {
  const script = `
    term Entry(key: Text, time: Integer)
    Box = (start Integer, @label: Text = "y") -> *{
      @es *List[Entry] = [Entry(key: "a", time: start)]
      @get = { @es }
      @keys = { List.map(@es) (e Entry) -> { e.key } }
      @n *Integer = start
      @two = { return 2 }
      @none = { List.filter(@es) (e Entry) -> { false } }
    }
    b = Box(1)
    mine *List[Entry] = [Entry(key: "m", time: 2)]
    boxes *List[Box] = [Box(3)]
    @heldInIf = (c Boolean) -> {
      held = List.at(boxes, 0) as Box
      r List[Entry] = if (c) held.get() else held.none()
      return (n: List.size(r), x: r)
    }
    @viaGet = { return (x: b.get()) }
    @viaKeys = { return (x: b.keys()) }
    @fileCell = { return (x: mine) }
    @viaCell = { return (x: b.es) }
    @direct = { b.n }
    @param = { return b.label }
    @paramNamed = { return l: b.label }
    @paramWhole = { b.label }
    @inIfPlain = (c Boolean) -> {
      return if (c) b.label else "z"
    }
    @inIfNamed = { return l: if (true) b.label else "z" }
    @inIfCell = { return if (true) b.n else 0 }
    @inIfBound = (c Boolean) -> {
      if (c) {
        v = if (true) b.label else "z"
        t Text = if (true) b.label else "z"
        return v, t
      }
      u = if (true) b.label else "z"
      return u
    }
    @inIf = {
      w = (c Boolean) -> if (c) b.label else "z"
      return ...w(true)
    }
    @lamParam = {
      w = () -> b.label
      return ...w()
    }
    @lamCell = {
      w = () -> { return b.n }
      return ...w()
    }
    @lamBound = {
      w = () -> b.n
      v = w()
      return v
    }
    @lamWhole = {
      w = () -> { b.n }
      return ...w()
    }
    @lamNamed = {
      w = () -> { return k: b.label }
      return ...w()
    }
    K = () -> *{
      kb = Box(2, label: "z")
      @cell = { return kb.n }
      @cellNamed = { return v: kb.n }
      @cellWhole = { kb.n }
      @cellBound = {
        v Integer = kb.n
        return v
      }
      @label = { return kb.label }
      @keysBound = {
        v = kb.keys()
        return v
      }
      @lamLabel = {
        w = () -> kb.label
        return ...w()
      }
      @fileLabel = (c Boolean) -> b.label
      @fileIf = (c Boolean) -> if (c) b.label else "z"
      @fileNamed = { return l: b.label }
      @fileCell = { return b.n }
    }
    k = K()
    @inClassCell = { return k.cell() }
    @inClassNamed = { return ...k.cellNamed() }
    @inClassWhole = { return k.cellWhole() }
    @inClassBound = { return k.cellBound() }
    @inClassLabel = { return k.label() }
    @inClassKeys = { return k.keysBound() }
    @inClassLam = { return k.lamLabel() }
    @inClassFileLabel = (c Boolean) -> { return k.fileLabel(c) }
    @inClassFileIf = (c Boolean) -> { return k.fileIf(c) }
    @inClassFileNamed = { return ...k.fileNamed() }
    @inClassFileCell = { return k.fileCell() }
    @guardCall = (bx Box) -> {
      if (1 < 2) {
        return k: bx.two()
      }
      return k: bx.two()
    }
    @guardLabel = (bx Box) -> {
      if (1 < 2) {
        return k: bx.label
      }
      return k: bx.label
    }
    @viaGuardCall = { return ...@guardCall(Box(1, label: "y")) }
    @viaGuardLabel = { return ...@guardLabel(Box(1, label: "y")) }
  `;

  it('a List of records, a List mapped from them, and a cell of our own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaGet', fr: 'c' } },
      { output: { id: '1', re: { x: { key: 'a', time: 1 } }, ty: { x: ['%t', 'List', ':Entry'] }, to: 'c' } },
      { input: { id: '2', op: 'viaKeys', fr: 'c' } },
      { output: { id: '2', re: { x: 'a' }, ty: { x: ['%t', 'List', 'Text'] }, to: 'c' } },
      { input: { id: '3', op: 'fileCell', fr: 'c' } },
      { output: { id: '3', re: { x: { key: 'm', time: 2 } }, ty: { x: ['%t', 'List', ':Entry'] }, to: 'c' } },
    );
  });

  it('of an instance taken from a cell, bound through an if as its List type: a List of one and an empty one', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { heldInIf: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: { n: 1, x: { key: 'a', time: 3 } }, ty: { n: 'Integer', x: ['%t', 'List', ':Entry'] }, to: 'c' } },
      { input: { id: '2', op: { heldInIf: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: { n: 0, x: [] }, ty: { n: 'Integer', x: ['%t', 'List'] }, to: 'c' } },
    );
  });

  it('a read of a constructor param it publishes, replied, in a field and as a function\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'param', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'paramNamed', fr: 'c' } },
      { output: { id: '2', re: { l: 'y' }, ty: { l: 'Text' }, to: 'c' } },
      { input: { id: '3', op: 'paramWhole', fr: 'c' } },
      { output: { id: '3', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('in an if beside a literal: its published param, either side, named, in a lambda, bound in a guard and after it; its cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inIfPlain: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { inIfPlain: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'inIfNamed', fr: 'c' } },
      { output: { id: '3', re: { l: 'y' }, ty: { l: 'Text' }, to: 'c' } },
      { input: { id: '4', op: 'inIfCell', fr: 'c' } },
      { output: { id: '4', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'inIf', fr: 'c' } },
      { output: { id: '5', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: { inIfBound: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '6', re: ['y', 'y'], ty: ['Text', 'Text'], to: 'c' } },
      { input: { id: '7', op: { inIfBound: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '7', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('a read of its public cell, in a field and as a function\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCell', fr: 'c' } },
      { output: { id: '1', re: { x: { key: 'a', time: 1 } }, ty: { x: ['%t', 'List', ':Entry'] }, to: 'c' } },
      { input: { id: '2', op: 'direct', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('read by a lambda local: its published param, its cell braced, bound, as its value, named; in a class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lamParam', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'lamCell', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'lamBound', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'lamWhole', fr: 'c' } },
      { output: { id: '4', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'lamNamed', fr: 'c' } },
      { output: { id: '5', re: { k: 'y' }, ty: { k: 'Text' }, to: 'c' } },
      { input: { id: '6', op: 'inClassLam', fr: 'c' } },
      { output: { id: '6', re: 'z', ty: 'Text', to: 'c' } },
    );
  });

  it('read in a class\'s function, of an instance the class holds: its cell, its published param, a call bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inClassCell', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inClassNamed', fr: 'c' } },
      { output: { id: '2', re: { v: 2 }, ty: { v: 'Integer' }, to: 'c' } },
      { input: { id: '3', op: 'inClassWhole', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'inClassBound', fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'inClassLabel', fr: 'c' } },
      { output: { id: '5', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: 'inClassKeys', fr: 'c' } },
      { output: { id: '6', re: 'a', ty: ['%t', 'List', 'Text'], to: 'c' } },
    );
  });

  it('read in a class\'s function, of the file\'s instance: its published param bare, in an if, named; its cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inClassFileLabel: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { inClassFileIf: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { inClassFileIf: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: 'inClassFileNamed', fr: 'c' } },
      { output: { id: '4', re: { l: 'y' }, ty: { l: 'Text' }, to: 'c' } },
      { input: { id: '5', op: 'inClassFileCell', fr: 'c' } },
      { output: { id: '5', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param\'s instance, its call and its published param, returned named from a guard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaGuardCall', fr: 'c' } },
      { output: { id: '1', re: { k: 2 }, ty: { k: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: 'viaGuardLabel', fr: 'c' } },
      { output: { id: '2', re: { k: 'y' }, ty: { k: 'Text' }, to: 'c' } },
    );
  });
});

// Replied bare, the List goes out as it does in a field.
describe('an instance\'s List reply, replied bare', () => {
  const script = `
    term Entry(key: Text, time: Integer)
    Box = (start Integer) -> *{
      @es *List[Entry] = [Entry(key: "a", time: start)]
      @get = { @es }
    }
    b = Box(1)
    mine *List[Entry] = [Entry(key: "m", time: 2)]
    @bareGet = { b.get() }
    @fileBare = { mine }
  `;

  it('a List of records from an instance, and a cell of our own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bareGet', fr: 'c' } },
      { output: { id: '1', re: { key: 'a', time: 1 }, ty: ['%t', 'List', ':Entry'], to: 'c' } },
      { input: { id: '2', op: 'fileBare', fr: 'c' } },
      { output: { id: '2', re: { key: 'm', time: 2 }, ty: ['%t', 'List', ':Entry'], to: 'c' } },
    );
  });
});
