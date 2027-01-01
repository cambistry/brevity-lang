import { compileTree, functionIn } from '../helpers.js';
import { extract } from '../../../index.js';

// Type forms lead with `=` (`=or`, `=opt`, `=f`, `=many`), and the types of a tuple's slots (a
// function's `args` and `re`, a term's definition) are written as a tuple value is: `"="` heads two
// or more, the named part last, one slot is its type alone, none is `[]`. A generic is its name then
// its one parameter, a Map's its entry's, a tuple's slots' types. A service document writes each op as
// its function type, one `=f` form, its profiles in order
// (notes/wire-values-carry-their-heads-2027-01-01.md).

describe("a function's type", () => {
  const tree = compileTree(String.raw`
    @mixed = (a Integer, b Text?, k: Integer) -> a
    @two = (a Integer) -> { return a, "x" }
    @none = () -> ()
    @named = (a Integer) -> (n: a)
    @maybe = (c Boolean) -> { if (c) { return 5 } }
  `);

  it('is its `=f` form, its args and reply in the tuple form', () => {
    expect(functionIn(tree, '@mixed').valueTy).toEqual(['=f', { args: ['=', 'Integer', ['=opt', ['=or', 'Text', null]], { k: 'Integer' }], re: 'Integer', writes: false }]);
    expect(functionIn(tree, '@two').valueTy).toEqual(['=f', { args: 'Integer', re: ['=', 'Integer', 'Text'], writes: false }]);
    expect(functionIn(tree, '@none').valueTy).toEqual(['=f', { re: [], writes: false }]);
    expect(functionIn(tree, '@named').valueTy).toEqual(['=f', { args: 'Integer', re: { n: 'Integer' }, writes: false }]);
  });

  it('replies a union of shapes, each in the tuple form', () => {
    expect(functionIn(tree, '@maybe').valueTy).toEqual(['=f', { args: 'Boolean', re: ['=or', 'Integer', []], writes: false }]);
  });
});

describe('a service document', () => {
  const { interface: iface } = extract(String.raw`
    term Point(Integer, Integer)
    term Tag(Text)
    term Dot()
    @at = (p Point) -> p
    @f = (a Integer) -> a
    @f = (a Text, b Text) -> a
    @go = (xs List[Integer], k: Text) -> k
    count *Integer = 0
    @self! = (a Integer) -->
      count <- a
      if (a > 0) { return self }
      return a
    end @self!
  `);

  it('writes each op as its `=f` form, an overload its profiles in order', () => {
    expect(iface.service.public.f).toEqual(['=f',
      { args: 'Integer', re: 'Integer', writes: false },
      { args: ['=', 'Text', 'Text'], re: 'Text', writes: false },
    ]);
    expect(iface.service.public['self!']).toEqual(['=f', { args: 'Integer', re: ['=or', 'Integer', ':*'], writes: true }]);
    expect(iface.service.public.go).toEqual(['=f', { args: ['=', ['List', 'Integer'], { k: 'Text' }], re: 'Text', writes: false }]);
  });

  it("writes a term's definition in the tuple form", () => {
    expect(iface.service.types).toEqual({ ':Point': ['=', 'Integer', 'Integer'], ':Tag': 'Text', ':Dot': [] });
  });
});

describe('a service document read back', () => {
  const service = {
    public: {
      one: ['=f', { args: 'Integer', re: 'Integer', writes: false }],
      two: ['=f', { args: ['=', 'Text', 'Text'], re: ['=', 'Text', 'Integer'], writes: false }],
      named: ['=f', { args: { k: 'Integer' }, re: { n: 'Integer' }, writes: false }],
      f: ['=f', { args: 'Integer', re: 'Integer', writes: false }, { args: ['=', 'Text', 'Text'], re: ['=', 'Text', 'Integer'], writes: false }],
    },
  };
  const tree = compileTree(String.raw`
    use S = "/services/s"
    @one = () -> S.one(1)
    @two = () -> { return ...S.two("a", "b") }
    @named = () -> { return ...S.named(k: 2) }
    @over = () -> { return ...S.f(1) }
  `, { remotes: [{ path: '/services/s', service }] });

  it('takes each profile, its args and reply read from the tuple form', () => {
    expect(functionIn(tree, '@one').valueTy).toEqual(['=f', { re: 'Integer', writes: false }]);
    expect(functionIn(tree, '@two').valueTy).toEqual(['=f', { re: ['=', 'Text', 'Integer'], writes: false }]);
    expect(functionIn(tree, '@named').valueTy).toEqual(['=f', { re: { n: 'Integer' }, writes: false }]);
    expect(functionIn(tree, '@over').valueTy).toEqual(['=f', { re: ['=or', 'Integer', ['=', 'Text', 'Integer']], writes: false }]);
  });

  it('refuses an op that is not its `=f` form', () => {
    expect(() => compileTree(String.raw`
      use S = "/services/s"
      @one = () -> S.f(1)
    `, { remotes: [{ path: '/services/s', service: { public: { f: [{ args: ['Integer'], re: ['Integer'], writes: false }] } } }] }))
      .toThrow("The op 'f' of a service document is its function type, an '=f' form");
  });
});

describe('a generic in a service document', () => {
  const { interface: iface } = extract(String.raw`
    term Pt(Integer, Integer)
    @m = (m Map[Text, Integer]) -> 1
    @l2 = (xs List[List[Integer]]) -> 1
    @mv = (m Map[Integer, List[Pt]]) -> 1
    @lt = (xs List[(Integer, Text)]) -> 1
    @o = (xs List[Integer]?) -> 1
    @e = () -> []
    @any *Map = {}
  `);
  const args = (op) => iface.service.public[op][1].args;

  it('is its name then its parameter, a Map\'s its entry\'s tuple form', () => {
    expect(args('m')).toEqual(['Map', ['=', 'Text', 'Integer']]);
    expect(args('l2')).toEqual(['List', ['List', 'Integer']]);
    expect(args('mv')).toEqual(['Map', ['=', 'Integer', ['List', ':Pt']]]);
    expect(args('lt')).toEqual(['List', ['=', 'Integer', 'Text']]);
    expect(args('o')).toEqual(['=opt', ['=or', ['List', 'Integer'], null]]);
    expect(iface.service.public.e).toEqual(['=f', { re: ['List', 'Anything'], writes: false }]);
    expect(iface.service[':any'].public.$get).toEqual(['=f', { re: ['Map', ['=', 'Anything', ['=or', 'Anything', null]]], writes: false }]);
  });
});

describe('a generic in a service document read back', () => {
  const service = {
    public: {
      m: ['=f', { args: ['Map', ['=', 'Text', 'Integer']], re: ['Map', ['=', 'Text', ['List', 'Integer']]], writes: false }],
      lt: ['=f', { re: ['List', ['=', 'Integer', 'Text']], writes: false }],
      any: ['=f', { re: ['Map', '='], writes: false }],
    },
  };
  const tree = compileTree(String.raw`
    use S = "/services/s"
    @m = () -> S.m({ "a" => 1 })
    @lt = () -> S.lt()
    @any = () -> S.any()
  `, { remotes: [{ path: '/services/s', service }] });

  it('reads the name and its parameter', () => {
    expect(functionIn(tree, '@m').valueTy).toEqual(['=f', { re: ['Map', ['=', 'Text', ['List', 'Integer']]], writes: false }]);
    expect(functionIn(tree, '@lt').valueTy).toEqual(['=f', { re: ['List', ['=', 'Integer', 'Text']], writes: false }]);
    expect(functionIn(tree, '@any').valueTy).toEqual(['=f', { re: ['Map', '='], writes: false }]);
  });

  it('refuses an array in a type\'s place that is no type', () => {
    const read = (re) => () => compileTree(String.raw`
      use S = "/services/s"
      @f = () -> S.f()
    `, { remotes: [{ path: '/services/s', service: { public: { f: ['=f', { re, writes: false }] } } }] });
    expect(read(['=t', 'List', ['Integer']])).toThrow('is no type');
    expect(read(['Map', 'Text'])).toThrow("a Map's parameter is its entry's type, a tuple's");
  });
});

describe('a receiver in a service document', () => {
  const { interface: iface } = extract(String.raw`
    Box = () -> *{ @v = () -> 1 }
    @take = (b Box) -> 1
    @any = (a Actor) -> 1
    @opt = (b Box?) -> 1
    @lst = (bs List[Box]) -> 1
    @mk = () : Box -> Box()
  `);
  const sig = (op) => iface.service.public[op][1];

  it('is "&", an instance its maker\'s value', () => {
    expect(sig('take').args).toEqual(['&', ':~Box']);
    expect(sig('any').args).toEqual('&');
    expect(sig('opt').args).toEqual(['=opt', ['=or', ['&', ':~Box'], null]]);
    expect(sig('lst').args).toEqual(['List', ['&', ':~Box']]);
    expect(sig('mk').re).toEqual(['&', ':~Box']);
  });

  it("is a function value's type's, whose names are each checked", () => {
    const tree = compileTree(String.raw`
      Box = () -> *{ @v = () -> 1 }
      use1 = (b Box) -> 1
      peer = (a Actor) -> 2
      @fb = () -> &use1
      @fa = () -> &peer
    `);
    expect(functionIn(tree, '@fb').valueTy).toEqual(['=f', { re: ['=f', { args: ['&', ':~Box'], re: 'Integer', writes: false }], writes: false }]);
    expect(functionIn(tree, '@fa').valueTy).toEqual(['=f', { re: ['=f', { args: '&', re: 'Integer', writes: false }], writes: false }]);
  });
});

describe('a receiver in a service document read back', () => {
  const service = (re) => ({
    public: { make: ['=f', { re, writes: false }], peer: ['=f', { re: '&', writes: false }] },
    ':T': { public: { $new: ['=f', { re: ['&', ':T'], writes: false }] }, instance: { n: ['=f', { re: 'Integer', writes: false }] } },
  });
  const read = (re) => compileTree(String.raw`
    use S = "/services/s"
    @make = () -> S.make()
    @peer = () -> S.peer()
  `, { remotes: [{ path: '/services/s', service: service(re) }] });

  it('reads "&" as an actor, and an instance by its maker', () => {
    const tree = read(['&', ':T']);
    expect(functionIn(tree, '@peer').valueTy).toEqual(['=f', { re: '&', writes: false }]);
    expect(functionIn(tree, '@make').valueTy).toEqual(['=f', { re: ['&', '/services/s:T'], writes: false }]);
  });

  it("refuses a class's address where a type stands", () => {
    expect(() => read(':T')).toThrow(`The service document names its class ':T' where a type stands: an instance of it is ["&", ":T"]`);
  });
});
