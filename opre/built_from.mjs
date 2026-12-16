// What a target's binary (erlang's `.beam`, rust's executable) was built from: the hash of its
// generated source, in `<binary>.from`, written only once the binary is built. A binary is
// current when that hash is its source's as it stands: a build stopped between writing the
// source and building the binary leaves it stale, and a compiler change that generates the same
// source leaves it current.
import { createHash } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';

const hashOfFile = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const recordOf = (binary) => `${binary}.from`;

export function markBuilt(source, binary) {
  writeFileSync(recordOf(binary), hashOfFile(source));
}

export function isBuilt(source, binary) {
  if (!existsSync(binary) || !existsSync(recordOf(binary))) return false;
  return readFileSync(recordOf(binary), 'utf8') === hashOfFile(source);
}
