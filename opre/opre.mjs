#!/usr/bin/env node
// opre: build or run a Brevity app (opre/host.mjs).
//
//   opre build <app>    builds the app's root to its .opre-build folder
//   opre run <app>      builds it, then runs it beside the actors it uses
//
// <app> is a folder, read from the root that opre/opre.json names (the repo's root).
import { readFileSync } from 'fs';
import { dirname, join, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, start } from './host.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, 'opre.json'), 'utf8'));
const root = resolve(here, config.root ?? '.');

const USAGE = 'usage: opre build <app> | opre run <app>';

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
  // A message from the app to no actor here has nowhere to go.
  const host = await start([app], { external: (msg) => console.error(`opre: no actor answers ${JSON.stringify(msg.to)}`) });
  host.run();
  return null;
}

main(process.argv.slice(2)).then(
  (code) => { if (code !== null) process.exitCode = code; },
  (err) => { console.error(`opre: ${err.message}`); process.exitCode = 1; },
);
