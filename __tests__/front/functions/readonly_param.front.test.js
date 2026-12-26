import { compileTree } from '../helpers.js';

// Only a class subscribes to its param: it lives on after it's made, so the
// subscription has an owner. A function's call ends, so it's refused.
describe('readonly param — a function can\'t subscribe to its param', () => {
  it('a private function', () => {
    expect(() => compileTree(`
      @n *Integer = 0
      watch = (n &Integer) -> {
        sub n, (v Integer) -> { v }
        return 1
      }
      @go = {
        k Integer = watch(@n)
        return k
      }
    `)).toThrow(/'n' is a param of 'watch', and a function can't subscribe to its param — take it as a class param and subscribe in the class/);
  });

  it('a public function', () => {
    expect(() => compileTree(`
      @n *Integer = 0
      @watch = (n &Integer) -> {
        sub n, (v Integer) -> { v }
        return 1
      }
    `)).toThrow(/'n' is a param of '@watch', and a function can't subscribe to its param/);
  });

  it('a lambda', () => {
    expect(() => compileTree(`
      @n *Integer = 0
      @go = {
        watch = (n &Integer) -> {
          sub n, (v Integer) -> { v }
          return 1
        }
        k Integer = watch(@n)
        return k
      }
    `)).toThrow(/'n' is a param of 'watch', and a function can't subscribe to its param/);
  });

  it('a member of an actor it takes', () => {
    expect(() => compileTree(`
      last *Integer = 0
      @watch. = (a Actor) -> { sub a.val, (v Integer) -> { last <- v } }
    `)).toThrow(/'a' is a param of '@watch.', and a function can't subscribe to its param/);
  });

  it('an entry of an actor it takes', () => {
    expect(() => compileTree(`
      last *Text = ""
      @watch. = (a Actor, k Text) -> { sub a[k], (v Text) -> { last <- v } }
    `)).toThrow(/'a' is a param of '@watch.', and a function can't subscribe to its param/);
  });
});

describe('readonly param — &Type rejects mutation', () => {
  it('`<-` against an &Integer param → compile error', () => {
    expect(() => compileTree(`
      @run = () -->
        n *Integer = 0
        bump = (x &Integer) -> { x <- x + 1 }
        bump(n)
        return result: n
      end @run
    `)).toThrow(/read-only/);
  });

  it('`<-` against an &Point param → compile error', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @run = () -->
        coords = *Point(0, 0)
        replace = (p &Point) -> { p <- Point(7, 8) }
        replace(coords)
        return :coords
      end @run
    `)).toThrow(/read-only/);
  });

  it('.append! on an &List param → compile error', () => {
    expect(() => compileTree(`
      @run = () -->
        ns *List[Integer] = [1, 2]
        addOne = (xs &List[Integer]) -> { xs.append!(99) }
        addOne(ns)
        return :ns
      end @run
    `)).toThrow(/read-only parameter/);
  });

  it('.reverse! on an &List param → compile error', () => {
    expect(() => compileTree(`
      @run = () -->
        ns *List[Integer] = [1, 2, 3]
        rev = (xs &List[Integer]) -> { xs.reverse! }
        rev(ns)
        return :ns
      end @run
    `)).toThrow(/read-only parameter/);
  });
});
