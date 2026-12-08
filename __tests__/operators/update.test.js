import { expectBehavior } from '../helpers.js';

describe('update operator (<|)', () => {
  const script = `
    Person = *() -->
      name *Text = "anonymous"

      update = (name: n Text) ->  name <- n

      @get = () -->
        return name: name
      end @get
    end Person

    Store = *() -->
      p *Integer = 0
      label *Text = ""

      update = (
        val Integer
        label: l Text
      ) -->
        p <- val
        label <- l
      end update

      @pos = () -->
        return value: p
      end @pos

      @named = () -->
        return value: label
      end @named
    end Store

    @singleNamed = () -->
      a = *Person()
      a <| name: "Somebody"
      :name Text = a.get()
      return :name
    end @singleNamed

    @multiArg = () -->
      s = *Store()
      s <| 42, label: "forty-two"
      :value Integer = s.pos()
      return :value
    end @multiArg
  `;

  it('update with named param — actor receives via update handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'singleNamed', from: 'c' } },
      { output: { id: '1', 'ty': [{ name: 'Text' }], re: [{ name: 'Somebody' }], to: 'c' } },
    );
  });

  it('update with positional + named — multi-arg dispatch', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'multiArg', from: 'c' } },
      { output: { id: '2', 'ty': [{ value: 'Integer' }], re: [{ value: 42 }], to: 'c' } },
    );
  });
});
