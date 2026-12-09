import { compileSource, createActor } from '../helpers.js';
import { document as DIR } from '../../opre/dir.mjs';

// A Dir's entry, `ds[k]`, is a File of the Dir's type, so a chain through its views reads
// and writes as on a File of that type (notes/type-view-chains-2026-11-29.md): a read reads
// the entry and reads through each view; a write of a part reads, puts back through each
// view, and writes the text on condition the version hasn't moved, failing with `conflict`
// when it has. The host is played by the test, with Dir's own document.

const script = `
  use Dir
  term Meta(status: Text)
  term Ticket(Text) {
    @meta = (d Ticket) -> {
      t Text = ...d
      Meta(status: Text.before(t, "\\n"))
    }
    set @meta = (d Ticket, m Meta) -> {
      t Text = ...d
      Ticket("#{m.status}\\n#{Text.after(t, "\\n")}")
    }
    @body = (d Ticket) -> {
      t Text = ...d
      Text.after(t, "\\n")
    }
    set @body = (d Ticket, b Text) -> {
      t Text = ...d
      Ticket("#{Text.before(t, "\\n")}\\n#{b}")
    }
  }
  tickets = Dir[Ticket]("./tickets/*.md")
  @status = (k Text) -> {
    s Text = tickets[k].meta.status
    return s
  }
  @review! = (k Text) -> { tickets[k].meta.status!("review") }
  @edit! = (k Text, b Text) -> { tickets[k].body <- b }
  @file! = (k Text) -> { tickets[k].meta <- Meta(status: "done") }
`;
const remotes = [{ path: 'Dir', service: DIR }];
describe('a chain through a Dir entry\'s views', () => {
  it('reads through each view', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'status'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':status' } },
        { input: { id: '2', re: ['inbox\n# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: ['inbox'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('a field\'s ! puts back through the view, a write on the version read', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'review!'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':review!' } },
        { input: { id: '2', re: ['inbox\n# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['review\n# A', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'Dir:1:[a.md]', from: ':review!' } },
        { input: { id: '3', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('<- on a view with a set writes that part, keeping the rest', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md', '# B'], 'edit!'], ty: [['Text', 'Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':edit!' } },
        { input: { id: '2', re: ['inbox\n# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['inbox\n# B', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'Dir:1:[a.md]', from: ':edit!' } },
        { input: { id: '3', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('a write whose version has moved fails with conflict', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'file!'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':file!' } },
        { input: { id: '2', re: ['inbox\n# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['done\n# A', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'Dir:1:[a.md]', from: ':file!' } },
        { input: { id: '3', re: ['conflict'], ty: ['Text'] } },
        { output: { id: 'a', ex: { 'file!': 'conflict' }, to: 'c' } },
      ],
    });
  });
});

describe('a chain through a Dir entry\'s views — compile errors', () => {
  it('<- on a field needs its set, as on any cell', () => {
    expect(() => compileSource(`
      use Dir
      term Meta(status: Text)
      term Ticket(Text) {
        @meta = (d Ticket) -> Meta(status: "inbox")
        set @meta = (d Ticket, m Meta) -> d
      }
      tickets = Dir[Ticket]("./tickets/*.md")
      @go! = (k Text) -> { tickets[k].meta.status <- "review" }
    `, { remotes })).toThrow("'tickets[…].meta.status <- …': 'status' is a field of 'Meta', and has no set");
  });

  it('a Dir of Text has no views to chain through', () => {
    expect(() => compileSource(`
      use Dir
      tickets = Dir("./tickets/*.md")
      @go! = (k Text) -> { tickets[k].body <- "x" }
    `, { remotes })).toThrow("a Dir's entry is written whole");
  });
});
