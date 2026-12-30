import { encodeParams, encodeEntries, typeScope } from '../../src/wire_types.js';
import { encodeTypeText } from '../../src/parser_types.js';
import { parseTypeTree } from '../../src/parser.js';

// Brevity type notation as a Wire type: notes/wire-type-encoding-2026-11-21.md
// ("Types", "Addresses"). Each type the parser accepts, encoded in a file that
// declares a type `Point`, a type `X` in its class `W`, classes `T` and `@Pub`,
// and uses a service `Svc` ("./svc") with a class `C` and a binding `:B` of
// another service's class.

const scope = typeScope({
  types: ['Point', 'W::X'],
  classes: ['T', '@Pub', 'W'],
  services: { Svc: './svc' },
  serviceClasses: (path, rest) => path === './svc' && rest.join(':') === 'C',
  bindings: { B: { address: './other:B', isClass: true } },
});

describe('a type is an address', () => {
  it('a name the file does not declare is the parent\'s', () => {
    expect(encodeTypeText('Integer', scope)).toEqual('Integer');
    expect(encodeTypeText('Anything', scope)).toEqual('Anything');
    expect(encodeTypeText('Actor', scope)).toEqual('Actor');
  });

  it('the file\'s own type has a leading colon', () => {
    expect(encodeTypeText('Point', scope)).toEqual(':Point');
    expect(encodeTypeText('W::X', scope)).toEqual(':W:X');
  });

  it('a class in a type position is an instance of it', () => {
    expect(encodeTypeText('T', scope)).toEqual(':T');
    expect(encodeTypeText('@Pub', scope)).toEqual(':Pub');
  });

  it('a type reached through another service', () => {
    expect(encodeTypeText('Svc', scope)).toEqual('./svc');
    expect(encodeTypeText('Svc::Point', scope)).toEqual('./svc:Point');
    expect(encodeTypeText('Svc::C', scope)).toEqual('./svc:C');
    expect(encodeTypeText('B', scope)).toEqual('./other:B');
  });
});

describe('a generic is its name, then its parameters', () => {
  it('a List\'s parameter is its element', () => {
    expect(encodeTypeText('List[Integer]', scope)).toEqual(['%t', 'List', ['Integer']]);
    expect(encodeTypeText('List[Text]', scope)).toEqual(['%t', 'List', ['Text']]);
    expect(encodeTypeText('List', scope)).toEqual(['%t', 'List', [['%or', 'Anything', null]]]);
    expect(encodeTypeText('List[List[Integer]]', scope)).toEqual(['%t', 'List', [['%t', 'List', ['Integer']]]]);
    expect(encodeTypeText('List[Integer | null]', scope)).toEqual(['%t', 'List', [['%or', 'Integer', null]]]);
    expect(encodeTypeText('List[Integer] | null', scope)).toEqual(['%or', ['%t', 'List', ['Integer']], null]);
  });

  it('a container of one', () => {
    expect(encodeTypeText('Signed[Point]', scope)).toEqual(['%t', 'Signed', [':Point']]);
    expect(encodeTypeText('Signed[Integer]', scope)).toEqual(['%t', 'Signed', ['Integer']]);
    expect(encodeTypeText('Signed[List[Integer]]', scope)).toEqual(['%t', 'Signed', [['%t', 'List', ['Integer']]]]);
  });

  it('an anonymous shape is its entry list, one positional value alone that value', () => {
    expect(encodeTypeText('(Text, n: Integer)', scope)).toEqual(['Text', { n: 'Integer' }]);
    expect(encodeTypeText('(Text)', scope)).toEqual('Text');
    expect(encodeTypeText('(p: Point)', scope)).toEqual([{ p: ':Point' }]);
  });
});

describe('unions', () => {
  it('a union lists its members; null is JSON null', () => {
    expect(encodeTypeText('Integer | Text', scope)).toEqual(['%or', 'Integer', 'Text']);
    expect(encodeTypeText('Point | null', scope)).toEqual(['%or', ':Point', null]);
    expect(encodeTypeText('Integer | Text | null', scope)).toEqual(['%or', 'Integer', 'Text', null]);
  });
});

describe('a function type is its signature', () => {
  it('the arrow says whether it writes', () => {
    expect(encodeTypeText('(Integer) -> (Text)', scope)).toEqual(['%f', { args: ['Integer'], re: ['Text'], writes: false }]);
    expect(encodeTypeText('(Integer) => (Text)', scope)).toEqual(['%f', { args: ['Integer'], re: ['Text'], writes: true }]);
    expect(encodeTypeText('(Integer) ~> (Text)', scope)).toEqual(['%f', { args: ['Integer'], re: ['Text'] }]);
  });

  it('args and re are entry lists', () => {
    expect(encodeTypeText('(Integer, k: Text) -> (n: Integer, Text)', scope)).toEqual(['%f', { args: ['Integer', { k: 'Text' }], re: ['Text', { n: 'Integer' }], writes: false }]);
  });

  it('no args, and a reply carrying nothing', () => {
    expect(encodeTypeText('() -> ()', scope)).toEqual(['%f', { re: [], writes: false }]);
  });

  it('a silent function never replies', () => {
    expect(encodeTypeText('(Text) => .', scope)).toEqual(['%f', { args: ['Text'], writes: true }]);
  });

  it('a reply that is the receiver', () => {
    expect(encodeTypeText('() => self', scope)).toEqual(['%f', { re: [':*'], writes: true }]);
  });

  it('a reply that depends on the path', () => {
    expect(encodeTypeText('(Integer) -> (Integer) | (Text)', scope)).toEqual(['%f', { args: ['Integer'], re: ['%or', 'Integer', 'Text'], writes: false }]);
    expect(encodeTypeText('() => (Integer) | self', scope)).toEqual(['%f', { re: ['%or', 'Integer', ':*'], writes: true }]);
  });

  it('a function of a function', () => {
    expect(encodeTypeText('(on: (s: Point) => .) => .', scope)).toEqual(['%f', { args: [{ on: ['%f', { args: [{ s: ':Point' }], writes: true }] }], writes: true }]);
  });
});

describe('cells, interfaces and constructor profiles', () => {
  it('a cell encodes as its type', () => {
    expect(encodeTypeText('*Integer', scope)).toEqual('Integer');
    expect(encodeTypeText('&Point', scope)).toEqual(':Point');
  });

  it('an interface is no type that encodes', () => {
    expect(() => encodeTypeText('{ get () -> (Integer) }', scope)).toThrow("An interface can't be a type here: '{ get () -> (Integer) }'");
  });

  it('nor is a constructor profile', () => {
    expect(() => encodeTypeText('(start: Integer) -> *{ get () -> (Integer) }', scope)).toThrow("A constructor profile can't be a type here: '(start: Integer) -> *{ get () -> (Integer) }'");
  });
});

describe('entry lists', () => {
  it('positional entries are items, named entries sit in one object after them', () => {
    expect(encodeEntries([
      { name: 'y', type: parseTypeTree('Integer') },
      { name: null, type: parseTypeTree('Text') },
    ], scope)).toEqual(['Text', { y: 'Integer' }]);
  });

  it('an optional entry, positional or named', () => {
    expect(encodeEntries([
      { name: null, type: parseTypeTree('Boolean'), optional: true },
      { name: 'opts', type: parseTypeTree('List[Text]'), optional: true },
    ], scope)).toEqual([['%opt', 'Boolean'], { opts: ['%opt', ['%t', 'List', ['Text']]] }]);
  });

  it('params: positional by position, named by key, defaults optional', () => {
    expect(encodeParams(parseTypeTree('(a Integer, b: Text, c: Boolean = true) -> *{}').params, scope)).toEqual(['Integer', { b: 'Text', c: ['%opt', 'Boolean'] }]);
  });

  it('function-typed params', () => {
    expect(encodeParams(parseTypeTree('(f (Integer) -> (Text), on: (Point) => .) -> *{}').params, scope)).toEqual([
      ['%f', { args: ['Integer'], re: ['Text'], writes: false }],
      { on: ['%f', { args: [':Point'], writes: true }] },
    ]);
  });

  it('actor-typed params: a class, a service\'s class, a cell, a read-only cell', () => {
    expect(encodeParams(parseTypeTree('(t T, c: Svc::C, n *Integer, r: &Text) -> *{}').params, scope)).toEqual([':T', 'Integer', { c: './svc:C', r: 'Text' }]);
  });
});
