// The erlang target in wire: each `.bv` actor's build is a module, compiled once to a `.beam`
// beside its `build.erl`, and every actor of a host runs in one Erlang VM, under the router the
// erlang tests use (src/codegen/erlang/brevity_router.erl). An actor here has the face a js
// build's has (`create(binding)`, `receive(msg)`), so the host routes to it as to any other.
// Messages cross as JSON lines (src/codegen/wire_json.js).
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'fs';
import { spawn, spawnSync } from 'child_process';
import { createInterface } from 'readline';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { RUNTIME_MODULE } from '../src/codegen/erlang/preambles.js';
import { wireParse, wireStringify } from '../src/codegen/wire_json.js';

const ROUTER_ERL = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'codegen', 'erlang', 'brevity_router.erl');

const newer = (a, b) => existsSync(a) && statSync(a).mtimeMs >= statSync(b).mtimeMs;

// Compiles modules' sources (`[erl, beam]` pairs) to their `.beam`s in one VM, optimised, each
// module named in its source whatever its file's name. A compile error is thrown with every
// file's messages, and no beam of a file that failed is written. `built(pair)` follows each
// one once all have compiled. Each beam is written beside and renamed over the one there, never
// written into: that may be a link to a kept entry (wire/kept_builds.mjs \`place\`).
export function compileBeams(pairs, built) {
  if (!pairs.length) return;
  const script = `Loc = fun({L, C}) -> io_lib:format("~p:~p", [L, C]); (L) -> io_lib:format("~p", [L]) end,
    One = fun(Erl, Beam) ->
      case compile:file(Erl, [binary, return_errors]) of
        {ok, _, Bin} -> Part = Beam ++ ".partial", ok = file:write_file(Part, Bin), ok = file:rename(Part, Beam);
        {error, Es, _} -> [io:format(standard_error, "~ts:~ts: ~ts~n", [F, Loc(L), M:format_error(D)]) || {F, Fs} <- Es, {L, M, D} <- Fs], error
      end
    end,
    Rs = [${pairs.map(([erl, beam]) => `One(${JSON.stringify(erl)}, ${JSON.stringify(beam)})`).join(', ')}],
    halt(case lists:member(error, Rs) of true -> 1; false -> 0 end).`;
  const r = spawnSync('erl', ['-noshell', '-eval', script], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`erlang compile failed:\n${r.stderr || r.error?.message}`);
  for (const pair of pairs) built(pair);
}

// The router and the shared runtime, built once into the app's build folder.
function support(dir) {
  mkdirSync(dir, { recursive: true });
  const router = join(dir, 'brevity_router.beam');
  if (!newer(router, ROUTER_ERL)) {
    const r = spawnSync('erlc', ['-o', dir, ROUTER_ERL], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`erlang: the router doesn't compile: ${r.stdout}${r.stderr}`);
  }
  const rtErl = join(dir, 'brevity_rt.erl');
  if (!existsSync(rtErl) || readFileSync(rtErl, 'utf8') !== RUNTIME_MODULE) writeFileSync(rtErl, RUNTIME_MODULE);
  if (!newer(join(dir, 'brevity_rt.beam'), rtErl)) {
    const r = spawnSync('erlc', ['-o', dir, rtErl], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`erlang: the runtime doesn't compile: ${r.stdout}${r.stderr}`);
  }
}

// One VM for a host's erlang actors, started with the first. `dir`: where its router and
// runtime are built.
export function erlangVm(dir) {
  let vm = null;
  // Once closed, its actors are ended: a message still on its way to one is dropped, as a rust
  // actor's is once its stdin has ended.
  let closed = false;
  const sinks = new Map();      // actor id → { out(msg), ready(), exited() }
  const loads = new Map();      // module → { resolve, reject }, while it loads
  const loaded = new Map();     // module → its load
  const faults = new Map();     // module → its actor's binding.fault
  const begin = () => {
    support(dir);
    vm = spawn('erl', ['-noshell', '-pa', dir, '-eval', 'brevity_router:main()', '-s', 'init', 'stop'], { stdio: ['pipe', 'pipe', 'pipe'] });
    // A handler's exception is a fault of its actor's (bv_fault_ in the erlang runtime); the
    // rest of stderr is the VM's, passed on.
    createInterface({ input: vm.stderr }).on('line', (line) => {
      if (!line.startsWith('bv-fault ')) { process.stderr.write(`${line}\n`); return; }
      let f;
      try { f = wireParse(line.slice('bv-fault '.length)); } catch { process.stderr.write(`${line}\n`); return; }
      const error = Object.assign(new Error(f.reason), { stack: `${f.reason}\n${f.stack}` });
      faults.get(f.mod)?.({ op: f.op, message: f.message ?? null, error });
    });
    vm.on('error', (e) => { throw new Error(`erlang: the VM didn't start: ${e.message}`); });
    vm.stdout.unref?.();
    createInterface({ input: vm.stdout }).on('line', (line) => {
      if (!line.trim()) return;
      // What isn't an event (the VM's own reports) goes to stderr, as the VM wrote it.
      let ev;
      try { ev = wireParse(line); } catch { process.stderr.write(`${line}\n`); return; }
      if (ev.ev === 'loaded' || ev.ev === 'compile_error') {
        const w = loads.get(ev.mod);
        loads.delete(ev.mod);
        if (ev.ev === 'loaded') w?.resolve(); else w?.reject(new Error(`erlang: ${ev.mod} doesn't load: ${ev.errors}`));
        return;
      }
      const sink = sinks.get(ev.id);
      if (!sink) return;
      if (ev.ev === 'out') sink.out(ev.data);
      else if (ev.ev === 'ready') sink.ready();
      else if (ev.ev === 'exited') sink.exited(ev.reason);
    });
  };
  const send = (cmd) => { if (!closed) vm.stdin.write(`${JSON.stringify(cmd)}\n`); };
  let seq = 0;
  return {
    // An actor made from a module's beam: its body runs as it's made, and `create` settles
    // once it has, when it first waits for a message. What it posts goes to `binding.post`.
    actorOf(mod, beam) {
      return {
        async create(binding) {
          // A closed VM isn't started again: an actor asked for after the close is never made.
          if (!vm && !closed) begin();
          if (!loaded.has(mod)) {
            loaded.set(mod, new Promise((resolve, reject) => loads.set(mod, { resolve, reject })));
            send({ cmd: 'load_beam', mod, file: beam });
          }
          await loaded.get(mod);
          const id = `${mod}_${++seq}`;
          // One that exits before its body has run fails `create`: its body failed.
          let made;
          let failed;
          let isReady = false;
          const body = new Promise((resolve, reject) => { made = () => { isReady = true; resolve(); }; failed = reject; });
          const actor = {
            receive(msg) { send({ cmd: 'msg', id, line: wireStringify(msg) }); },
          };
          sinks.set(id, {
            out: (msg) => binding.post(msg),
            ready: () => made(),
            exited: (reason) => {
              const error = new Error(`${mod} exited: ${reason}`);
              if (!isReady) { failed(error); return; }
              // One that fails once it's running is gone: the host answers what it held.
              binding.fault?.({ op: null, message: null, error });
              binding.exited?.(error);
            },
          });
          if (binding.fault) faults.set(mod, binding.fault);
          binding.created?.(actor);
          send({ cmd: 'spawn', id, mod, args: [] });
          await body;
          return actor;
        },
      };
    },
    // Settles once the VM has exited (about a second after its stdin ends).
    close() {
      closed = true;
      if (!vm || vm.exitCode !== null || vm.signalCode !== null) { vm = null; return Promise.resolve(); }
      const ended = new Promise((resolve) => vm.once('exit', () => resolve()));
      vm.stdin.end();
      vm = null;
      return ended;
    },
  };
}
