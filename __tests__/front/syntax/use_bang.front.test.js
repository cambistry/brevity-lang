import { compileTree } from '../helpers.js';

describe('use! — writes', () => {
  it('a function holding one writes, so it is named for it', () => {
    expect(() => compileTree(`
      @wake = {
        use! Plugin = "./plugin" as { }
        return 1
      }
    `)).toThrow("'@wake' writes (use!), so it must be named '@wake!' or '@wake.'");
  });
});
