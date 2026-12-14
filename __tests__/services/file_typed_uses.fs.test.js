import { createActor } from '../helpers.js';
import { document as FILE } from '../../opre/file.mjs';

// A File's read at a typed use, as the bv board writes them (kanban/bv/view/faults.bv,
// model/tickets.bv): a size bound untyped in a sub, compared with a cell and written to it; and a
// read taken apart in a loop, its Text or null given a fallback. The host is played by the test.

const script = `
  use File
  log = File("./log.txt")
  seen *Integer = 0 - 1
  last *Text = ""
  sub log.read, (t Text | null, v Text | null) -> {
    all = Text.lines(t ?? "")
    entries = List.filter(all) (l) -> { l != "" }
    n = List.size(entries)
    if seen >= 0 and n > seen { last <- List.last(entries) as Text }
    seen <- n
  }
  @reread = (k Integer) -> {
    i *Integer = 0
    out *Text = ""
    repeat while i < k {
      text, version = log.read
      was = text ?? ""
      out <- "#{out}#{was}"
      i <- i + 1
    }
    out
  }
`;
const remotes = [{ path: 'File', service: FILE }];

describe('typed uses of a File\'s read', () => {
  it('a size in a sub, compared with a cell and written to it', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./log.txt'], '$new'], ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', from: 'File' } },
        { output: { id: '2', op: '$sub', to: 'File:1:read' } },
        { input: { id: '2', re: ['a\n', 'v1'], ty: ['Text', 'Text'] } },
        { input: { id: '2', re: ['a\nb\n', 'v2'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', test: { get: '~last' }, from: 't' } },
        { output: { id: 'b', re: 'b', ty: 'Text', to: 't' } },
        { input: { id: 'c', op: [[1], 'reread'], ty: 'Integer', from: 't' } },
        { output: { id: '3', op: 'read', to: 'File:1', from: ':reread' } },
        { input: { id: '3', re: [null, null], ty: [null, null] } },
        { output: { id: 'c', re: '', ty: 'Text', to: 't' } },
      ],
    });
  });
});
