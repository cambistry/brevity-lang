import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// `Command`, a service of the host (wire/command.mjs): the command line an app was run with, its
// args after the app's path, the path as it was given and the folder it was run from. `app` reads it as `Command.args`;
// `bound` destructures the reads (`use :args, :program = Command`), each name the read
// wherever it's used. `listed` passes the read straight to a List function: its value, as bound.
// On every target: the host answers it, whatever an actor's language.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const args = ['--print', 'active', 'a\\b'];
const cwd = '/home/ada/boards';

describe.each(['js', 'erlang', 'rust'])('Command on %s', (target) => {
  let host;
  let boundHost;
  let listedHost;
  let app;
  let bound;
  let listed;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target, args, cwd });
    boundHost = await start([appOf('bound', { root })], { target, args, cwd });
    listedHost = await start([appOf('listed', { root })], { target, args, cwd });
    [app] = host.roots;
    [bound] = boundHost.roots;
    [listed] = listedHost.roots;
  }, 300000);
  afterAll(() => Promise.all([host.close(), boundHost.close(), listedHost.close()]));

  it('args are the arguments after the app\'s path, in order, each Text as the wire escapes it', async () => {
    expect(await host.send(app, { id: '1', op: 'args', fr: 'c' }))
      .toEqual({ id: '1', re: ['--print', 'active', 'a\\\\b'], ty: ['=t', 'List', ['Text', 'Text', 'Text']], to: 'c' });
  });

  it('program is the app\'s path as it was given', async () => {
    expect(await host.send(app, { id: '2', op: 'program', fr: 'c' })).toEqual({ id: '2', re: 'app', ty: 'Text', to: 'c' });
  });

  it('cwd is the folder it was run from', async () => {
    expect(await host.send(app, { id: '10', op: 'cwd', fr: 'c' })).toEqual({ id: '10', re: '/home/ada/boards', ty: 'Text', to: 'c' });
  });

  it('a destructure beside a use of the whole service, renamed, is the read', async () => {
    expect(await host.send(app, { id: '12', op: 'here', fr: 'c' })).toEqual({ id: '12', re: '/home/ada/boards', ty: 'Text', to: 'c' });
  });

  it('a read at file level is the command line too', async () => {
    expect(await host.send(app, { id: '3', op: 'mode', fr: 'c' })).toEqual({ id: '3', re: '--print', ty: 'Text', to: 'c' });
  });

  it('a destructured args is the read where it is bound', async () => {
    expect(await boundHost.send(bound, { id: '4', op: 'rest', fr: 'c' }))
      .toEqual({ id: '4', re: ['active', 'a\\\\b'], ty: ['=t', 'List', ['Text', 'Text']], to: 'c' });
  });

  it('a destructured read is the read as a function\'s whole value', async () => {
    expect(await boundHost.send(bound, { id: '5', op: 'whole', fr: 'c' }))
      .toEqual({ id: '5', re: ['--print', 'active', 'a\\\\b'], ty: ['=t', 'List', ['Text', 'Text', 'Text']], to: 'c' });
    expect(await boundHost.send(bound, { id: '6', op: 'name', fr: 'c' })).toEqual({ id: '6', re: 'bound', ty: 'Text', to: 'c' });
  });

  it('a destructured cwd is the read', async () => {
    expect(await boundHost.send(bound, { id: '11', op: 'folder', fr: 'c' })).toEqual({ id: '11', re: '/home/ada/boards', ty: 'Text', to: 'c' });
  });

  it('a read replied as a named value is that value, typed', async () => {
    expect(await host.send(app, { id: '13', op: 'named', fr: 'c' })).toEqual({ id: '13', re: { program: 'app' }, ty: { program: 'Text' }, to: 'c' });
    expect(await boundHost.send(bound, { id: '14', op: 'namedBound', fr: 'c' })).toEqual({ id: '14', re: { program: 'bound' }, ty: { program: 'Text' }, to: 'c' });
  });

  it('a destructured read is the read at file level', async () => {
    expect(await boundHost.send(bound, { id: '7', op: 'mode', fr: 'c' })).toEqual({ id: '7', re: '--print', ty: 'Text', to: 'c' });
  });

  it('Command answers only its reads', async () => {
    expect(await host.send(app, { id: '8', op: 'env', to: 'Command', fr: 'c' }))
      .toEqual({ id: '8', ex: { env: 'unhandled' }, to: 'c', fr: 'Command' });
  });

  it('a read given straight to a List function at file level is its value', async () => {
    expect(await listedHost.send(listed, { id: '20', op: 'mode', fr: 'c' })).toEqual({ id: '20', re: '--print', ty: 'Text', to: 'c' });
  });

  it('a read given to a List function in a short-circuit\'s right operand is its value: and, or', async () => {
    expect(await listedHost.send(listed, { id: '30', op: 'both', fr: 'c' })).toEqual({ id: '30', re: true, ty: 'Boolean', to: 'c' });
    expect(await listedHost.send(listed, { id: '31', op: 'either', fr: 'c' })).toEqual({ id: '31', re: true, ty: 'Boolean', to: 'c' });
  });

  it('a read given to a List function inside another, in a short-circuit\'s right operand, is its value', async () => {
    expect(await listedHost.send(listed, { id: '34', op: 'nested', fr: 'c' })).toEqual({ id: '34', re: true, ty: 'Boolean', to: 'c' });
  });

  it('a read given to a List function in an if\'s branch value, and in a while\'s condition, is its value', async () => {
    expect(await listedHost.send(listed, { id: '32', op: 'ifValue', fr: 'c' })).toEqual({ id: '32', re: 3n, ty: 'Integer', to: 'c' });
    expect(await listedHost.send(listed, { id: '33', op: 'loop', fr: 'c' })).toEqual({ id: '33', re: 3n, ty: 'Integer', to: 'c' });
  });

  it('a read given straight to a List function in a handler is its value', async () => {
    expect(await listedHost.send(listed, { id: '21', op: 'count', fr: 'c' })).toEqual({ id: '21', re: 3n, ty: 'Integer', to: 'c' });
  });

  it('a read given straight to a List function with a lambda is its value', async () => {
    expect(await listedHost.send(listed, { id: '22', op: 'lengths', fr: 'c' }))
      .toEqual({ id: '22', re: [7n, 6n, 3n], ty: ['=t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' });
  });

  it('a read given straight to a List function in an if\'s condition is its value', async () => {
    expect(await listedHost.send(listed, { id: '23', op: 'guard', fr: 'c' })).toEqual({ id: '23', re: 'many', ty: 'Text', to: 'c' });
  });

  it('a read given straight to a List function in a lambda\'s value is its value', async () => {
    expect(await listedHost.send(listed, { id: '24', op: 'inLambda', fr: 'c' }))
      .toEqual({ id: '24', re: [4n, 5n], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' });
  });
});

describe('Command run for real', () => {
  it('cwd is the process\'s folder when no stand-in is given', async () => {
    const host = await start([appOf('app', { root })]);
    const [app] = host.roots;
    expect(await host.send(app, { id: '1', op: 'cwd', fr: 'c' })).toEqual({ id: '1', re: process.cwd(), ty: 'Text', to: 'c' });
    await host.close();
  });
});
