// `Command`, a service of the host beside `File` and `Dir`: the command line a program was run
// with. A program says `use Command` and reads it; no file is behind it, and it's the same for
// the whole run, so it answers reads only.
//
//   args      the arguments after the app's path, raw and in order:
//             `wire run kanban/bv --print active` gives ["--print", "active"]
//   program   the app's path as it was given (`kanban/bv`), for a usage message
//   cwd       the absolute folder it was run from: a relative path in `args` is read from it
import { genericOf } from '../src/type_enc.js';
import { _bv_reply_of } from '../src/codegen/javascript/runtime/wire.js';
import { opName, wireText } from './file.mjs';

// A List of Text: its tag, `ty`'s, and its type as the document writes it.
const TEXTS = genericOf('List', ['Text']);
const TEXTS_TYPE = ['List', 'Text'];

export const document = {
  public: {
    args: ['=f', { re: TEXTS_TYPE, writes: false }],
    program: ['=f', { re: 'Text', writes: false }],
    cwd: ['=f', { re: 'Text', writes: false }],
  },
};

// The host's Command service. `post` sends a message from it; `args` is the command line's
// arguments; `cwd`, the folder it was run from; `programOf(file)`, the path given for the app a
// sender's file is in.
export function createCommand({ post, args, cwd, programOf }) {
  const reply = (msg, re, ty) => post({ id: msg.id, ..._bv_reply_of(re, ty), to: msg.fr, fr: msg.to });
  const fail = (msg, why) => post({ id: msg.id, ex: { [opName(msg)]: why }, to: msg.fr, fr: msg.to });
  return {
    // A message to `Command` (rest: []): nothing is under it.
    receive(msg, fromFile, rest) {
      const op = opName(msg);
      if (rest.length || !Object.hasOwn(document.public, op)) return fail(msg, 'unhandled');
      if (op === 'args') return reply(msg, [args.map(wireText)], [TEXTS]);
      return reply(msg, [wireText(op === 'cwd' ? cwd : programOf(fromFile))], ['Text']);
    },
  };
}
