// A file read for what it is: its source parsed and its extract passes run, with the documents
// it publishes: what it offers the files that use it (`service`) and the params its header takes
// (`params`). The node compiler (index.js) and the page (src/codegen/browser/brevity.js) both
// extract here, so a page's script reads another it loads as a file reads a file.
import { tokenize } from './lexer.js';
import { parse } from './parser.js';
import { readRemote } from './validate.js';
import { runExtractPasses } from './extract_passes.js';
import { serviceShape } from './service_shape.js';
import { serviceDocument, fileScope } from './service_doc.js';
import { withInstanceTypes, bracketOptional } from './type_enc.js';
import { nodeTypeShown, dependencyAliases } from './type_shown.js';

// A param as the params document writes it, its type shown from its encoding
// (src/type_shown.js), optional when it has a default. A public class has no `@` there.
function formatParam(param, aliases) {
  const type = nodeTypeShown(param, 'type', aliases);
  const text = param.positional ? type : `${param.key || param.name}: ${type}`;
  return { named: !param.positional, optional: !!(param.defaultValue || param.optional), text };
}

// One entry of the params document: the caller-facing side of a header entry.
// Bindings are private and dropped — a positional param's name, a renamed
// param's local, a dependency's alias or destructure. A positional entry is
// its type; a named entry is `"key": Type`, and a dependency with no declared
// type (it comes from the remote's own document) is `"key":`. Every named key
// is quoted: keys are paths.
function renderParamsEntry(entry, aliases) {
  if (entry.type === 'FileParam') {
    const typeName = nodeTypeShown(entry, 'paramType', aliases);
    if (entry.positional) return typeName;
    return `${renderParamsKey(entry.key || entry.name)}: ${typeName}`;
  }
  const key = renderParamsKey(entry.path);
  const type = dependencyTypeText(entry, aliases);
  return type ? `${key}: ${type.replace(/\n/g, '\n  ')}` : `${key}:`;
}

function renderParamsKey(key) {
  return JSON.stringify(key);
}

function dependencyTypeText(dep, aliases) {
  if (dep.constructorParams) {
    // Its optional params bracketed (notes/optional-params-2026-12-04.md).
    const params = bracketOptional(dep.constructorParams.map(p => formatParam(p, aliases)));
    return `(${params}) -> *${dep.interface || '{}'}`;
  }
  return dep.interface || null;
}

function buildParamsDocument(ast) {
  const entries = (ast.dependencies || [])
    .filter(d => d.type === 'FileParam' || (d.type === 'Dependency' && d.path))
    .map(entry => renderParamsEntry(entry, dependencyAliases(ast)));
  // Same outer shape as a delimited header's param list: `( … )`.
  if (entries.length === 0) return '()';
  return '(\n  ' + entries.join('\n  ') + '\n)';
}

// `remotes` (`[{ path, service }]`, as compile takes): the documents of the files
// this one uses, for what the parse needs of them (a parent class from another
// file) and what the file's own document says of them.
export function extract(source, { remotes = null } = {}) {
  if (typeof source !== 'string') {
    throw new TypeError('extract expects a string');
  }
  const tokens = tokenize(source);
  const ast = parse(tokens, { remotes });
  return withInstanceTypes(ast.instanceTypes, () => {
    runExtractPasses(ast);
    return {
      ast,
      interface: {
        structures: [],
        params: buildParamsDocument(ast),
        service: fileDocument(ast, remotes),
      },
    };
  });
}

// The documents of the services a file uses, by path, for what its own says of
// them. A malformed one is reported by validation, with the context to explain it.
function remoteDocsByPath(ast, remotes) {
  const docs = {};
  const entries = Array.isArray(remotes) ? remotes.map(r => [r.path, r.service, r.params])
    : Object.entries(remotes || {}).map(([name, service]) => [(ast.dependencies || []).find(d => d.name === name)?.path ?? name, service]);
  for (const [path, service, params] of entries) {
    try { docs[path] = readRemote(service, { path, params }).doc; } catch { /* reported by validation */ }
  }
  return docs;
}

// What the file offers the files that use it. Run inside its instance types
// (withInstanceTypes), as its extract passes are.
function fileDocument(ast, remotes) {
  const remoteDocs = remoteDocsByPath(ast, remotes);
  return serviceDocument(serviceShape(ast, remoteDocs), fileScope(ast, remoteDocs, ast.instanceTypes));
}
