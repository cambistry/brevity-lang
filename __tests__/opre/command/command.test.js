import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// `Command`, a service of the host (opre/command.mjs): the command line an app was run with, its
// args after the app's path and the path as it was given. `app` reads it as `Command.args`;
// `bound` destructures the reads (`use :args, :program = Command`), each name the read
// wherever it's used. On every target: the host answers it, whatever an actor's language.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const args = ['--print', 'active', 'a\\b'];

describe.each(['js', 'erlang', 'rust'])('Command on %s', (target) => {
  let host;
  let boundHost;
  let app;
  let bound;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target, args });
    boundHost = await start([appOf('bound', { root })], { target, args });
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

  it('a destructured read is the read at file level', async () => {
    expect(await boundHost.send(bound, { id: '7', op: 'mode', fr: 'c' })).toEqual({ id: '7', re: '--print', ty: 'Text', to: 'c' });
  });

  it('Command answers only its reads', async () => {
    expect(await host.send(app, { id: '8', op: 'cwd', to: 'Command', fr: 'c' }))
      .toEqual({ id: '8', ex: { cwd: 'unhandled' }, to: 'c', fr: 'Command' });
  });
});
