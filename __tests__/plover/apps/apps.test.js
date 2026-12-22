import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// Two apps in one host, each with its own root (both `/`) and a file at the same address in each
// (`/model/m`): each answers as its own, on every target (erlang's run in the host's one VM).
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

describe.each(['js', 'erlang', 'rust'])('two apps in one host on %s', (target) => {
  let host;
  let one;
  let two;
  beforeAll(async () => {
    host = await start([appOf('one', { root }), appOf('two', { root })], { target });
    [one, two] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('each root answers an op both have as its own', async () => {
    expect(await host.send(one, { id: '1', op: 'name', fr: 'c' })).toEqual({ id: '1', re: 'one', ty: 'Text', to: 'c' });
    expect(await host.send(two, { id: '2', op: 'name', fr: 'c' })).toEqual({ id: '2', re: 'two', ty: 'Text', to: 'c' });
  });

  it('each root answers an op only it has', async () => {
    expect(await host.send(one, { id: '3', op: 'one', fr: 'c' })).toEqual({ id: '3', re: 'only one', ty: 'Text', to: 'c' });
    expect(await host.send(two, { id: '4', op: 'two', fr: 'c' })).toEqual({ id: '4', re: 'only two', ty: 'Text', to: 'c' });
  });

  it('a file at the same address in each app is its own app\'s', async () => {
    expect(await host.send(one, { id: '5', op: 'inner', fr: 'c' })).toEqual({ id: '5', re: 'one\'s model', ty: 'Text', to: 'c' });
    expect(await host.send(two, { id: '6', op: 'inner', fr: 'c' })).toEqual({ id: '6', re: 'two\'s model', ty: 'Text', to: 'c' });
  });
});
