#!/usr/bin/env node
// opre: build or run a Brevity app (opre/host.mjs).
//
//   opre build <actor>    builds the actor, the app's root, to its folder's .opre-build
//   opre run [--faults <log>] <actor> [args…]
//                         builds it, then loads it, which runs the app; the app reads the
//                         args through its Process. With --faults, each fault (a handler's
//                         exception, and a crash of the process) is appended to <log>, read
//                         from the app's folder (notes/board-faults-2026-12-02.md).
//
// <actor> is a path as a `use` names one (a file, or a folder for its `__main__`), read from
// the root that opre/opre.json names (the repo's root).
import { readFileSync } from 'fs';
import { dirname, join, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, start, recordFault } from './host.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, 'opre.json'), 'utf8'));
const root = resolve(here, config.root ?? '.');

const USAGE = 'usage: opre build <actor> | opre run [--faults <log>] <actor> [args…]';

async function main([command, ...rest]) {
  // `run`'s own option comes before the actor; what follows the actor is the app's.
  let faultsArg = null;
  if (command === 'run' && rest[0] === '--faults') {
    faultsArg = rest[1];
    rest = rest.slice(2);
  }
  const [path, ...extra] = rest;
  if (!['build', 'run'].includes(command) || !path || (command === 'build' && extra.length) || (faultsArg === undefined)) {
    console.error(USAGE);
    return 2;
  }
  const app = appOf(path, { root });
  if (command === 'build') {
    const { out } = await build(app);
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
  // Loading the root runs the app. A message from it to no actor here has nowhere to go.
  await start([app], { args: extra, faults, external: (msg) => console.error(`opre: no actor answers ${JSON.stringify(msg.to)}`) });
  return null;
}

main(process.argv.slice(2)).then(
  (code) => { if (code !== null) process.exitCode = code; },
  (err) => { console.error(`opre: ${err.message}`); process.exitCode = 1; },
);
