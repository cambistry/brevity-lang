import { compileSource, createActor, expectActorBehavior } from '../helpers.js';

// An actor is a value. A declared actor (an actor with a `new`, a singleton, the
// file as `self`) named where a value goes is its address, tagged `*`: no `new`
// built it. `#<:C>` from the actor that declares it; the absolute `#<./c:C>` from
// anywhere else, which can't say where the declaring actor is relative to itself.
//
// `k(args)` is `$new` to the actor `k` holds and `k.x` a message to it, however `k`
// was bound: statically (resolved at compile time), as a param, or in a cell.
// See notes/actors-not-classes-2026-11-18.md.

describe('a declared actor as a value — from the file actor', () => {
  const script = `
    @N = actor {
      @pub *Integer = 1

      new = (seed Integer) -> *{
        @x = () -> seed
      }
    }

    C = (n Integer) -> *{
      @x = () -> n
    }

    s = actor {
      @get = { return 5 }
    }

    @t = actor {
      @get = { return 6 }
    }

    @plain = {
      k = C
      return k
    }

    @published = { return @N }

    @annotated = {
      k Actor = @N
      return k
    }

    @singleton = { return s }

    @publicSingleton = { return @t }

    @file = { return self }

    @named = { return n: @N, s: s, f: self }

    @same = {
      k = @N
      b Boolean = k == @N
      return b
    }

    @differ = {
      b Boolean = @N == @t
      return b
    }

    @pass = {
      j Actor = echo(@N)
      return j
    }

    echo = (k Actor) -> k

    @buildStatic = {
      k = @N
      n = k(7)
      x Integer = n.x()
      return x
    }

    @buildPrivate = {
      k = C
      c = k(4)
      x Integer = c.x()
      return x
    }

    @readStatic = {
      k = @N
      x Integer = k.pub
      return x
    }

    @buildParam = {
      x Integer = make(@N)
      return x
    }

    make = (k (seed Integer) -> *{ x () -> (Integer) }) -> {
      n = k(4)
      x Integer = n.x()
      return x
    }

    @buildParamUnnamed = {
      x Integer = makeUnnamed(@N)
      return x
    }

    makeUnnamed = (k (Integer) -> *{ x () -> (Integer) }) -> {
      n = k(5)
      x Integer = n.x()
      return x
    }

    @askParam = {
      x Integer = ask(@t)
      return x
    }

    ask = (k Actor) -> {
      x Integer = k.get()
      return x
    }

    @buildReturned = {
      k Actor = echo(@N)
      n = k(8)
      x Integer = n.x()
      return x
    }

    @buildInCell = {
      k *Actor = @N
      n = k(9)
      x Integer = n.x()
      return x
    }

    @askInCell = {
      k *Actor = s
      x Integer = k.get()
      return x
    }

    @takesBuilt = (b @N) -> {
      x Integer = b.x()
      return x
    }
  `;

  it('an actor with a `new` is its address, tagged `*`', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'plain', fr: 'c' } },
      { output: { id: '1', re: '#<:~C>', ty: '*', to: 'c' } },
    );
  });

  it('a public one', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'published', fr: 'c' } },
      { output: { id: '1', re: '#<:N>', ty: '*', to: 'c' } },
    );
  });

  it('`k Actor = @N`', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'annotated', fr: 'c' } },
      { output: { id: '1', re: '#<:N>', ty: '*', to: 'c' } },
    );
  });

  it('a singleton', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'singleton', fr: 'c' } },
      { output: { id: '1', re: '#<:~s>', ty: '*', to: 'c' } },
    );
  });

  it('a public singleton', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'publicSingleton', fr: 'c' } },
      { output: { id: '1', re: '#<:t>', ty: '*', to: 'c' } },
    );
  });

  it('the file, as `self`', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'file', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('in an object', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: { n: '#<:N>', s: '#<:~s>', f: '#<:>' }, ty: { n: '*', s: '*', f: '*' }, to: 'c' } },
    );
  });

  it('compared: the same actor', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'same', fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
    );
  });

  it('compared: different actors', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'differ', fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('passed to a function and returned', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'pass', fr: 'c' } },
      { output: { id: '1', re: '#<:N>', ty: '*', to: 'c' } },
    );
  });

  it('`k(args)`, `k` bound statically', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'buildStatic', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('`k(args)`, `k` bound statically to a private one', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'buildPrivate', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('`k.pub`, `k` bound statically', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'readStatic', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('`k(args)`, `k` a param typed by its constructor profile, its params named or its types alone', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'buildParam', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'buildParamUnnamed', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('`k.x()`, `k` a param', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'askParam', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('`k(args)`, `k` returned from a call', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'buildReturned', fr: 'c' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('`k(args)`, `k` in a cell', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'buildInCell', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('`k.x()`, `k` in a cell', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'askInCell', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param `b @N` takes an actor `@N` built', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 3 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: { takesBuilt: '#<:N:1>' }, ty: ':N', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param `b @N` refuses `@N` itself', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { takesBuilt: '#<:N>' }, ty: '*', fr: 'c' } },
      { output: { id: '1', ex: { takesBuilt: 'unhandled' }, to: 'c' } },
    );
  });
});

describe('a declared actor as a value — from an instance', () => {
  const script = `
    @N = actor {
      @pub *Integer = 1
      prot *Integer = 2

      new = (seed Integer) -> *{
        @x = () -> seed
        @prot = {
          k = @N
          x Integer = k::prot
          return x
        }
        @named = { return @N }
        @own = {
          k = class
          return k
        }
        @me = { return self }
        @again = {
          k = class
          n = k(seed + 1)
          x Integer = n.x()
          return x
        }
        @readPub = {
          k = @N
          x Integer = k.pub
          return x
        }
        @tally = actor {
          @get = { return seed }
        }
        @who = { return @tally }
      }
    }
  `;

  it('names the file\'s declared actor by its absolute address', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'named', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: '#<./c:N>', ty: '*', to: 'c', fr: ':N:1' } },
    );
  });

  it('`k = class`', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'own', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: '#<./c:N>', ty: '*', to: 'c', fr: ':N:1' } },
    );
  });

  it('`self` is the actor itself, tagged with its maker', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'me', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N:1' } },
    );
  });

  it('`k(args)` builds one', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'again', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('`k.pub` reads a public class-block member', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'readPub', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('`k::prot`, `k` bound statically', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'prot', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('a singleton it declares, under its own address', async () => {
    const actor = await createActor(script, { fileName: './c' });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'who', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: '#<:N:1:tally>', ty: '*', to: 'c', fr: ':N:1' } },
    );
  });
});

describe('a declared actor as a value — errors', () => {
  it('outside the actor that declares it, it needs a fileName', () => {
    expect(() => compileSource(`
      @N = actor {
        new = () -> *{
          @named = { return @N }
        }
      }
    `)).toThrow('A declared actor as a value outside the actor that declares it requires a fileName');
  });

  it('`k::x` on a param — `::` needs the actor written there', () => {
    expect(() => compileSource(`
      @N = actor {
        prot *Integer = 2
        new = () -> *{ @x = () -> 1 }
      }
      get = (k Actor) -> {
        x Integer = k::prot
        return x
      }
      @go = {
        x Integer = get(@N)
        return x
      }
    `)).toThrow("'k::prot' — '::' needs the actor written where it's used; 'k' is only known at runtime");
  });

  it('`k::x` bound statically is family-checked', () => {
    expect(() => compileSource(`
      @N = actor {
        prot *Integer = 2
        new = () -> *{ @x = () -> 1 }
      }
      @get = {
        k = @N
        x Integer = k::prot
        return x
      }
    `)).toThrow("'N::prot' — a protected member of 'N' is reached only from its family");
  });

  it('annotated as one it built', () => {
    expect(() => compileSource(`
      C = (n Integer) -> *{ @x = () -> n }
      @get = {
        k C = C
        return k
      }
    `)).toThrow("'k C = C': 'k C' takes an actor 'C' built, and 'C' itself isn't one — write 'k Actor = C'");
  });

  it('`Class` is an ordinary type name: `C` is not an actor `Class` built', () => {
    expect(() => compileSource(`
      C = (n Integer) -> *{ @x = () -> n }
      @get = {
        k Class = C
        return k
      }
    `)).toThrow("'k Class = C': 'k Class' takes an actor 'Class' built, and 'C' itself isn't one — write 'k Actor = C'");
  });

  it('`Class` is not a type', () => {
    expect(() => compileSource(`
      echo = (c Class) -> c
      @go = { return 1 }
    `)).toThrow("'Class' is not a type");
  });
});
