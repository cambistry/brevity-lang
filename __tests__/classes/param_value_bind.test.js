import { createActor, expectActorBehavior } from '../helpers.js';

// A header's param holding a value: a typed bind of it reads the value, as one of a file cell does.
// Its type comes from outside the body it heads: a service's (./geo).
const remotes = [{ path: './geo', service: { public: {}, types: { ':Point': ['=', 'Integer', 'Integer'] } } }];

describe('class params — a typed bind of a *Geo::Point header param', () => {
  it('reads the cell, in a handler, a private function and a lambda', async () => {
    const actor = await createActor(
      `
      *(
        coords: *Geo::Point
      ) -->
      use Geo = "./geo"

      @shift. = (dx Integer, dy Integer) -> {
        p Geo::Point = coords
        x, y = ...p
        coords <- Geo::Point(x + dx, y + dy)
      }
      firstOf = () -> {
        p Geo::Point = coords
        x, y = ...p
        return x * 10 + y
      }
      @first = { return firstOf() }
      @second = {
        read = () -> {
          p Geo::Point = coords
          x, y = ...p
          return y * 10 + x
        }
        return read()
      }
    `,
      { compileOptions: { remotes }, constructorArgs: { coords: { __type: './geo:Point', 0: 1, 1: 2 } } },
    );

    await expectActorBehavior(actor,
      { input: { id: '1', op: { 'shift.': [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'caller' } },
      { input: { id: '2', test: { get: '~coords' }, fr: 't' } },
      { output: { id: '2', re: [4, 6], ty: './geo:Point', to: 't' } },
      { input: { id: '3', op: 'first', fr: 't' } },
      { output: { id: '3', re: 46, ty: 'Integer', to: 't' } },
      { input: { id: '4', op: 'second', fr: 't' } },
      { output: { id: '4', re: 64, ty: 'Integer', to: 't' } },
    );
  });
});
