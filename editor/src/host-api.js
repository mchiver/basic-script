/*
 * The host-API definitions: what the host of a program hands to its scripts, described for the editor.
 * They come from a connected host (not built yet), never from a file of the open folder. normalize() checks
 * them and gives the language service (lang/assist.js, Project.setWorld) the world it takes. Until a host is
 * connected the world is empty: the host is undefined, and any member of it is a mistake.
 *
 *   {
 *     "globals": [ { "name": "Plan", "type": "PlanInfo", "description": "The plan being edited." } ],
 *     "types": [
 *       {
 *         "name": "PlanInfo", "description": "A plan.", "open": false,
 *         "members": [
 *           { "name": "Title", "kind": "property", "type": "String", "readOnly": true, "description": "..." },
 *           { "name": "Rename", "kind": "method", "params": ["title As String", "Optional force As Boolean"], "returns": "Boolean", "description": "..." },
 *           { "name": "Changed", "kind": "event", "params": ["what As String"] }
 *         ]
 *       }
 *     ]
 *   }
 *
 * Only "name" is required, of a global, a type and a member. A type is a "class" unless it says "interface"; a
 * member is a "property" unless it says "method" or "event". "params" are objects, or text as it is written in
 * BASIC ("ByVal a As Long"). "open": true says that an object of the type may have members the file does not list,
 * so that none is called unknown. A global's "type" may be left out: nothing is then known of its members.
 *
 * normalize() never throws: it gives the world as the language service takes it, and "problems", [{ line, message }].
 */

const KINDS = ['property', 'method', 'event', 'instance'];
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

function parameters(list, problems, where) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    problems.push(where + ': "params" must be a list.');
    return [];
  }
  const B = globalThis.BasicScript;
  return list.map((p) => {
    if (typeof p === 'string') {
      if (!/^\s*(Optional\s+)?(ParamArray\s+)?(?:By(?:Val|Ref)\s+)?\w+(?:\s+As\s+\w+)?\s*$/i.test(p)) {
        problems.push(where + ': "' + p + '" is not a parameter as BASIC writes it, for example "count As Long".');
        return null;
      }
      return B.help.parameters(p)[0];
    }
    if (p && typeof p === 'object' && IDENTIFIER.test(p.name || '')) {
      return { name: p.name, type: p.type || 'Variant', optional: !!(p.optional || p.list), list: !!p.list };
    }
    problems.push(where + ': a parameter needs a name.');
    return null;
  }).filter(Boolean);
}

/** The line a JSON syntax error is on, from the position that the engine of the browser puts in its message. */
function errorLine(text, error) {
  const found = /position (\d+)/.exec(error.message) || /line (\d+)/.exec(error.message);
  if (!found) return 1;
  return /position/.test(found[0]) ? text.slice(0, Number(found[1])).split('\n').length : Number(found[1]);
}

/** Finds a line for a name, so that a problem can be shown where it is. */
function lineOf(text, name) {
  const at = text.indexOf('"' + name + '"');
  return at < 0 ? 1 : text.slice(0, at).split('\n').length;
}

export function normalize(text) {
  const empty = { designers: {}, types: [], globals: [] };
  const problems = [];
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { world: empty, problems: [{ line: errorLine(text, error), message: 'Not valid JSON: ' + error.message }] };
  }
  const problem = (name, message) => problems.push({ line: name ? lineOf(text, name) : 1, message });
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { world: empty, problems: [{ line: 1, message: 'The file must hold an object with "globals" and "types".' }] };
  }
  const B = globalThis.BasicScript;
  const known = new Set();
  const types = [];
  (Array.isArray(data.types) ? data.types : []).forEach((t) => {
    if (!t || !IDENTIFIER.test(t.name || '')) return problem(t && t.name, 'A type needs a name that BASIC can write.');
    if (known.has(t.name.toLowerCase())) return problem(t.name, 'The type ' + t.name + ' is listed twice.');
    known.add(t.name.toLowerCase());
    const seen = new Set();
    const members = (Array.isArray(t.members) ? t.members : []).map((m) => {
      const where = t.name + '.' + (m && m.name);
      if (!m || !IDENTIFIER.test(m.name || '')) return problem(m && m.name, t.name + ' has a member without a name BASIC can write.');
      if (seen.has(m.name.toLowerCase())) return problem(m.name, where + ' is listed twice.');
      seen.add(m.name.toLowerCase());
      const kind = m.kind || 'property';
      if (!KINDS.includes(kind)) problem(m.name, where + ': the kind must be one of ' + KINDS.join(', ') + '.');
      const member = { name: m.name, kind: KINDS.includes(kind) ? kind : 'property', type: (kind === 'method' ? m.returns || m.type : m.type) || '', description: m.description || '' };
      if (kind === 'method' || kind === 'event' || m.params !== undefined) member.params = parameters(m.params, problems, where);
      if (m.readOnly) member.readOnly = true;
      return member;
    }).filter(Boolean);
    types.push({ name: t.name, kind: t.kind === 'interface' ? 'interface' : 'class', description: t.description || '', open: !!t.open, base: t.base || undefined, members });
  });
  const globals = [];
  (Array.isArray(data.globals) ? data.globals : []).forEach((g) => {
    if (!g || !IDENTIFIER.test(g.name || '')) return problem(g && g.name, 'A global needs a name that BASIC can write.');
    if (globals.some((x) => x.name.toLowerCase() === g.name.toLowerCase())) return problem(g.name, 'The global ' + g.name + ' is listed twice.');
    if (B && B.reservedNames && B.reservedNames.some((w) => w.toLowerCase() === g.name.toLowerCase())) problem(g.name, g.name + ' is a word of the language; scripts cannot use it as a name.');
    if (g.type && !known.has(g.type.toLowerCase()) && !(B && B.help && B.help.classes.has(g.type.toLowerCase()))) {
      problem(g.name, 'The type ' + g.type + ' of ' + g.name + ' is not listed under "types".');
    }
    globals.push({ name: g.name, type: g.type || '', description: g.description || '' });
  });
  types.forEach((t) => {
    if (t.base && !known.has(t.base.toLowerCase())) problem(t.name, 'The base ' + t.base + ' of ' + t.name + ' is not listed under "types".');
  });
  return { world: { designers: {}, types, globals }, problems };
}
