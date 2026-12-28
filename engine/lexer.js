/*
 * BasicScript: lexer. Turns source text into tokens.
 *
 * Token: { type, value, line, column, start, end, space } where type is one of
 *   'number' 'string' 'date'   value is the literal's value (a date's is its OLE date number)
 *   'name'                     value is the spelling, key its lower-case form, keyword true if reserved
 *   'op'                       value is the operator or punctuation, ':' included
 *   'eol' 'eof'
 * space is true when white space came before the token (the parser needs it to tell
 * "Foo .Bar" from "Foo.Bar"). start and end are positions in the text, for an editor that colours it.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;

  /** Words that can never be used as names. */
  var KEYWORDS = [
    'AddressOf', 'And', 'As', 'Automatable', 'Boolean', 'ByRef', 'Byte', 'ByVal', 'Call', 'Case', 'Class', 'Const', 'Currency',
    'Date', 'Declare', 'Dim', 'Do', 'Double', 'Each', 'Else', 'ElseIf', 'Empty', 'End', 'Enum', 'Eqv', 'Erase',
    'Event', 'Exit', 'False', 'For', 'Friend', 'Function', 'Global', 'GoSub', 'GoTo', 'If', 'Imp', 'Implements',
    'In', 'Inherits', 'Integer', 'Interface', 'Is', 'Let', 'Like', 'Long', 'Loop', 'LSet', 'Me', 'Mod',
    'MustInherit', 'MustOverride', 'MyBase', 'New', 'Next', 'Not', 'Nothing', 'Null', 'Object', 'On', 'Option',
    'Optional', 'Or', 'Overridable', 'Overrides', 'ParamArray', 'Preserve', 'Private', 'Property', 'Protected',
    'Public', 'RaiseEvent', 'ReDim', 'Rem', 'Resume', 'Return', 'RSet', 'Select', 'Set',
    'Single', 'Static', 'Step', 'Stop', 'String', 'Sub', 'Then', 'To', 'True', 'Type', 'TypeOf', 'Until',
    'Variant', 'Wend', 'While', 'With', 'WithEvents', 'Xor'
  ];
  var keywordSet = new Set(KEYWORDS.map(function (k) { return k.toLowerCase(); }));

  var LETTER = /\p{L}/u;
  var NAME_CHAR = /[\p{L}0-9_]/u;
  var OPERAND_START = /[\p{L}0-9_"(.]/u;
  var TWO_CHAR = { '<>': '<>', '<=': '<=', '>=': '>=', ':=': ':=', '><': '<>', '=<': '<=', '=>': '>=' };
  var ONE_CHAR = '()+-*/\\^&=<>,.:;#!?';

  /**
   * @returns {{ tokens: Array, errors: Array, comments: Array }} errors are { message, line, column },
   * comments { start, end, line };
   * lexing carries on after an error so that later problems are found too.
   */
  function lex(source) {
    var text = String(source);
    var length = text.length;
    var tokens = [];
    var errors = [];
    var comments = [];
    var pos = 0;
    var line = 1;
    var lineStart = 0;
    var space = false;

    function push(type, value, start) {
      var token = { type: type, value: value, line: line, column: start - lineStart + 1, start: start, end: pos, space: space };
      tokens.push(token);
      space = false;
      return token;
    }

    function fail(message, start) {
      errors.push({ message: message, line: line, column: start - lineStart + 1 });
    }

    function last() {
      return tokens.length ? tokens[tokens.length - 1] : null;
    }

    function skipToEndOfLine() {
      while (pos < length && text.charAt(pos) !== '\n' && text.charAt(pos) !== '\r') pos++;
    }

    /**
     * A type character straight after a name or number ($ % & ! # @) is accepted and dropped.
     * '&' is ambiguous with concatenation: it is taken as the operator when an operand follows
     * it directly (a&b, a&"x"), and as a type character otherwise (a& + 1, Left&).
     */
    function skipTypeCharacter() {
      var c = text.charAt(pos);
      if (c === '$' || c === '%' || c === '@' || c === '!' || c === '#') {
        pos++;
      } else if (c === '&') {
        var next = text.charAt(pos + 1);
        if (next === '' || !OPERAND_START.test(next)) pos++;
      }
    }

    function readComment(start) {
      skipToEndOfLine();
      comments.push({ start: start, end: pos, line: line });
    }

    function readNumber(start) {
      while (pos < length && /[0-9]/.test(text.charAt(pos))) pos++;
      if (text.charAt(pos) === '.' && !/[A-Za-z_]/.test(text.charAt(pos + 1))) {
        pos++;
        while (pos < length && /[0-9]/.test(text.charAt(pos))) pos++;
      }
      if (/[eEdD]/.test(text.charAt(pos))) {
        var p = pos + 1;
        if (text.charAt(p) === '+' || text.charAt(p) === '-') p++;
        if (/[0-9]/.test(text.charAt(p))) {
          while (p < length && /[0-9]/.test(text.charAt(p))) p++;
          pos = p;
        }
      }
      var value = Number(text.slice(start, pos).replace(/[dD]/, 'e'));
      skipTypeCharacter();
      if (pos < length && LETTER.test(text.charAt(pos))) {
        fail('Invalid number', start);
        while (pos < length && NAME_CHAR.test(text.charAt(pos))) pos++;
      } else if (!isFinite(value)) {
        fail('Number out of range', start);
        value = 0;
      }
      push('number', value, start);
    }

    function readRadix(start) {
      var radix = text.charAt(pos + 1).toLowerCase() === 'h' ? 16 : 8;
      var digit = radix === 16 ? /[0-9a-fA-F]/ : /[0-7]/;
      pos += 2;
      var from = pos;
      while (pos < length && digit.test(text.charAt(pos))) pos++;
      var digits = text.slice(from, pos);
      var longSuffix = false;
      if (text.charAt(pos) === '&') {
        longSuffix = true;
        pos++;
      } else if (text.charAt(pos) === '%') {
        pos++;
      }
      var value = B.radixValue(digits, radix, longSuffix);
      if (value === undefined) {
        fail('Number out of range', start);
        value = 0;
      }
      push('number', value, start);
    }

    function readString(start) {
      var value = '';
      pos++;
      for (;;) {
        if (pos >= length || text.charAt(pos) === '\n' || text.charAt(pos) === '\r') {
          fail('Unterminated string', start);
          break;
        }
        var c = text.charAt(pos++);
        if (c === '"') {
          if (text.charAt(pos) !== '"') break;
          pos++;
        }
        value += c;
      }
      push('string', value, start);
    }

    /** #...# is a date literal when the text between parses as one; otherwise '#' is left as an operator. */
    function readDate(start) {
      var end = pos + 1;
      while (end < length && text.charAt(end) !== '#' && text.charAt(end) !== '\n' && text.charAt(end) !== '\r') end++;
      if (text.charAt(end) === '#') {
        var value = B.parseDate(text.slice(pos + 1, end));
        if (value !== null) {
          pos = end + 1;
          push('date', value, start);
          return;
        }
        if (/^\s*\d+\s*[\/\-:]/.test(text.slice(pos + 1, end))) {
          pos = end + 1;
          fail('Invalid date literal', start);
          push('date', 0, start);
          return;
        }
      }
      pos++;
      push('op', '#', start);
    }

    function readName(start) {
      while (pos < length && NAME_CHAR.test(text.charAt(pos))) pos++;
      var name = text.slice(start, pos);
      var key = name.toLowerCase();
      var previous = last();
      var afterDot = previous && previous.type === 'op' && previous.value === '.';
      if (key === 'rem' && !afterDot && !NAME_CHAR.test(text.charAt(pos)) && '$%&!#@'.indexOf(text.charAt(pos) || ' ') < 0) {
        readComment(start);
        return;
      }
      if (name.length > 255) fail('Identifier too long', start);
      skipTypeCharacter();
      var token = push('name', name, start);
      token.key = key;
      token.keyword = keywordSet.has(key);
    }

    while (pos < length) {
      var c = text.charAt(pos);
      var start = pos;
      if (c === ' ' || c === '\t' || c === '\u00A0' || c === '\uFEFF') {
        pos++;
        space = true;
      } else if (c === '\r' || c === '\n') {
        push('eol', null, start);
        pos++;
        if (c === '\r' && text.charAt(pos) === '\n') pos++;
        line++;
        lineStart = pos;
      } else if (c === '\'') {
        readComment(start);
      } else if (c === '_' && space && /^_[ \t]*(\r\n|\r|\n)/.test(text.slice(pos, pos + 200))) {
        pos++;
        while (text.charAt(pos) === ' ' || text.charAt(pos) === '\t') pos++;
        if (text.charAt(pos) === '\r' && text.charAt(pos + 1) === '\n') pos++;
        pos++;
        line++;
        lineStart = pos;
        space = true;
      } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(text.charAt(pos + 1)))) {
        readNumber(start);
      } else if (c === '&' && /[hHoO]/.test(text.charAt(pos + 1)) &&
          (text.charAt(pos + 1).toLowerCase() === 'h' ? /[0-9a-fA-F]/ : /[0-7]/).test(text.charAt(pos + 2))) {
        readRadix(start);
      } else if (c === '"') {
        readString(start);
      } else if (c === '#') {
        readDate(start);
      } else if (LETTER.test(c)) {
        readName(start);
      } else if (TWO_CHAR[text.substr(pos, 2)]) {
        pos += 2;
        push('op', TWO_CHAR[text.substr(start, 2)], start);
      } else if (ONE_CHAR.indexOf(c) >= 0) {
        pos++;
        push('op', c, start);
      } else {
        fail('Unexpected character \'' + c + '\'', start);
        pos++;
      }
    }
    push('eol', null, pos);
    push('eof', null, pos);
    return { tokens: tokens, errors: errors, comments: comments };
  }

  B.keywords = KEYWORDS;
  B.isKeyword = function (name) { return keywordSet.has(String(name).toLowerCase()); };
  B.lex = lex;
})(typeof globalThis !== 'undefined' ? globalThis : this);
