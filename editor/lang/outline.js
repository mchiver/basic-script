/*
 * BasicScript: the outline of a text that somebody is still writing.
 *
 * The parser (parser.js) reads a program and refuses what is wrong. This reads the same
 * tokens for an editor: which blocks there are, what is declared in them, and the comments
 * above. It goes line by line and never gives up, because while one types, a block is often
 * not closed yet.
 *
 *   var outline = BasicScript.outline(text);       lines end with "\n"
 *
 * outline: { text, lineStarts, tokens, errors, comments, statements, blocks, root }
 *   statement  { tokens, line, lastLine, block, whole }   one statement; "block" is the one it is in, "whole"
 *                                                          the tokens of the line it is part of
 *   block      { kind, name, line, close, lastLine, indent, parent, inner, members, symbol, ... }
 *              kind     module class interface enum type sub function property child
 *                       if for do while with select
 *              close    the line that closes it, or 0 while there is none
 *              members  [symbol] declared in it; those of a procedure are its parameters and variables
 *              a class  base, baseToken, designer ("Page" or "Control"), interfaces
 *              a child  type, typeToken
 *              a with   expression: tokens
 *   symbol     { name, kind, type, isArray, params, access, description, start, line, block }
 *              kind     variable constant parameter sub function property event control class interface enum member
 * Lines count from 1. "type" is a name, or "" when nothing is said.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;

  var MODIFIERS = new Set(['public', 'private', 'friend', 'protected', 'global', 'static', 'automatable', 'overridable', 'overrides', 'mustoverride', 'mustinherit', 'default', 'withevents']);
  var PROCEDURES = new Set(['sub', 'function', 'property']);
  var TYPES = new Set(['class', 'interface', 'enum', 'type', 'module']);
  /** Which word closes a block that does not end with "End" and its own name. */
  var CLOSERS = { next: 'for', loop: 'do', wend: 'while' };

  function keyOf(token) {
    return token && token.type === 'name' ? token.key : '';
  }

  function isOp(token, value) {
    return !!token && token.type === 'op' && token.value === value;
  }

  /** Splits the tokens of one line into statements. A label in front is dropped. */
  function statementsOf(line) {
    var parts = [[]];
    line.forEach(function (token) {
      if (isOp(token, ':')) parts.push([]);
      else parts[parts.length - 1].push(token);
    });
    if (parts.length > 1 && parts[0].length === 1 && parts[0][0].type === 'name' && !parts[0][0].keyword) parts.shift();
    return parts.filter(function (part) { return part.length; });
  }

  /** The variables of a list: "a As Long, b(), WithEvents c As Button = 5". Also reads parameters. */
  function readVariables(tokens, from, kind, add) {
    var i = from;
    while (i < tokens.length) {
      var found = { kind: kind, type: '', isArray: false, optional: false, list: false, value: '' };
      while (tokens[i] && tokens[i].type === 'name' && /^(byval|byref|optional|paramarray|withevents)$/.test(tokens[i].key)) {
        if (tokens[i].key === 'optional') found.optional = true;
        if (tokens[i].key === 'paramarray') found.list = found.optional = true;
        i++;
      }
      var name = tokens[i];
      if (!name || name.type !== 'name' || name.keyword) return i;
      i++;
      var depth = 0;
      if (isOp(tokens[i], '(')) {
        found.isArray = true;
        do {
          if (isOp(tokens[i], '(')) depth++;
          if (isOp(tokens[i], ')')) depth--;
          i++;
        } while (i < tokens.length && depth > 0);
      }
      if (keyOf(tokens[i]) === 'as') {
        i++;
        if (keyOf(tokens[i]) === 'new') i++;
        if (tokens[i] && tokens[i].type === 'name') found.type = tokens[i++].value;
      }
      // A value, up to the next comma or the bracket that ends the parameters.
      var valueFrom = i;
      while (i < tokens.length && !(depth === 0 && (isOp(tokens[i], ',') || isOp(tokens[i], ')')))) {
        if (isOp(tokens[i], '(')) depth++;
        if (isOp(tokens[i], ')')) depth--;
        i++;
      }
      if (isOp(tokens[valueFrom], '=') && i > valueFrom + 1) found.value = tokens[valueFrom + 1];
      add(name, found);
      if (!isOp(tokens[i], ',')) return i;
      i++;
    }
    return i;
  }

  /** How many columns a margin of spaces and tabs takes, a tab going on to the next multiple of "width". */
  function columns(margin, width) {
    var count = 0;
    for (var i = 0; i < margin.length; i++) count = margin.charAt(i) === '\t' ? count - count % width + width : count + 1;
    return count;
  }

  /** "width" is how far a tab reaches, and how far a block is indented; 4 if not given. */
  function outline(text, width) {
    text = String(text);
    width = width > 0 ? width : 4;
    var lexed = B.lex(text);
    var lineStarts = [0];
    for (var at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) lineStarts.push(at + 1);
    var lastLine = lineStarts.length;

    var comments = new Map();        // line -> { text, alone }
    lexed.comments.forEach(function (comment) {
      var before = text.slice(lineStarts[comment.line - 1], comment.start);
      comments.set(comment.line, { text: text.slice(comment.start, comment.end).replace(/^('|rem\b)\s?/i, '').trim(), alone: before.trim() === '' });
    });

    function indentOf(line) {
      return columns(/^[ \t]*/.exec(text.slice(lineStarts[line - 1], lineStarts[line] === undefined ? text.length : lineStarts[line]))[0], width);
    }

    /** The comment directly above a line, or the one at its end. A line of dashes is a heading and belongs to nothing. */
    function describe(line, lastOfStatement) {
      var found = [];
      for (var i = line - 1; comments.has(i) && comments.get(i).alone; i--) {
        if (/^[-=*]{2,}|[-=*]{2,}$/.test(comments.get(i).text)) return '';
        found.unshift(comments.get(i).text);
      }
      var beside = comments.get(lastOfStatement);
      if (!found.length && beside && !beside.alone) found.push(beside.text);
      return found.join(' ').trim();
    }

    var rootBlock = { kind: 'module', name: '', line: 0, close: 0, lastLine: lastLine, indent: -width, parent: null, members: [], symbol: null };
    var blocks = [];
    var statements = [];
    var stack = [rootBlock];

    function top() {
      return stack[stack.length - 1];
    }
    function nearest(test) {
      for (var i = stack.length - 1; i >= 0; i--) if (test(stack[i])) return stack[i];
      return rootBlock;
    }
    function open(kind, name, line, extra) {
      var block = Object.assign({ kind: kind, name: name, line: line, close: 0, lastLine: lastLine, indent: indentOf(line), parent: top(), members: [], symbol: null }, extra);
      blocks.push(block);
      stack.push(block);
      return block;
    }
    /** Ends everything above a block that was never closed, and the block itself if "line" closes it. */
    function closeTo(block, line, closes) {
      while (top() !== block) stack.pop().lastLine = line - 1;
      if (!closes) return;
      stack.pop();
      block.close = line;
      block.lastLine = line;
    }
    function declare(block, token, line, lastOfStatement, rest) {
      var symbol = Object.assign({
        name: token.value, type: '', isArray: false, params: null, access: 'public', start: token.start, line: token.line, block: block,
        description: describe(line, lastOfStatement)
      }, rest);
      block.members.push(symbol);
      return symbol;
    }
    function readParameters(block, tokens, from) {
      var params = [];
      if (!isOp(tokens[from], '(')) return { params: params, next: from };
      var next = readVariables(tokens, from + 1, 'parameter', function (token, found) {
        params.push({ name: token.value, type: found.type || 'Variant', optional: found.optional, list: found.list });
        if (block) declare(block, token, token.line, token.line, { kind: 'parameter', type: found.type, isArray: found.isArray || found.list, access: 'private', description: '' });
      });
      while (next < tokens.length && !isOp(tokens[next], ')')) next++;
      return { params: params, next: next + 1 };
    }

    function readStatement(tokens, whole, line, lastOfStatement) {
      var statement = { tokens: tokens, whole: whole, line: line, lastLine: lastOfStatement, block: top() };
      statements.push(statement);
      var i = 0;
      var modifiers = new Set();
      while (MODIFIERS.has(keyOf(tokens[i]))) modifiers.add(tokens[i++].key);
      var word = keyOf(tokens[i]);
      var name = tokens[i + 1];
      var isPrivate = modifiers.has('private');
      var typeBlock = nearest(function (b) { return TYPES.has(b.kind); });
      var procedure = nearest(function (b) { return PROCEDURES.has(b.kind); });
      if (procedure === rootBlock) procedure = null;

      /* ---- what closes a block ---- */
      if (i === 0 && (CLOSERS[word] || (word === 'end' && name && name.type === 'name'))) {
        var wanted = CLOSERS[word] || name.key;
        for (var at = stack.length - 1; at > 0; at--) {
          var block = stack[at];
          var isIt = block.kind === wanted || (block.designer && block.designer.toLowerCase() === wanted) || (block.kind === 'child' && block.type.toLowerCase() === wanted);
          if (isIt) {
            statement.block = block;
            closeTo(block, line, true);
            break;
          }
          if (PROCEDURES.has(block.kind) && !TYPES.has(wanted)) break;     // "End If" does not reach out of its procedure
        }
        return;
      }

      /* ---- declarations ---- */
      if (PROCEDURES.has(word)) {
        var accessor = '';
        if (word === 'property' && /^(get|let|set)$/.test(keyOf(name))) {
          accessor = name.key;
          name = tokens[++i + 1];
        }
        if (!name || name.type !== 'name') return;
        // A procedure cannot be inside another, so one that is still open was never closed.
        if (procedure) closeTo(procedure.parent, line, false);
        else if (top() !== typeBlock) closeTo(typeBlock, line, false);
        statement.block = typeBlock;
        var inside = typeBlock.kind !== 'interface' && !modifiers.has('mustoverride') ? open(word, name.value, line) : null;
        var read = readParameters(inside, tokens, i + 2);
        var type = keyOf(tokens[read.next]) === 'as' && tokens[read.next + 1] ? tokens[read.next + 1].value : '';
        if (accessor === 'let' || accessor === 'set') {
          var given = read.params.pop();
          if (given && given.type !== 'Variant') type = given.type;
        }
        var symbol = typeBlock.members.find(function (m) { return m.kind === 'property' && accessor && m.name.toLowerCase() === name.key; });
        if (symbol) {
          if (accessor !== 'get') symbol.readOnly = false;
          symbol.type = symbol.type || type;
        } else {
          symbol = declare(typeBlock, name, line, 0, {
            kind: word, type: type, params: read.params, readOnly: accessor === 'get', access: isPrivate ? 'private' : 'public'
          });
        }
        if (inside) inside.symbol = symbol;
        return;
      }
      if (/^(class|interface|enum|type)$/.test(word) && name && name.type === 'name') {
        closeTo(rootBlock, line, false);
        statement.block = rootBlock;
        open(word, name.value, line, { base: '', interfaces: [], designer: '' });
        top().symbol = declare(rootBlock, name, line, 0, { kind: word, type: name.value, access: isPrivate ? 'private' : 'public' });
        return;
      }
      if ((word === 'page' || word === 'control') && name && name.type === 'name' && tokens.length === i + 2 && (top() === rootBlock || line > 1 && indentOf(line) === 0)) {
        closeTo(rootBlock, line, false);
        statement.block = rootBlock;
        open('class', name.value, line, { base: '', interfaces: [], designer: word === 'page' ? 'Page' : 'Control' });
        top().symbol = declare(rootBlock, name, line, 0, { kind: 'class', type: name.value, access: isPrivate ? 'private' : 'public' });
        return;
      }
      if (word === 'event' && name && name.type === 'name') {
        declare(typeBlock, name, line, lastOfStatement, { kind: 'event', params: readParameters(null, tokens, i + 2).params });
        return;
      }
      if (word === 'inherits' && name && name.type === 'name' && typeBlock !== rootBlock) {
        typeBlock.base = name.value;
        return;
      }
      if (word === 'implements' && name && name.type === 'name' && typeBlock !== rootBlock) {
        typeBlock.interfaces.push(name.value);
        return;
      }
      if (word === 'dim' || word === 'const' || word === 'redim' || (modifiers.size && word && !tokens[i].keyword)) {
        var first = word === 'dim' || word === 'const' || word === 'redim' ? i + 1 : i;
        if (keyOf(tokens[first]) === 'preserve') first++;
        var owner = procedure || typeBlock;
        readVariables(tokens, first, word === 'const' ? 'constant' : 'variable', function (token, found) {
          var known = word === 'redim' && owner.members.concat(typeBlock.members, rootBlock.members).some(function (m) { return m.name.toLowerCase() === token.key; });
          if (known) return;
          declare(owner, token, line, lastOfStatement, {
            kind: found.kind, type: found.type, isArray: found.isArray, value: found.value ? text.slice(found.value.start, found.value.end) : '',
            withEvents: modifiers.has('withevents') || keyOf(tokens[first]) === 'withevents',
            access: modifiers.has('public') || modifiers.has('global') || modifiers.has('friend') ? 'public' : 'private'
          });
        });
        return;
      }
      if (top().kind === 'enum' && tokens[0].type === 'name') {
        declare(top(), tokens[0], line, lastOfStatement, { kind: 'member', type: 'Long' });
        return;
      }

      /* ---- blocks inside a procedure ---- */
      if (word === 'if' && keyOf(whole[whole.length - 1]) === 'then') open('if', '', line);
      else if (word === 'for' || word === 'do' || word === 'while') open(word, '', line);
      else if (word === 'with') open('with', '', line, { expression: tokens.slice(i + 1) });
      else if (word === 'select') open('select', '', line);
      /* ---- "Button btnSave" in a Page or Control block ---- */
      else if (!procedure && typeBlock.designer && tokens.length === 2 && tokens[0].type === 'name' && tokens[1].type === 'name' && !tokens[0].keyword && !tokens[1].keyword) {
        var child = open('child', tokens[1].value, line, { type: tokens[0].value, typeToken: tokens[0] });
        child.symbol = declare(typeBlock, tokens[1], line, 0, { kind: 'control', type: tokens[0].value });
        child.symbol.child = child;
      }
    }

    var line = [];
    lexed.tokens.forEach(function (token) {
      if (token.type !== 'eol' && token.type !== 'eof') {
        line.push(token);
        return;
      }
      if (!line.length) return;
      var whole = line;
      line = [];
      statementsOf(whole).forEach(function (part) { readStatement(part, whole, part[0].line, whole[whole.length - 1].line); });
    });

    return {
      text: text, lineStarts: lineStarts, tokens: lexed.tokens, errors: lexed.errors, comments: lexed.comments,
      statements: statements, blocks: blocks, root: rootBlock, width: width,
      indentOf: indentOf,
      /** The line, counted from 1, that a position is in. */
      lineAt: function (position) {
        var low = 0;
        var high = lineStarts.length - 1;
        while (low < high) {
          var middle = (low + high + 1) >> 1;
          if (lineStarts[middle] <= position) low = middle;
          else high = middle - 1;
        }
        return low + 1;
      },
      /** The innermost block a line is in. The line that opens a block is not yet in it, unless "orOpens". */
      blockAt: function (line, orOpens) {
        var found = rootBlock;
        blocks.forEach(function (block) {
          if ((block.line < line || (orOpens && block.line === line)) && line <= block.lastLine) found = block;
        });
        return found;
      }
    };
  }

  B.outline = outline;
  B.outline.isProcedure = function (block) { return PROCEDURES.has(block.kind); };
  B.outline.isOp = isOp;
  B.outline.keyOf = keyOf;
  B.outline.columns = columns;
})(typeof globalThis !== 'undefined' ? globalThis : this);
