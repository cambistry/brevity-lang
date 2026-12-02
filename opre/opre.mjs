#!/usr/bin/env node
// opre: build or run a Brevity app (opre/host.mjs).
//
//   opre build <actor>    builds the actor, the app's root, to its folder's .opre-build
//   opre run <actor>      builds it, then loads it, which runs the app
//
// <actor> is a path as a `use` names one (a file, or a folder for its `__main__`), read from
// the root that opre/opre.json names (the repo's root).
import { readFileSync } from 'fs';
import { dirname, join, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, start } from './host.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, 'opre.json'), 'utf8'));
const root = resolve(here, config.root ?? '.');

const USAGE = 'usage: opre build <actor> | opre run <actor>';

async function main([command, path, ...extra]) {
  if (!['build', 'run'].includes(command) || !path || extra.length) {
    console.error(USAGE);
    return 2;
  }
  const app = appOf(path, { root });
  if (command === 'build') {
    const { out } = await build(app);
    console.log(relative(root, out));
    return 0;
  }
  // Loading the root runs the app. A message from it to no actor here has nowhere to go.
  await start([app], { external: (msg) => console.error(`opre: no actor answers ${JSON.stringify(msg.to)}`) });
  return null;
}

main(process.argv.slice(2)).then(
  (code) => { if (code !== null) process.exitCode = code; },
  (err) => { console.error(`opre: ${err.message}`); process.exitCode = 1; },
);
