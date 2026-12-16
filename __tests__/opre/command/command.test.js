import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// `Command`, a service of the host (opre/command.mjs): the command line an app was run with, its
// args after the app's path, the path as it was given and the folder it was run from. `app` reads it as `Command.args`;
// `bound` destructures the reads (`use :args, :program = Command`), each name the read
// wherever it's used. On every target: the host answers it, whatever an actor's language.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const args = ['--print', 'active', 'a\\b'];
const cwd = '/home/ada/boards';

describe.each(['js', 'erlang', 'rust'])('Command on %s', (target) => {
  let host;
  let boundHost;
  let app;
  let bound;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target, args, cwd });
    boundHost = await start([appOf('bound', { root })], { target, args, cwd });
    [app] = host.roots;
    [bound] = boundHost.roots;
  }, 300000);
  afterAll(() => Promise.all([host.close(), boundHost.close()]));

  it('args are the arguments after the app\'s path, in order, each Text as the wire escapes it', async () => {
    expect(await host.send(app, { id: '1', op: 'args', fr: 'c' }))
      .toEqual({ id: '1', re: ['--print', 'active', 'a\\\\b'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' });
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
      .toEqual({ id: '4', re: ['active', 'a\\\\b'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' });
  });

  it('a destructured read is the read as a function\'s whole value', async () => {
    expect(await boundHost.send(bound, { id: '5', op: 'whole', fr: 'c' }))
      .toEqual({ id: '5', re: ['--print', 'active', 'a\\\\b'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' });
    expect(await boundHost.send(bound, { id: '6', op: 'name', fr: 'c' })).toEqual({ id: '6', re: 'bound', ty: 'Text', to: 'c' });
  });

  it('a destructured cwd is the read', async () => {
    expect(await boundHost.send(bound, { id: '11', op: 'folder', fr: 'c' })).toEqual({ id: '11', re: '/home/ada/boards', ty: 'Text', to: 'c' });
  });

  it('a destructured read is the read at file level', async () => {
    expect(await boundHost.send(bound, { id: '7', op: 'mode', fr: 'c' })).toEqual({ id: '7', re: '--print', ty: 'Text', to: 'c' });
  });

  it('Command answers only its reads', async () => {
    expect(await host.send(app, { id: '8', op: 'env', to: 'Command', fr: 'c' }))
      .toEqual({ id: '8', ex: { env: 'unhandled' }, to: 'c', fr: 'Command' });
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
