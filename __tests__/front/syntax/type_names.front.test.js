import { compileTree } from '../helpers.js';

describe('a name that is not a type', () => {
  it('in an annotation', () => {
    expect(() => compileTree('x Thnig = 1\n@f = () -> 1\n')).toThrow("'Thnig' is not a type");
  });

  it('a retired type name', () => {
    expect(() => compileTree('echo = (c Class) -> c\n@f = () -> 1\n')).toThrow("'Class' is not a type");
  });

  it('a bang name', () => {
    expect(() => compileTree('x Integer! = 1\n@f = () -> 1\n')).toThrow("'Integer!' is not a type");
  });

  it('in an `as`', () => {
    expect(() => compileTree('@f = () -> 1 as Thnig\n')).toThrow("'Thnig' is not a type");
  });

  it('after `of`', () => {
    expect(() => compileTree('@f = (xs List[Thnigs]) -> 1\n')).toThrow("'Thnigs' is not a type");
  });

  it('in a union', () => {
    expect(() => compileTree('@f = (x Integer | Thnig) -> 1\n')).toThrow("'Thnig' is not a type");
  });

  it('in a function type', () => {
    expect(() => compileTree('@f = (cb (n: Integer) -> (Thnig)) -> 1\n')).toThrow("'Thnig' is not a type");
  });

  it('a public class named bare', () => {
    expect(() => compileTree('@Pub = () -> *{}\n@go = (p Pub) -> { return 1 }\n')).toThrow("'Pub' isn't in scope — the public class is '@Pub'");
  });

  it('through a dependency whose document doesn\'t declare it', () => {
    expect(() => compileTree('use Svc = "./svc" as { n () -> (Integer) }\n@f = (p Svc::Point) -> 1\n')).toThrow("'Svc::Point' is not a type");
  });

  it('a type a document written here declares, named bare outside it', () => {
    expect(() => compileTree('use Svc = "./svc" as { term Point(x: Integer)\n  n () -> (Point) }\n@f = (p Point) -> 1\n')).toThrow("'Point' is not a type");
  });

  it('in a constructor profile', () => {
    expect(() => compileTree('use Svc = "./svc" as (n: Nope) -> *{ get () -> (Integer) }\n@f = () -> 1\n')).toThrow("'Nope' is not a type");
  });

  it('in a document written here', () => {
    expect(() => compileTree('use Svc = "./svc" as { n () -> (Pointt) }\n@f = () -> 1\n')).toThrow("'Pointt' is not a type");
  });
});
