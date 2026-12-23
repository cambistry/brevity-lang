import { compileTree } from '../helpers.js';
import { document as DIR } from '../../../plover/dir.mjs';

const remotes = [{ path: 'Dir', service: DIR }];

describe('a chain through a Dir entry\'s views — compile errors', () => {
  it('<- on a field needs its set, as on any cell', () => {
    expect(() => compileTree(`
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
    expect(() => compileTree(`
      use Dir
      tickets = Dir("./tickets/*.md")
      @go! = (k Text) -> { tickets[k].body <- "x" }
    `, { remotes })).toThrow("a Dir's entry is written whole");
  });
});
