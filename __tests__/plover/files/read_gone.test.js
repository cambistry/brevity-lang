import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createFiles } from '../../../plover/file.mjs';

// A file removed between its stat and its read (a checkout, a stash) is missing, as one removed
// before its stat is: a File, or a Dir's watch reading it, never throws for it.
const root = mkdtempSync(join(tmpdir(), 'plover-read-gone-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('a file gone by its read', () => {
  it('is missing, as one gone by its stat is', () => {
    const path = join(root, 'gone.txt');
    writeFileSync(path, 'here');
    // The read removes the file first: the stat saw it, the read finds it gone.
    const files = createFiles({ post: () => {}, read: (p) => { rmSync(p); return readFileSync(p); } });
    expect(files.current(files.at(path))).toEqual({ text: null, version: null });
    expect(files.current(files.at(join(root, 'never.txt')))).toEqual({ text: null, version: null });
  });

  it('any other failure of the read is thrown', () => {
    const path = join(root, 'denied.txt');
    writeFileSync(path, 'here');
    const files = createFiles({ post: () => {}, read: () => { throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); } });
    expect(() => files.current(files.at(path))).toThrow('EACCES');
  });
});
