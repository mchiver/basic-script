/*
 * Reads docs/language.md for the tests that prove its examples (tests/docs.test.js
 * and tests/unit/docs.test.js). Nothing here runs BASIC; it only finds what to run.
 *
 * The conventions the document follows (they are also described near its top):
 *
 *   ```vb run                 a complete program. It is followed at once by a
 *   ```text                   block holding exactly what it prints. If the program ends
 *                             in an error, the last line(s) say so:
 *                               Error <number> at line <n>: <message>
 *                               Compile error at line <n>: <message>
 *   ```vb run file=Main.bas   one file of a program made of several; the files that follow
 *                             each other (each with file=) form the program, and the ```text
 *                             block comes after the last. Messages then name the file:
 *                               Error <number> at line <n> of <file>: ...   Compile error in <file> at line <n>: ...
 *   ```vb app file=Home.bas   one script file of an application; ```html app file=pages/x.html
 *                             another of its files. The ```text block after the last is a
 *                             session (see tests/helpers/docs-app.js).
 *   ```js app-definition      the application definition the "app" examples run in.
 *   ```vb                     a fragment: not run, but it must be accepted by the compiler.
 *   ```vb syntax              a syntax pattern with [optional] parts: not checked.
 *
 *   A table with the columns "Example" and "Result": each Example cell holds an expression in
 *   a code span, the Result cell what Debug.Print shows for it, or "error <number>". Several
 *   examples in one cell are separated by <br>, with as many results.
 *
 *   A table with the columns "Number" and "Description" lists run-time errors with the text
 *   the engine gives them.
 *
 *   A table with the columns "Example" and "Compile error" lists source the compiler refuses,
 *   with the message it gives (the first, if there are several).
 *
 *   A table whose first heading cell is a type name in a code span and whose second is "Kind"
 *   lists the members of that control type or interface.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', '..', 'docs', 'language.md');
const FENCE = '```';

function read() {
  return fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
}

/**
 * Every fenced block: { lang, flags: Set, attrs: {}, info, body, line (of the opening fence),
 * end (line of the closing fence), adjacent (true when only blank lines separate it from the block before) }.
 */
function blocks(text) {
  const lines = (text === undefined ? read() : text).split('\n');
  const found = [];
  let open = null;
  let blankSince = false;   // only blank lines since the last block closed
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (open) {
      if (line.trim() === FENCE) {
        open.end = i + 1;
        open.body = open.lines.join('\n');
        delete open.lines;
        found.push(open);
        open = null;
        blankSince = true;
      } else {
        open.lines.push(line);
      }
    } else if (line.startsWith(FENCE)) {
      const info = line.slice(FENCE.length).trim();
      const words = info.split(/\s+/).filter(Boolean);
      const attrs = {};
      const flags = new Set();
      words.slice(1).forEach(function (word) {
        const eq = word.indexOf('=');
        if (eq > 0) attrs[word.slice(0, eq)] = word.slice(eq + 1);
        else flags.add(word);
      });
      open = { lang: words[0] || '', flags: flags, attrs: attrs, info: info, line: i + 1, lines: [], adjacent: found.length > 0 && blankSince };
    } else if (line.trim() !== '') {
      blankSince = false;
    }
  }
  if (open) throw new Error('docs/language.md, line ' + open.line + ': this code block is never closed.');
  return found;
}

function where(block) {
  return 'docs/language.md, line ' + block.line;
}

/**
 * The examples marked with a flag ("run" or "app"): [{ line, files: { name: source }, order: [names],
 * extra: { path: text } (non-BASIC files), expected (the text block), expectedLine }].
 * Throws when a marked block has no text block where the conventions put it.
 */
function examples(flag, text) {
  const all = blocks(text);
  const groups = [];
  let i = 0;
  while (i < all.length) {
    const first = all[i];
    if (!first.flags.has(flag)) {
      i++;
      continue;
    }
    const group = { line: first.line, files: {}, order: [], extra: {}, expected: null, expectedLine: 0 };
    let last = null;
    while (i < all.length && all[i].flags.has(flag)) {
      const block = all[i];
      if (last && !(last.attrs.file && block.attrs.file)) {
        throw new Error(where(last) + ': this example has no ' + FENCE + 'text block after it (only blocks with file= join into one example).');
      }
      const name = block.attrs.file || 'Example.bas';
      if (block.lang === 'vb') {
        if (group.files[name] !== undefined) throw new Error(where(block) + ': the file "' + name + '" appears twice in one example.');
        group.files[name] = block.body + '\n';
        group.order.push(name);
      } else {
        if (!block.attrs.file) throw new Error(where(block) + ': a ' + block.lang + ' block in an example needs file=.');
        group.extra[name] = block.body + '\n';
      }
      last = block;
      i++;
    }
    const output = all[i];
    if (!output || output.info !== 'text' || !output.adjacent) {
      throw new Error(where(last) + ': the example must be followed at once by a ' + FENCE + 'text block.');
    }
    group.expected = output.body;
    group.expectedLine = output.line;
    i++;
    groups.push(group);
  }
  return groups;
}

/** Fragments: plain vb blocks, which must at least compile. */
function fragments(text) {
  return blocks(text).filter(function (b) { return b.lang === 'vb' && b.info === 'vb'; });
}

/** Blocks whose info string follows none of the conventions. */
function strays(text) {
  const known = /^(vb|vb syntax|vb run( file=\S+)?|vb app( file=\S+)?|html app file=\S+|js app-definition|text|js|html|)$/;
  return blocks(text).filter(function (b) { return !known.test(b.info); });
}

/** The one block holding the application definition for the "app" examples, as an object. */
function appDefinition(text) {
  const found = blocks(text).filter(function (b) { return b.info === 'js app-definition'; });
  if (found.length !== 1) throw new Error('docs/language.md must hold exactly one ' + FENCE + 'js app-definition block (found ' + found.length + ').');
  let definition = null;
  const WebStarter = { app: function (d) { definition = d; } };
  new Function('WebStarter', found[0].body)(WebStarter);
  if (!definition) throw new Error(where(found[0]) + ': the block must call WebStarter.app({...}).');
  return definition;
}

/* ---- tables ---- */

/** Splits a table row into cells. A "|" inside a code span or written "\|" does not end a cell. */
function cells(row) {
  const out = [];
  let current = '';
  let tick = false;
  const inner = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < inner.length; i++) {
    const c = inner.charAt(i);
    if (c === '\\' && inner.charAt(i + 1) === '|') {
      current += '|';
      i++;
    } else if (c === '`') {
      tick = !tick;
      current += c;
    } else if (c === '|' && !tick) {
      out.push(current.trim());
      current = '';
    } else {
      current += c;
    }
  }
  out.push(current.trim());
  return out;
}

/** Every table: { line, header: [cells], rows: [{ line, cells }], heading (the nearest heading above) }. */
function tables(text) {
  const lines = (text === undefined ? read() : text).split('\n');
  const found = [];
  let fenced = false;
  let heading = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith(FENCE)) fenced = !fenced;
    if (fenced) continue;
    const h = /^#+\s+(.*)$/.exec(line);
    if (h) heading = h[1].trim();
    if (line.startsWith('|') && i + 1 < lines.length && /^\|\s*:?-{3,}/.test(lines[i + 1])) {
      const table = { line: i + 1, header: cells(line), rows: [], heading: heading };
      i += 2;
      while (i < lines.length && lines[i].startsWith('|')) {
        table.rows.push({ line: i + 1, cells: cells(lines[i]) });
        i++;
      }
      i--;
      found.push(table);
    }
  }
  return found;
}

/** The text of the code spans in a cell. */
function spans(cell) {
  const out = [];
  const pattern = /`([^`]*)`/g;
  let m;
  while ((m = pattern.exec(cell)) !== null) out.push(m[1]);
  return out;
}

function column(table, title) {
  return table.header.findIndex(function (h) { return h.toLowerCase() === title.toLowerCase(); });
}

/**
 * Rows of the "Example | Result" tables: [{ line, expression, expected (text) or error (number) }].
 */
function tableExamples(text) {
  const out = [];
  tables(text).forEach(function (table) {
    const e = column(table, 'Example');
    const r = column(table, 'Result');
    if (e < 0 || r < 0) return;
    table.rows.forEach(function (row) {
      const examples = (row.cells[e] || '').split(/<br\s*\/?>/).map(function (s) { return s.trim(); }).filter(Boolean);
      const results = (row.cells[r] || '').split(/<br\s*\/?>/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (examples.length !== results.length) {
        throw new Error('docs/language.md, line ' + row.line + ': ' + examples.length + ' example(s) but ' + results.length + ' result(s).');
      }
      examples.forEach(function (example, k) {
        const code = spans(example);
        if (code.length !== 1 || example !== '`' + code[0] + '`') throw new Error('docs/language.md, line ' + row.line + ': an Example is one expression in a code span (got ' + example + ').');
        const item = { line: row.line, expression: code[0] };
        const error = /^error (\d+)$/.exec(results[k]);
        const value = spans(results[k]);
        if (error) item.error = Number(error[1]);
        else if (value.length === 1 && results[k] === '`' + value[0] + '`') item.expected = value[0];
        else throw new Error('docs/language.md, line ' + row.line + ': a Result is a code span or "error <number>" (got ' + results[k] + ').');
        out.push(item);
      });
    });
  });
  return out;
}

/** Rows of the "Number | Description" tables: [{ line, number, description }]. */
function errorRows(text) {
  const out = [];
  tables(text).forEach(function (table) {
    const n = column(table, 'Number');
    const d = column(table, 'Description');
    if (n < 0 || d < 0) return;
    table.rows.forEach(function (row) {
      out.push({ line: row.line, number: Number(row.cells[n]), description: row.cells[d] });
    });
  });
  return out;
}

/**
 * Rows of the "Example | Compile error" tables: [{ line, source, message }]. Several lines of
 * source in one cell are code spans separated by <br>.
 */
function refusedRows(text) {
  const out = [];
  tables(text).forEach(function (table) {
    const e = column(table, 'Example');
    const m = column(table, 'Compile error');
    if (e < 0 || m < 0) return;
    table.rows.forEach(function (row) {
      const source = spans(row.cells[e]).join('\n');
      if (!source) throw new Error('docs/language.md, line ' + row.line + ': the Example cell holds source in a code span.');
      out.push({ line: row.line, source: source, message: row.cells[m] });
    });
  });
  return out;
}

/**
 * The member tables: [{ line, type, members: [{ line, name, kind, type, default }] }]. The first
 * heading cell is the type's name in a code span, the second "Kind"; "Type" and "Default" columns are optional.
 */
function memberTables(text) {
  const out = [];
  tables(text).forEach(function (table) {
    const name = spans(table.header[0] || '');
    if (name.length !== 1 || (table.header[1] || '').toLowerCase() !== 'kind') return;
    const t = column(table, 'Type');
    const d = column(table, 'Default');
    out.push({
      line: table.line,
      type: name[0],
      members: table.rows.map(function (row) {
        const member = spans(row.cells[0]);
        if (member.length !== 1) throw new Error('docs/language.md, line ' + row.line + ': the first cell names one member in a code span.');
        return {
          line: row.line,
          name: member[0].replace(/\(.*$/, ''),
          signature: member[0],
          kind: row.cells[1].toLowerCase(),
          type: t < 0 ? '' : row.cells[t],
          default: d < 0 ? '' : row.cells[d]
        };
      })
    });
  });
  return out;
}

/** The part of the document under a heading (of any level), up to the next heading of that level or above. */
function section(title, text) {
  const lines = (text === undefined ? read() : text).split('\n');
  let start = -1;
  let level = 0;
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith(FENCE)) fenced = !fenced;
    if (fenced) continue;
    const h = /^(#+)\s+(.*)$/.exec(lines[i]);
    if (!h) continue;
    if (start < 0) {
      if (h[2].trim().toLowerCase() === title.toLowerCase()) {
        start = i;
        level = h[1].length;
      }
    } else if (h[1].length <= level) {
      return lines.slice(start, i).join('\n');
    }
  }
  if (start < 0) throw new Error('docs/language.md has no heading "' + title + '".');
  return lines.slice(start).join('\n');
}

/** The headings and the anchors a renderer gives them, for checking the links in the table of contents. */
function anchors(text) {
  const out = [];
  let fenced = false;
  (text === undefined ? read() : text).split('\n').forEach(function (line) {
    if (line.startsWith(FENCE)) fenced = !fenced;
    if (fenced) return;
    const h = /^#+\s+(.*)$/.exec(line);
    if (h) out.push(h[1].trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-'));
  });
  return out;
}

/** The targets of the links that point into the document itself: [{ line, target }]. */
function internalLinks(text) {
  const out = [];
  let fenced = false;
  (text === undefined ? read() : text).split('\n').forEach(function (line, i) {
    if (line.startsWith(FENCE)) fenced = !fenced;
    if (fenced) return;
    const pattern = /\]\(#([^)]+)\)/g;
    let m;
    while ((m = pattern.exec(line)) !== null) out.push({ line: i + 1, target: m[1] });
  });
  return out;
}

module.exports = { FILE, read, blocks, examples, fragments, strays, appDefinition, tables, tableExamples, errorRows, refusedRows, memberTables, spans, section, anchors, internalLinks, where };
