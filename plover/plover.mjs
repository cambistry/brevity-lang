#!/usr/bin/env node
// plover: build or run a Brevity app (plover/host.mjs).
//
//   plover build [--target <t>] <actor>
//                         builds the actor, the app's root, to its folder's .plover-build
//   plover run [--target <t>] [--faults <log>] [--trace <log>] <actor> [args…]
//                         builds it, then loads it, which runs the app; the app reads the
//                         args through Command (plover/command.mjs). With --faults, each fault (a handler's
//                         exception, and a crash of the process) is appended to <log>, read
//                         from the app's folder (notes/board-faults-2026-12-02.md). With
//                         --trace, each message the host routes between actors, and each file
//                         File reads from disk, is appended to <log>, read from the app's
//                         folder: one JSON object to a line, written as it happens, so a crash
//                         keeps what came before it. Past 50 MB (PLOVER_TRACE_MAX, in bytes) the
//                         log is moved to <log>.1, over the one before, and begun again.
//
// --target names the language every actor is built in: js (the default), erlang or rust. Each
// target's build sits beside the others', and a run uses its own.
//
// <actor> is a path as a `use` names one (a file, or a folder for its `__main__`), read from
// the root that plover/plover.json names (the repo's root).
import { closeSync, fstatSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'fs';
import { dirname, isAbsolute, join, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, start, recordFault } from './host.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, 'plover.json'), 'utf8'));
const root = resolve(here, config.root ?? '.');

const USAGE = 'usage: plover build [--target <t>] <actor> | plover run [--target <t>] [--faults <log>] [--trace <log>] <actor> [args…]';

async function main([command, ...rest]) {
  // `run`'s own options come before the actor, each once; what follows the actor is the app's.
  const opts = { '--faults': null, '--trace': null, '--target': null };
  let bad = false;
  while ((command === 'run' || command === 'build') && rest[0] in opts && (command === 'run' || rest[0] === '--target')) {
    bad = bad || opts[rest[0]] !== null || rest[1] === undefined;
    opts[rest[0]] = rest[1];
    rest = rest.slice(2);
  }
  const faultsArg = opts['--faults'];
  const traceArg = opts['--trace'];
  const target = opts['--target'] ?? 'js';
  const [path, ...extra] = rest;
  if (!['build', 'run'].includes(command) || !path || (command === 'build' && extra.length) || bad) {
    console.error(USAGE);
    return 2;
  }
  const app = appOf(path, { root });
  if (command === 'build') {
    const { out } = await build(app, { target });
    console.log(relative(root, out));
    return 0;
  }
  const faults = faultsArg === null ? null : resolve(app.dir, faultsArg);
  // A crash is kept too, before the process ends as Node ends it.
  if (faults) {
    const crash = (error) => {
      recordFault(faults, { crash: true, error });
      console.error(error?.stack ?? String(error));
      process.exit(1);
    };
    process.on('uncaughtException', crash);
    process.on('unhandledRejection', crash);
  }
  const trace = traceArg === null ? null : tracer(resolve(app.dir, traceArg), app.dir);
  // Loading the root runs the app. A message from it to no actor here has nowhere to go.
  await start([app], { args: extra, faults, trace, target, external: (msg) => console.error(`plover: no actor answers ${JSON.stringify(msg.to)}`) });
  return null;
}

// A trace log, appended to: each line written as it happens, unbuffered. A message is the
// file that sent it, read from the app's folder as a fault's actor is (a host service, such as
// `File`, by its name), and the message as it went; a read, the file read. Its size is capped:
// past `max` bytes it becomes `<log>.1`, and the log begins again, so two at most are kept.
function tracer(path, dir, max = Number(process.env.PLOVER_TRACE_MAX) || 50 * 1024 * 1024) {
  const named = (file) => (isAbsolute(file) ? relative(dir, file) : file);
  mkdirSync(dirname(path), { recursive: true });
  let fd = openSync(path, 'a');
  let size = fstatSync(fd).size;
  const rotate = () => {
    closeSync(fd);
    renameSync(path, `${path}.1`);
    fd = openSync(path, 'a');
    size = 0;
  };
  if (size >= max) rotate();
  process.on('exit', () => closeSync(fd));
  const wire = (v) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : typeof x === 'function' ? undefined : x));
  const line = (entry) => {
    const text = `${wire({ time: new Date().toISOString(), ...entry })}\n`;
    size += writeSync(fd, text);
    if (size >= max) rotate();
  };
  return { message: (from, msg) => line({ from: named(from), msg }), read: (file) => line({ read: named(file) }) };
}

main(process.argv.slice(2)).then(
  (code) => { if (code !== null) process.exitCode = code; },
  (err) => { console.error(`plover: ${err.message}`); process.exitCode = 1; },
);
