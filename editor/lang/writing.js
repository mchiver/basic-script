/*
 * BasicScript: what an editor writes by itself. Each function says what to change and
 * changes nothing; "project" is a BasicScript.Project (assist.js).
 *
 *   BasicScript.writing.tidy(project, file, line)        capitals in a line, as [{ from, to, insert }]
 *   BasicScript.writing.closing(project, file, line)     the line that closes the block this line opens, or ""
 *   BasicScript.writing.indent(project, file, line)      how many spaces a line begins with
 *   BasicScript.writing.handler(project, file, object, item)   an empty event procedure: { from, insert, cursor }
 *   BasicScript.writing.format(project, file, first, last, how)  lines laid out anew, as [{ from, to, insert }]
 *   BasicScript.writing.margin(columns, options)         the spaces and tabs that reach a column
 *   BasicScript.writing.columns(margin, options)         the column that spaces and tabs reach
 *   BasicScript.writing.unit(options)                    what one step of indenting writes
 *
 * Indents are counted in columns, a tab reaching the next multiple of options.width. The
 * options are the project's (project.options): { tabs, width, indentCase }.
 *
 * Tidying changes capitals and nothing else, so it never changes what a program does.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var keyOf = B.outline.keyOf;
  var isOp = B.outline.isOp;

  var KEYWORDS = new Map(B.keywords.map(function (word) { return [word.toLowerCase(), word]; }));
  /** Words that mean something only at one place: what must come before them, and the words. */
  var CONTEXT = {
    option: ['Explicit', 'Base', 'Compare'],
    compare: ['Binary', 'Text'],
    property: ['Get'],
    on: ['Error']
  };
  var CLOSING = { for: 'Next', do: 'Loop', while: 'Wend' };
  /** Lines that stand as far left as the line that opened their block. */
  var MIDDLE = { else: 'if', elseif: 'if' };

  function spaces(count) {
    return ' '.repeat(Math.max(0, count));
  }

  function margin(columns, options) {
    columns = Math.max(0, columns);
    if (!options.tabs) return spaces(columns);
    return '\t'.repeat(Math.floor(columns / options.width)) + spaces(columns % options.width);
  }

  function columns(text, options) {
    return B.outline.columns(text, options.width);
  }

  function unit(options) {
    return options.tabs ? '\t' : spaces(options.width);
  }

  function wordInContext(tokens, i) {
    var words = CONTEXT[keyOf(tokens[i - 1])];
    return words ? words.find(function (word) { return word.toLowerCase() === tokens[i].key; }) : undefined;
  }

  /** How a name is spelled where it is declared, or the keyword's usual spelling; undefined if neither is known. */
  function spelling(project, outline, statement, i) {
    var tokens = statement.tokens;
    var token = tokens[i];
    var afterDot = isOp(tokens[i - 1], '.');
    if (!afterDot) {
      var word = wordInContext(tokens, i);
      if (word) return word;
      // "End Button" and "End Page" close a block by the name it was opened with.
      if (i === 1 && keyOf(tokens[0]) === 'end') {
        if (statement.block.designer && statement.block.designer.toLowerCase() === token.key) return statement.block.designer;
        if (statement.block.kind === 'child') return nameOfType(project, statement.block.type);
      }
      if (token.keyword) return KEYWORDS.get(token.key);
      if (i === 0 && tokens.length === 2 && project.world.designers) {
        var designer = Object.keys(project.world.designers).find(function (name) { return name.toLowerCase() === token.key; });
        if (designer && statement.block.kind === 'module') return designer;
      }
    }
    var symbol = project.meaning(outline, statement, i);
    if (!symbol || symbol.start === token.start && symbol.file === outline.file) return undefined;
    return symbol.name;
  }

  function nameOfType(project, name) {
    var found = project.typeSymbol(name);
    return found ? found.name : undefined;
  }

  function tidy(project, file, line) {
    var outline = project.outline(file);
    var changes = [];
    outline.statements.forEach(function (statement) {
      if (line < statement.line || line > statement.lastLine) return;
      statement.tokens.forEach(function (token, i) {
        if (token.type !== 'name') return;
        var right = spelling(project, outline, statement, i);
        if (right !== undefined && right !== token.value && right.toLowerCase() === token.value.toLowerCase()) {
          changes.push({ from: token.start, to: token.start + token.value.length, insert: right });
        }
      });
    });
    return changes;
  }

  /** What closes a block, without the spaces in front. */
  function endOf(project, block) {
    if (CLOSING[block.kind]) return CLOSING[block.kind];
    if (block.kind === 'child') return 'End ' + (nameOfType(project, block.type) || block.type);
    return 'End ' + (block.designer || B.Project.ENDS[block.kind]);
  }

  /**
   * A block counts as closed only by a line that stands as far left as the one that opens it.
   * Otherwise a new block would take the end of the one around it for its own.
   */
  function closing(project, file, line) {
    var outline = project.outline(file);
    var statement = outline.statements.find(function (s) { return s.line <= line && line <= s.lastLine; });
    if (!statement || statement.lastLine !== line) return '';
    var block = outline.blocks.find(function (b) { return b.line === statement.line; });
    if (!block || (block.close && outline.indentOf(block.close) === block.indent)) return '';
    return endOf(project, block);
  }

  function indent(project, file, line) {
    var outline = project.outline(file);
    var statement = outline.statements.find(function (s) { return s.line === line; });
    return indentAt(outline, line, statement, project.options, function (block) { return block.indent; });
  }

  /** How far a line stands in, when the block it is in stands at "indentOf(block)". */
  function indentAt(outline, line, statement, options, indentOf) {
    var step = options.width;
    var block = outline.blockAt(line);
    // A line right after the last one of a block that was never closed still belongs to it.
    if (block.kind === 'module') return 0;
    var first = statement ? keyOf(statement.tokens[0]) : '';
    var base = indentOf(block);
    if (block.close === line || MIDDLE[first] === block.kind) return base;
    if (block.kind === 'select') return base + (first === 'case' ? 0 : step) + (options.indentCase ? step : 0);
    return base + step;
  }

  /* ---- spaces between words ---- */

  var BINARY = new Set(['=', '<>', '<', '>', '<=', '>=', '+', '-', '*', '/', '\\', '^', '&']);
  /** Keywords that are values: a "-" after one is subtraction. */
  var VALUES = new Set(['true', 'false', 'nothing', 'null', 'empty', 'me', 'mybase']);

  function isOpToken(token, values) {
    return !!token && token.type === 'op' && values.indexOf(token.value) >= 0;
  }

  /**
   * Whether a "+" or "-" stands for a sign. After a value it is arithmetic, except straight
   * after the name of a procedure that a statement calls without parentheses: "Debug.Print -1".
   */
  function isSign(tokens, i) {
    var before = tokens[i - 1];
    if (!before) return true;
    if (before.type === 'op') return before.value !== ')';
    if (before.type === 'name' && before.keyword) return !VALUES.has(before.key);
    if (before.type !== 'name') return false;
    for (var j = 0; j < i; j++) if (tokens[j].type !== 'name' && !isOp(tokens[j], '.')) return false;
    return tokens[0].type === 'name' && !tokens[0].keyword && tokens[i].start > before.end && tokens[i + 1] && tokens[i + 1].start === tokens[i].end;
  }

  /** The space wanted between two words of a line, or null to leave what is there. */
  function gapWanted(tokens, i) {
    var a = tokens[i - 1];
    var b = tokens[i];
    var aSign = isOpToken(a, ['+', '-']) && isSign(tokens, i - 1);
    var bSign = isOpToken(b, ['+', '-']) && isSign(tokens, i);
    if (isOpToken(a, [':=']) || isOpToken(b, [':='])) return '';
    if (isOpToken(a, [',']) && isOpToken(b, [','])) return ' ';     // an argument left out: "Add x, , 1"
    if (isOpToken(b, [',', ';', ':'])) return '';
    if (isOpToken(a, [',', ';', ':'])) return ' ';
    if (isOpToken(a, ['('])) return '';
    if (isOpToken(b, [')'])) return '';
    if (aSign) return '';
    if (bSign) return ' ';
    if (a.type === 'op' && BINARY.has(a.value)) return ' ';
    if (b.type === 'op' && BINARY.has(b.value)) return ' ';
    return null;
  }

  /** What a line means to the lexer: its words, and the spaces the parser looks at. */
  function wordsOf(line) {
    var lexed = B.lex(line);
    if (lexed.errors.length) return null;
    return JSON.stringify(lexed.tokens.map(function (t, i) {
      var before = lexed.tokens[i - 1];
      // The parser looks at the space only between two names, and in front of ".", "(" and "!"
      // after a name or ")": "Foo (x)" is not "Foo(x)", nor "Foo .Bar" "Foo.Bar".
      var follows = !!before && (before.type === 'name' || isOp(before, ')'));
      var spaced = follows && (t.type === 'name' ? before.type === 'name' : isOp(t, '.') || isOp(t, '(') || isOp(t, '!'));
      return [t.type, t.value, spaced ? t.space : null];
    }));
  }

  /** The spaces between the words of a line made regular, as changes; none where that could change its meaning. */
  function spacing(outline, n, from, line) {
    var tokens = outline.tokens.filter(function (t) { return t.line === n && t.type !== 'eol' && t.type !== 'eof'; });
    var changes = [];
    for (var i = 1; i < tokens.length; i++) {
      var gap = outline.text.slice(tokens[i - 1].end, tokens[i].start);
      if (/[^ \t]/.test(gap)) continue;
      var wanted = gapWanted(tokens, i);
      if (wanted !== null && wanted !== gap) changes.push({ from: tokens[i - 1].end, to: tokens[i].start, insert: wanted });
    }
    if (!changes.length) return [];
    var spaced = changes.reduceRight(function (text, c) { return text.slice(0, c.from - from) + c.insert + text.slice(c.to - from); }, line);
    var before = wordsOf(line);
    return before !== null && before === wordsOf(spaced) ? changes : [];
  }

  /** A program as the parser sees it, whatever its columns. */
  function programOf(text) {
    return JSON.stringify(B.parse(text, 'Format.bas'), function (key, value) { return /column$/i.test(key) ? undefined : value; });
  }

  /** "Retry:" at the start of a line: a label, which stands as far in as its procedure. */
  function isLabel(text) {
    var found = /^([A-Za-z_]\w*):(?!=)/.exec(text);
    return !!found && !KEYWORDS.has(found[1].toLowerCase());
  }

  function procedureAt(outline, line) {
    for (var block = outline.blockAt(line); block; block = block.parent) if (B.outline.isProcedure(block)) return block;
    return null;
  }

  /**
   * Lays lines out anew, from "first" to "last" counted from 1 (all of them if not given):
   * every line stands as far in as its block says, a label as far as its procedure, and the lines that
   * continue a statement (after "_") keep their place relative to its first line. A block
   * that begins before "first" stays where it is.
   *   how.capitals   keywords and names written as tidy() writes them (true)
   *   how.trailing   no spaces at the ends of lines (true)
   *   how.spacing    one space around operators and after commas, none inside parentheses (false);
   *                  only on lines that hold whole statements, and only where the program stays the same
   * Only spaces at the beginnings and ends of lines, and capitals, change, so what a program
   * does stays the same.
   */
  function format(project, file, first, last, how) {
    how = Object.assign({ capitals: true, trailing: true, spacing: false }, how);
    var options = project.options;
    var outline = project.outline(file);
    var text = outline.text;
    var starts = outline.lineStarts;
    first = Math.max(1, first || 1);
    last = Math.min(starts.length, last || starts.length);

    var startsAt = new Map();      // line -> the first statement that begins on it
    var continues = new Map();     // line -> the line its statement begins on, for the lines after "_"
    outline.statements.forEach(function (s) {
      if (!startsAt.has(s.line)) startsAt.set(s.line, s);
      for (var n = s.line + 1; n <= s.lastLine; n++) if (!continues.has(n)) continues.set(n, s.line);
    });
    var opens = new Map();         // line -> the blocks it opens
    outline.blocks.forEach(function (b) { opens.set(b.line, (opens.get(b.line) || []).concat(b)); });
    var laid = new Map();          // block -> how far it stands in once laid out
    var indentOf = function (block) { return laid.has(block) ? laid.get(block) : block.indent; };
    var moved = new Map();         // line -> how many columns it moved

    var changes = [];
    var spaces = [];
    var tidied = new Set();
    for (var n = first; n <= last; n++) {
      var from = starts[n - 1];
      var to = n < starts.length ? starts[n] - 1 : text.length;
      var line = text.slice(from, to);
      var lead = /^[ \t]*/.exec(line)[0];
      var body = line.slice(lead.length);
      if (!body) {
        if (how.trailing && lead) changes.push({ from: from, to: to, insert: '' });
        continue;
      }
      var now = columns(lead, options);
      var wanted;
      if (continues.has(n)) wanted = now + (moved.get(continues.get(n)) || 0);
      else if (isLabel(body)) wanted = procedureAt(outline, n) ? indentOf(procedureAt(outline, n)) : 0;
      else wanted = indentAt(outline, n, startsAt.get(n), options, indentOf);
      moved.set(n, wanted - now);
      (opens.get(n) || []).forEach(function (b) { laid.set(b, wanted); });
      var written = margin(wanted, options);
      if (written !== lead) changes.push({ from: from, to: from + lead.length, insert: written });
      if (how.capitals) {
        tidy(project, file, n).forEach(function (change) {
          if (tidied.has(change.from)) return;
          tidied.add(change.from);
          changes.push(change);
        });
      }
      var whole = !continues.has(n) && outline.statements.every(function (s) { return s.line !== n || s.lastLine === n; });
      if (how.spacing && whole) spaces = spaces.concat(spacing(outline, n, from, line));
      var tail = how.trailing ? /[ \t]*$/.exec(body)[0] : '';
      if (tail) changes.push({ from: to - tail.length, to: to, insert: '' });
    }
    // The last guard: the program with the new spaces must be the one it was.
    if (spaces.length && B.parse) {
      var spaced = spaces.reduceRight(function (t, c) { return t.slice(0, c.from) + c.insert + t.slice(c.to); }, text);
      if (programOf(spaced) === programOf(text)) changes = changes.concat(spaces);
    }
    // A margin written in front of a word whose capitals change comes first.
    return changes.sort(function (a, b) { return a.from - b.from || a.to - b.to; });
  }

  function handler(project, file, object, item) {
    var options = project.options;
    var outline = project.outline(file);
    var block = outline.blocks.find(function (b) { return b.kind === 'class' && b.name === object.block; });
    var lines = outline.lineStarts;
    var before = block.close || block.lastLine + 1;            // the line it is put in front of
    var from = before <= lines.length ? lines[before - 1] : outline.text.length;
    var above = outline.text.slice(0, from);
    var outer = margin(block.indent + options.width, options);
    var start = (above && !/\n$/.test(above) ? '\n' : '') + (/(^|\n)[ \t]*\n$/.test(above) ? '' : '\n');
    var head = start + outer + 'Private Sub ' + object.prefix + '_' + item.name + '(' + item.parameters + ')\n' + margin(block.indent + 2 * options.width, options);
    return { from: from, insert: head + '\n' + outer + 'End Sub\n', cursor: from + head.length };
  }

  B.writing = { tidy: tidy, closing: closing, indent: indent, handler: handler, format: format, margin: margin, columns: columns, unit: unit };
})(typeof globalThis !== 'undefined' ? globalThis : this);
