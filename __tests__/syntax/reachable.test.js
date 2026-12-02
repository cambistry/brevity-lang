import { compileSource, createActor } from '../helpers.js';

// A file actor need answer nothing: its body may be all it is, run for its effects
// (notes/a-file-actor-exists-from-its-first-message-2026-12-02.md). A protected-only actor
// answering at runtime: cam_test/get.test.js.
describe('a file actor that answers nothing', () => {
  it('only private names', () => {
    expect(() => compileSource(`
      #f = () -> 1
      #g = () -> 2
    `)).not.toThrow();
  });

  it('only dependencies', () => {
    expect(() => compileSource(`
      use DB = "/db" as { get (key: Text) -> (value: Text) }
    `)).not.toThrow();
  });

  it('a protected function', () => {
    expect(() => compileSource(`
      f = () -> 1
    `)).not.toThrow();
  });

  it('a protected cell', () => {
    expect(() => compileSource(`
      n *Integer = 0
    `)).not.toThrow();
  });

  it('only types', () => {
    expect(() => compileSource(`
      type Point(Integer, Integer)
    `)).not.toThrow();
  });

  it('a class', () => {
    expect(() => compileSource(`
      *(t Text) -> { @get = () -> t }
    `)).not.toThrow();
  });
});

describe('a file actor that answers nothing — runtime', () => {
  it('runs its body when it is made', async () => {
    await createActor(`
      use Log = "/log" as { note. (Text) => . }
      #shout = (t Text) -> "#{t}!"
      Log.note("up!")...
    `, { expects: [
      { output: { id: '1', op: [['up!'], 'note.'], 'ty': [['Text']], to: '/log' } },
    ] });
  });
});
