import { extract } from '../../index.js';
import { createActor } from '../helpers.js';

// A grant to a function of another file, its document that file's own (`use Svc = "./svc"`), is
// checked against the document as one written where it's declared is, and goes as the entry's
// address (src/entry_grants.js). The document states the ref param as its ref type, `*Text`.
const svc = extract(`
  @put! = (x *Text, v Text) -> { x <- "#{x}+#{v}" }
`).interface.service;

describe('an entry granted to a function of a file documented in its own file', () => {
  const script = `
    use Svc = "./svc"
    C = () -> *{
      @log *List[Text] = []
      @[key Text] = { return "#{key}!" }
      set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
      @written = {
        l List[Text] = @log
        return l
      }
    }
    c = C()
    @written = {
      l List[Text] = c.written()
      return l
    }
    @go! = (k Text) -> { Svc.put!(*c[k], "v") }
  `;

  it('goes as its address, and is read and written there', async () => {
    await createActor(script, {
      compileOptions: { remotes: [{ path: './svc', service: svc }] },
      expects: [
        { input: { id: '1', op: { 'go!': 'g' }, ty: 'Text', fr: 'c' } },
        { output: { id: '1', op: { 'put!': ['#<:~C:1:[g]>', 'v'] }, ty: ['*Text', 'Text'], to: './svc', fr: ':go!' } },
        { input: { id: 's1', op: '$get', to: ':~C:1:[g]', fr: './svc' } },
        { output: { id: 's1', re: 'g!', ty: 'Text', to: './svc', fr: ':~C:1:[g]' } },
        { input: { id: 's2', op: { $set: 'g!+v' }, ty: 'Text', to: ':~C:1:[g]', fr: './svc' } },
        { output: { id: 's2', re: '#<:~C:1:[g]>', ty: '*Text', to: './svc', fr: ':~C:1:[g]' } },
        { input: { id: '1', re: [], fr: './svc' } },
        { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
        { input: { id: '2', op: 'written', fr: 'c' } },
        { output: { id: '2', re: 'g=g!+v', ty: ['%t', 'List', 'Text'], to: 'c' } },
      ],
    });
  });
});

// A callee known only by value isn't granted to (its params aren't known here): a function that
// makes the call is passed instead.
describe('a grant made by a function passed by value', () => {
  const script = `
    a *Integer = 0
    bump! = (n *Integer) -> { n <- n + 1 }
    twice! = (f () => ()) -> {
      f()
      f()
    }
    @go! = () -> { twice!(() -> { bump!(*a) }) }
    @get = { return a }
  `;

  it('writes the cell each time it is called', async () => {
    await createActor(script, {
      expects: [
        { input: { id: '1', op: 'go!', fr: 'c' } },
        { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
        { input: { id: '2', op: 'get', fr: 'c' } },
        { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});
