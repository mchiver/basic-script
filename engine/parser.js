/*
 * BasicScript: parser. Turns tokens into a syntax tree for one module.
 *
 * The tree is plain objects: { kind, line, column, ... }. A module is
 *   { kind: 'Module', name, options: { explicit, base, compareText }, body: [statements], procs: [procedures],
 *     classes: [classes], interfaces: [interfaces], enums: [enums] }
 * where body holds the module-level declarations and statements in source order.
 *
 * A class is { kind: 'Class', name, isPrivate, mustInherit, inherits, implements: [], fields: [Dim],
 * consts: [Const], procs: [Proc], events: [Event] }; an interface has inherits: [], procs and events.
 * A Page or Control block is a Class node too, with designer ('Page' | 'Control') and design: its
 * property lines and child blocks in the order written, { kind: 'Prop', name, value, isSet } and
 * { kind: 'Child', type, name, items }.
 * A Proc inside a class carries access, propKind ('get' | 'let' | 'set' for a property accessor),
 * overridable, overrides, mustOverride, isDefault, isConstructor and automatable (a Sub marked
 * Automatable: meant to be called from outside the script, whatever its access). A declared type is a type code
 * plus, for a name that is not a built-in type, typeRef: { name, line, column }, which only linking
 * can resolve (a class, an interface, an enum, a host type).
 *
 * A bad statement is reported and parsing resumes at the next line, so one pass finds
 * as many problems as it reasonably can. Features the engine does not have are recognised
 * here and refused by name ("Type ... End Type is not supported yet") instead of failing obscurely.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var T = B.T;

  var TYPE_KEYWORDS = {
    variant: T.VARIANT, byte: T.BYTE, integer: T.INTEGER, long: T.LONG, single: T.SINGLE, double: T.DOUBLE,
    currency: T.CURRENCY, boolean: T.BOOLEAN, string: T.STRING, date: T.DATE, object: T.OBJECT
  };

  var BINARY = {
    '^': 14, '*': 12, '/': 12, '\\': 11, mod: 10, '+': 9, '-': 9, '&': 8,
    '=': 7, '<>': 7, '<': 7, '>': 7, '<=': 7, '>=': 7, like: 7, is: 7,
    and: 5, or: 4, xor: 3, eqv: 2, imp: 1
  };
  var NOT_OPERAND = 7;
  var NEGATE_OPERAND = 14;

  /** Blocks the engine does not have: the opening word, what to call it, and the word after End that closes it. */
  var LATER_BLOCKS = {
    'type': 'Type ... End Type'
  };
  /** The two kinds of designer block, by their opening word. */
  var DESIGNERS = { page: 'Page', control: 'Control' };
  /** Single statements the engine does not have. */
  var LATER_STATEMENTS = {
    'declare': 'Declare', 'gosub': 'GoSub', 'return': 'Return (GoSub)',
    'lset': 'LSet', 'rset': 'RSet', 'friend': 'Friend'
  };
  /** Where the word Automatable may stand, said wherever it stands elsewhere. */
  var AUTOMATABLE_RULE = 'Automatable is only allowed on a Sub of a class that takes no parameters';
  /** Declarations that are only legal in one place, and what to say when they turn up elsewhere. */
  var MISPLACED = {
    'automatable': AUTOMATABLE_RULE,
    'inherits': 'Inherits is only allowed as the first statement of a class or an interface',
    'implements': 'Implements is only allowed at the start of a class',
    'event': 'Event is only allowed inside a class or an interface',
    'property': 'Property procedures are only allowed inside a class',
    'class': 'A class must be declared at module level, outside any procedure',
    'interface': 'An interface must be declared at module level, outside any procedure',
    'enum': 'An Enum must be declared at module level, outside any procedure',
    'mustinherit': 'A class must be declared at module level, outside any procedure',
    'protected': 'Protected is only allowed inside a class',
    'mustoverride': 'MustOverride is only allowed inside a class',
    'overridable': 'Overridable is only allowed inside a class',
    'overrides': 'Overrides is only allowed inside a class'
  };
  /** Blocks that are skipped whole when they turn up where they are not allowed: opening word to the word after End. */
  var SKIPPED_BLOCKS = { 'property': 'property', 'class': 'class', 'interface': 'interface', 'enum': 'enum', 'mustinherit': 'class' };
  /** VB.NET features the language does not take over; each is refused by name where VB.NET would read it. */
  var NOT_SUPPORTED = {
    shared: 'Shared members are not supported',
    shadows: 'Shadows is not supported',
    overloads: 'Overloads is not supported (one procedure per name)',
    structure: 'Structure is not supported; use a Class',
    namespace: 'Namespace is not supported',
    imports: 'Imports is not supported',
    'try': 'Try ... Catch is not supported; use On Error',
    addhandler: 'AddHandler is not supported; declare the variable WithEvents and name the procedure variable_Event',
    removehandler: 'RemoveHandler is not supported; set the WithEvents variable to Nothing',
    addressof: 'AddressOf is not supported; declare the variable WithEvents and name the procedure variable_Event',
    handles: 'Handles is not supported; declare the variable WithEvents and name the procedure variable_Event',
    generics: 'Generics (Of ...) are not supported',
    nested: 'Nested classes are not supported'
  };
  /**
   * File statements with their own syntax. The words are not reserved: they are refused only
   * where a statement has the file statement's shape, and not at all when the module defines a
   * procedure of that name. (Kill, MkDir and the like are ordinary calls; the linker refuses
   * those when nothing defines them.)
   */
  var FILE_NAMES = {
    open: 'Open', close: 'Close', print: 'Print #', write: 'Write #', input: 'Input #', line: 'Line Input #',
    get: 'Get #', put: 'Put #', seek: 'Seek', lock: 'Lock', unlock: 'Unlock'
  };

  var CLOSERS = {
    'if': 'End If', 'for': 'Next', 'do': 'Loop', 'while': 'Wend', 'select': 'End Select', 'with': 'End With',
    'sub': 'End Sub', 'function': 'End Function', 'property': 'End Property',
    'class': 'End Class', 'interface': 'End Interface', 'enum': 'End Enum', 'page': 'End Page', 'control': 'End Control'
  };
  var OPENERS = {
    'if': 'If', 'for': 'For', 'do': 'Do', 'while': 'While', 'select': 'Select Case', 'with': 'With',
    'sub': 'Sub', 'function': 'Function', 'property': 'Property',
    'class': 'Class', 'interface': 'Interface', 'enum': 'Enum', 'page': 'Page', 'control': 'Control'
  };
  var ACCESS_WORDS = { 'public': 'public', 'private': 'private', 'protected': 'protected', 'friend': 'public', 'global': 'public' };
  var ONE_ACCESS = 'Only one of Public, Private, Protected, Friend and Dim may be given';

  function ParseFailure(message, token) {
    this.message = message;
    this.line = token.line;
    this.column = token.column;
  }

  function describe(token) {
    switch (token.type) {
      case 'eol': case 'eof': return 'end of line';
      case 'string': return 'string "' + token.value + '"';
      case 'number': return 'number ' + token.value;
      case 'date': return 'date literal';
      default: return '\'' + token.value + '\'';
    }
  }

  class Parser {
    constructor(tokens, name) {
      this.tokens = tokens;
      this.i = 0;
      this.name = name;
      this.errors = [];
      this.blocks = [];
      this.broken = false;
      this.inProc = false;
      this.inClass = null;
      this.inInterface = null;
      this.ownProcs = new Set();
      for (var k = 0; k + 1 < tokens.length; k++) {
        var t = tokens[k];
        if (t.type === 'name' && (t.key === 'sub' || t.key === 'function') && tokens[k + 1].type === 'name') {
          this.ownProcs.add(tokens[k + 1].key);
        }
      }
    }

    /* ---- Token helpers ---- */

    peek(ahead) {
      return this.tokens[Math.min(this.i + (ahead || 0), this.tokens.length - 1)];
    }
    next() {
      var token = this.tokens[this.i];
      if (this.i < this.tokens.length - 1) this.i++;
      return token;
    }
    fail(message, token) {
      throw new ParseFailure(message, token || this.peek());
    }
    report(message, token) {
      this.errors.push({ message: message, line: token.line, column: token.column });
    }
    unsupported(feature, token) {
      this.fail(feature + (/ are$/.test(feature) ? '' : ' is') + ' not supported yet', token);
    }
    isOp(value, ahead) {
      var t = this.peek(ahead);
      return t.type === 'op' && t.value === value;
    }
    /** Is the token the given word? Keywords and contextual words alike. */
    isWord(key, ahead) {
      var t = this.peek(ahead);
      return t.type === 'name' && t.key === key;
    }
    acceptOp(value) {
      if (this.isOp(value)) { this.i++; return true; }
      return false;
    }
    acceptWord(key) {
      if (this.isWord(key)) { this.i++; return true; }
      return false;
    }
    expectOp(value) {
      if (!this.isOp(value)) this.fail('Expected \'' + value + '\' but found ' + describe(this.peek()));
      return this.next();
    }
    expectWord(key, spelling) {
      if (!this.isWord(key)) this.fail('Expected ' + spelling + ' but found ' + describe(this.peek()));
      return this.next();
    }
    /** A name that is not a reserved word. */
    expectName(what) {
      var t = this.peek();
      if (t.type !== 'name') this.fail('Expected ' + (what || 'a name') + ' but found ' + describe(t));
      if (t.keyword) this.fail('\'' + t.value + '\' is a reserved word and cannot be used as ' + (what || 'a name'));
      return this.next();
    }
    atLineEnd() {
      var t = this.peek();
      return t.type === 'eol' || t.type === 'eof';
    }
    atStatementEnd() {
      var t = this.peek();
      return t.type === 'eol' || t.type === 'eof' || (t.type === 'op' && t.value === ':') || (t.type === 'name' && t.key === 'else');
    }
    /**
     * Checks that the statement just parsed ends here. After a block that was reported as
     * never closed, whatever follows belongs to the enclosing block, so nothing is checked.
     */
    endStatement() {
      if (this.broken) {
        this.broken = false;
        return;
      }
      if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
    }
    atLineStart() {
      return this.i === 0 || this.tokens[this.i - 1].type === 'eol';
    }
    skipLine() {
      while (!this.atLineEnd()) this.i++;
    }
    skipSeparators() {
      for (;;) {
        var t = this.peek();
        if (t.type === 'eol' || (t.type === 'op' && t.value === ':')) this.i++;
        else break;
      }
    }
    node(kind, token, fields) {
      var n = { kind: kind, line: token.line, column: token.column };
      if (fields) Object.assign(n, fields);
      return n;
    }

    /* ---- Module ---- */

    parseModule() {
      var module = {
        kind: 'Module', name: this.name, line: 1, column: 1,
        options: { explicit: false, base: 0, compareText: false },
        body: [], procs: [], classes: [], interfaces: [], enums: []
      };
      this.module = module;
      for (;;) {
        this.skipSeparators();
        if (this.peek().type === 'eof') break;
        try {
          this.broken = false;
          this.parseModuleItem(module);
          this.endStatement();
        } catch (e) {
          if (!(e instanceof ParseFailure)) throw e;
          this.errors.push({ message: e.message, line: e.line, column: e.column });
          this.skipLine();
        }
      }
      return module;
    }

    parseModuleItem(module) {
      var t = this.peek();
      var closer = this.closerAt();
      if (closer) {
        this.i += closer.length;
        this.fail(closer.text + ' without ' + OPENERS[closer.kind], t);
      }
      var designer = this.designerAt();
      if (designer !== null) {
        module.classes.push(this.parseDesigner(designer));
        return;
      }
      if (t.type === 'name') {
        switch (t.key) {
          case 'option':
            this.parseOption(module);
            return;
          case 'public': case 'private': case 'global': case 'friend': {
            var scope = t.key === 'private' ? 'private' : 'public';
            var after = this.peek(1);
            if (after.type === 'name' && after.keyword) {
              if (after.key === 'class' || after.key === 'mustinherit') {
                this.next();
                module.classes.push(this.parseClass(scope === 'private', t));
                return;
              }
              if (after.key === 'interface') {
                this.next();
                module.interfaces.push(this.parseInterface(scope === 'private', t));
                return;
              }
              if (after.key === 'enum') {
                this.next();
                module.enums.push(this.parseEnum(scope === 'private', t));
                return;
              }
            }
            if (t.key === 'friend') this.report('Friend is not supported yet', t);
            if (after.type === 'name' && after.key === 'static' && /^(sub|function)$/.test(this.peek(2).key || '')) {
              this.report('Static procedures are not supported yet', after);
              this.next();
              after = this.peek(1);
            }
            if (after.type === 'name' && (after.key === 'sub' || after.key === 'function')) {
              this.next();
              module.procs.push(this.parseProc(scope === 'private', t));
              return;
            }
            if (after.type === 'name' && after.key === 'const') {
              this.next();
              module.body.push(this.parseConst(scope));
              return;
            }
            if (after.type === 'name' && after.keyword && (LATER_BLOCKS[after.key] || LATER_STATEMENTS[after.key])) {
              this.next();
              this.parseLater();
              return;
            }
            if (after.type === 'name' && after.keyword && MISPLACED[after.key]) {
              this.next();
              this.parseMisplaced();
              return;
            }
            this.next();
            if (this.refuseForeign(0)) return;
            module.body.push(this.parseDim(scope, t));
            return;
          }
          case 'class': case 'mustinherit':
            module.classes.push(this.parseClass(false, t));
            return;
          case 'interface':
            module.interfaces.push(this.parseInterface(false, t));
            return;
          case 'enum':
            module.enums.push(this.parseEnum(false, t));
            return;
          case 'sub': case 'function':
            module.procs.push(this.parseProc(false, t));
            return;
          case 'static':
            if (/^(sub|function)$/.test(this.peek(1).key || '')) {
              this.report('Static procedures are not supported yet', t);
              this.next();
              module.procs.push(this.parseProc(false, t));
              return;
            }
            this.fail('Static is only allowed inside a procedure', t);
            return;
        }
      }
      module.body.push(this.parseStatement());
    }

    parseOption(module) {
      var start = this.next();
      var what = this.peek();
      if (this.acceptWord('explicit')) {
        if (this.acceptWord('off')) module.options.explicit = false;
        else {
          this.acceptWord('on');
          module.options.explicit = true;
        }
      } else if (this.acceptWord('base')) {
        var n = this.peek();
        if (n.type !== 'number' || (n.value !== 0 && n.value !== 1)) this.fail('Option Base must be 0 or 1', n);
        this.next();
        module.options.base = n.value;
      } else if (this.acceptWord('compare')) {
        if (this.acceptWord('text')) module.options.compareText = true;
        else if (this.acceptWord('binary')) module.options.compareText = false;
        else this.fail('Option Compare must be Binary or Text', this.peek());
      } else {
        this.fail('Unknown option: Option ' + (what.type === 'name' ? what.value : ''), start);
      }
    }

    /* ---- Classes, interfaces and enums ---- */

    /** VB.NET's "(Of T)" after a class, type or procedure name. */
    refuseGenerics() {
      if (this.isOp('(') && this.isWord('of', 1)) this.fail(NOT_SUPPORTED.generics, this.peek());
    }

    /** The name of a class, interface or host type, where only such a name can stand. */
    parseTypeName(what) {
      var t = this.expectName(what);
      this.refuseGenerics();
      return { name: t.value, line: t.line, column: t.column };
    }

    /** Moves past "End <word>" if there is one ahead; otherwise stays, so that only the current line is skipped. */
    skipBlock(closeWord, stopAtProcedure) {
      for (var k = this.i; k < this.tokens.length - 1; k++) {
        var a = this.tokens[k];
        var b = this.tokens[k + 1];
        if (a.type === 'name' && a.key === 'end' && b.type === 'name' && b.key === closeWord) {
          this.i = k + 2;
          return;
        }
        if (stopAtProcedure && a.type === 'name' && (a.key === 'sub' || a.key === 'function') && this.tokens[k - 1].type === 'eol') return;
      }
    }

    /** The header "Name" of a class, interface or enum; on failure the name stays null and the body is still read. */
    parseTypeHeader(node, what) {
      try {
        var nameToken = this.expectName(what);
        node.name = nameToken.value;
        node.nameLine = nameToken.line;
        node.nameColumn = nameToken.column;
        this.refuseGenerics();
        if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
      } catch (e) {
        if (!(e instanceof ParseFailure)) throw e;
        this.errors.push({ message: e.message, line: e.line, column: e.column });
        this.skipLine();
        node.name = null;
      }
    }

    parseClass(isPrivate, startToken) {
      var mustInherit = this.acceptWord('mustinherit');
      this.expectWord('class', 'Class');
      var cls = this.node('Class', startToken, {
        name: null, isPrivate: isPrivate, mustInherit: mustInherit, inherits: null, implements: [],
        fields: [], consts: [], procs: [], events: []
      });
      this.parseTypeHeader(cls, 'a class name');
      this.parseTypeBody(cls, 'class');
      return cls;
    }

    parseInterface(isPrivate, startToken) {
      this.expectWord('interface', 'Interface');
      var iface = this.node('Interface', startToken, { name: null, isPrivate: isPrivate, inherits: [], procs: [], events: [] });
      this.parseTypeHeader(iface, 'an interface name');
      this.parseTypeBody(iface, 'interface');
      return iface;
    }

    /** The lines of a class or interface body, up to and including its End line. */
    parseTypeBody(node, kind) {
      this.blocks.push(kind);
      if (kind === 'class') this.inClass = node;
      else this.inInterface = node;
      try {
        for (;;) {
          this.skipSeparators();
          var t = this.peek();
          var closer = this.closerAt();
          if (closer && closer.kind === kind) break;
          if (t.type === 'eof') {
            this.report(OPENERS[kind] + ' without ' + CLOSERS[kind], node);
            this.broken = true;
            break;
          }
          try {
            if (closer) {
              this.i += closer.length;
              if (kind === 'interface' && (closer.kind === 'sub' || closer.kind === 'function' || closer.kind === 'property')) {
                this.fail('A member of an interface is a signature line only: no body and no ' + closer.text, t);
              }
              this.fail(closer.text + ' without ' + OPENERS[closer.kind], t);
            }
            this.broken = false;
            if (kind === 'class') this.parseClassItem(node);
            else this.parseInterfaceItem(node);
            this.endStatement();
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            this.errors.push({ message: e.message, line: e.line, column: e.column });
            this.skipLine();
          }
        }
      } finally {
        this.blocks.pop();
        this.inClass = null;
        this.inInterface = null;
      }
      var end = this.peek();
      node.endLine = end.line;
      node.endColumn = end.column;
      if (this.closes(kind)) this.i += 2;
    }

    /** The words that may stand before Sub, Function, Property, Event, Const or a field name in a class body. */
    parseModifiers() {
      var m = { access: null, dim: false, mustOverride: false, overridable: false, overrides: false, isDefault: false, automatable: false, refused: false };
      for (;;) {
        var t = this.peek();
        if (t.type !== 'name') break;
        var after = this.peek(1);
        /* Default, Shared and the like are ordinary names unless another word follows them. */
        var more = after.type === 'name' && after.key !== 'as';
        if (t.keyword && ACCESS_WORDS[t.key]) {
          if (m.access || m.dim) this.fail(ONE_ACCESS, t);
          m.access = ACCESS_WORDS[t.key];
        } else if (t.keyword && t.key === 'automatable') {
          /* It stands beside the access word, before it or after it, and says something else. */
          m.automatable = true;
        } else if (t.keyword && t.key === 'dim') {
          if (m.access || m.dim) this.fail(ONE_ACCESS, t);
          m.dim = true;
        } else if (t.key === 'mustoverride') {
          m.mustOverride = true;
        } else if (t.key === 'overridable') {
          m.overridable = true;
        } else if (t.key === 'overrides') {
          m.overrides = true;
        } else if (t.key === 'default' && more) {
          m.isDefault = true;
        } else if ((t.key === 'shared' || t.key === 'shadows' || t.key === 'overloads') && more) {
          /* Reported, and the member is read all the same, so that its body and End line cause no further errors. */
          this.report(NOT_SUPPORTED[t.key], t);
          m.refused = true;
        } else if (t.key === 'static' && more && /^(sub|function|property)$/.test(after.key)) {
          this.report('Static procedures are not supported yet', t);
        } else {
          break;
        }
        this.next();
      }
      return m;
    }

    parseClassItem(cls) {
      var first = this.peek();
      var seen = cls.fields.length + cls.consts.length + cls.procs.length + cls.events.length + (cls.design ? cls.design.length : 0);
      if (first.type !== 'name') this.fail('Expected a declaration in the ' + (cls.designer ? cls.designer + ' block' : 'class body') + ' but found ' + describe(first), first);
      if (first.key === 'inherits') {
        this.next();
        if (cls.inherits) this.fail('A class can inherit from one class only', first);
        if (cls.implements.length || seen) this.fail('Inherits must be the first statement in the ' + (cls.designer ? cls.designer + ' block' : 'class'), first);
        cls.inherits = this.parseTypeName('a class name');
        if (this.isOp(',')) this.fail('A class can inherit from one class only', this.peek());
        return;
      }
      if (first.key === 'implements') {
        this.next();
        if (seen) this.fail('Implements must come before the members of the ' + (cls.designer ? cls.designer + ' block' : 'class'), first);
        for (;;) {
          cls.implements.push(this.parseTypeName('an interface name'));
          if (!this.acceptOp(',')) break;
        }
        return;
      }
      var m = this.parseModifiers();
      var t = this.peek();
      var marked = m.mustOverride ? 'MustOverride' : m.overridable ? 'Overridable' : m.overrides ? 'Overrides' : m.isDefault ? 'Default' : null;
      if (t.type === 'name' && t.keyword) {
        switch (t.key) {
          case 'sub': case 'function': case 'property':
            if (m.automatable && t.key !== 'sub') {
              /* Reported, and the member is read all the same, without the mark. */
              this.report(AUTOMATABLE_RULE, first);
              m.automatable = false;
            }
            cls.procs.push(this.parseProc(false, first, m));
            return;
          case 'event':
            if (m.automatable) this.fail(AUTOMATABLE_RULE, first);
            if (marked) this.fail('An event cannot be ' + marked, first);
            if (m.dim || (m.access && m.access !== 'public')) this.fail('Events are always public', first);
            cls.events.push(this.parseEvent(first));
            return;
          case 'const':
            if (m.automatable) this.fail(AUTOMATABLE_RULE, first);
            if (marked) this.fail('A constant cannot be ' + marked, first);
            cls.consts.push(this.parseConst(m.access || 'private'));
            return;
          case 'class': case 'mustinherit': case 'interface': case 'enum': {
            this.next();
            this.skipBlock(SKIPPED_BLOCKS[t.key]);
            this.errors.push({
              message: t.key === 'interface' ? 'An interface must be declared at module level, outside any class' :
                t.key === 'enum' ? 'An Enum must be declared at module level, outside any class' : NOT_SUPPORTED.nested,
              line: first.line, column: first.column
            });
            this.skipLine();
            return;
          }
        }
      }
      if (m.dim || m.access || m.refused || m.automatable) {
        if (m.automatable) this.fail(AUTOMATABLE_RULE, first);
        if (marked) this.fail('A field cannot be ' + marked, first);
        cls.fields.push(this.parseDim(m.access || 'private', first));
        return;
      }
      if (t.type === 'name' && t.keyword && (LATER_BLOCKS[t.key] || LATER_STATEMENTS[t.key])) {
        this.parseLater();
        return;
      }
      var foreign = this.refuseForeign(0);
      if (foreign) return;
      if (!cls.designer && t.type === 'name') {
        /* What belongs in a Page or Control block, met in a Class: named for what it is, and a child block skipped whole. */
        var next = this.peek(1);
        if (next.type === 'op' && next.value === '=') this.fail('Property lines (Name = value) are only allowed in Page and Control blocks', t);
        if (!t.keyword && next.type === 'name' && !next.keyword && next.space && (this.peek(2).type === 'eol' || this.peek(2).type === 'eof')) {
          this.i += 2;
          this.skipBlock(t.key);
          this.errors.push({ message: 'Child blocks are only allowed in Page and Control blocks', line: t.line, column: t.column });
          this.skipLine();
          return;
        }
      }
      if (cls.designer) {
        this.fail('Expected a property line (Name = value), a child block (Type name ... End Type) or a declaration (a field, constant, procedure, property or event) but found ' + describe(t), t);
      }
      this.fail('Expected a declaration (a field, constant, procedure, property or event) but found ' + describe(t), t);
    }

    /* ---- Page and Control blocks ---- */

    /**
     * Does a designer block start here? Page and Control are keywords only in this position:
     * a line at module level that consists of [Public | Private] Page name (or Control name).
     * Everywhere else they are ordinary names, and not even here when the module defines a
     * procedure of that name.
     * @returns {{ kind, skip, isPrivate }|null} skip is the number of tokens before the kind word
     */
    designerAt() {
      var t = this.peek();
      var skip = 0;
      var isPrivate = false;
      if (t.type === 'name' && t.keyword && (t.key === 'public' || t.key === 'private')) {
        isPrivate = t.key === 'private';
        skip = 1;
      }
      var word = this.peek(skip);
      var name = this.peek(skip + 1);
      var end = this.peek(skip + 2);
      if (word.type !== 'name' || !Object.prototype.hasOwnProperty.call(DESIGNERS, word.key) || this.ownProcs.has(word.key)) return null;
      if (name.type !== 'name' || name.keyword || !name.space) return null;
      if (end.type !== 'eol' && end.type !== 'eof' && !(end.type === 'name' && end.key === 'inherits')) return null;
      return { kind: DESIGNERS[word.key], skip: skip, isPrivate: isPrivate };
    }

    /**
     * A Page or Control block: a class (a Class node with designer set to 'Page' or 'Control')
     * whose body may also hold property lines and child blocks. Those are kept in design, in the
     * order written: { kind: 'Prop', name, value, isSet } and { kind: 'Child', type, name, items }.
     */
    parseDesigner(d) {
      var start = this.peek();
      this.i += d.skip;
      var kindToken = this.next();
      var nameToken = this.next();
      var cls = this.node('Class', start, {
        name: nameToken.value, nameLine: nameToken.line, nameColumn: nameToken.column,
        isPrivate: d.isPrivate, mustInherit: false, inherits: null, implements: [],
        fields: [], consts: [], procs: [], events: [], designer: d.kind, design: []
      });
      if (this.isWord('inherits')) {
        this.report('Inherits goes on a line of its own, as the first statement of the ' + d.kind + ' block', this.peek());
        this.skipLine();
      }
      var kind = kindToken.key;
      var closed = false;
      this.blocks.push(kind);
      this.inClass = cls;
      try {
        for (;;) {
          this.skipSeparators();
          var t = this.peek();
          var closer = this.closerAt();
          if (closer && closer.kind === kind) {
            closed = true;
            break;
          }
          if (t.type === 'eof') {
            this.report(d.kind + ' without End ' + d.kind, cls);
            this.broken = true;
            break;
          }
          try {
            if (closer) {
              this.i += closer.length;
              this.fail(closer.text + ' without ' + OPENERS[closer.kind], t);
            }
            this.broken = false;
            this.parseDesignerItem(cls, cls.design, null);
            this.endStatement();
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            this.errors.push({ message: e.message, line: e.line, column: e.column });
            this.skipLine();
          }
        }
      } finally {
        this.blocks.pop();
        this.inClass = null;
      }
      var end = this.peek();
      cls.endLine = end.line;
      cls.endColumn = end.column;
      if (closed) this.i += 2;
      return cls;
    }

    /** One line of a designer block, or of a child block in it (child is then that block): a property line, a child block, or a declaration of the class. */
    parseDesignerItem(cls, items, child) {
      var t = this.peek();
      var after = this.peek(1);
      if (t.type === 'name' && t.key === 'set' && after.type === 'name' && this.isOp('=', 2)) {
        this.i += 3;
        items.push(this.node('Prop', t, { name: after.value, value: this.parseExpression(), isSet: true }));
        return;
      }
      if (t.type === 'name' && after.type === 'op' && after.value === '=') {
        this.i += 2;
        items.push(this.node('Prop', t, { name: t.value, value: this.parseExpression(), isSet: false }));
        return;
      }
      if (t.type === 'name' && !t.keyword && after.type === 'name' && !after.keyword && after.space) {
        var third = this.peek(2);
        if (third.type === 'eol' || third.type === 'eof') {
          this.parseChild(cls, items, t, after);
          return;
        }
      }
      if (t.type === 'name' && !t.keyword && after.type === 'op' && (after.value === '.' || after.value === '(') && this.lineHasOp('=')) {
        this.fail('A property line assigns to one name: Name = value', t);
      }
      if (t.type === 'name' && t.key === 'end' && after.type === 'name' && after.space) {
        this.i += 2;
        this.fail('End ' + after.value + ' without ' + after.value, t);
      }
      if (child !== null) {
        this.fail('Inside ' + child.type + ' ' + child.name + ' only property lines (Name = value) and child blocks are allowed; found ' + describe(t), t);
      }
      this.parseClassItem(cls);
    }

    /** A child block: Type name, then property lines and further child blocks, then End Type. */
    parseChild(cls, items, typeToken, nameToken) {
      this.i += 2;
      var node = this.node('Child', typeToken, { type: typeToken.value, name: nameToken.value, nameLine: nameToken.line, nameColumn: nameToken.column, items: [] });
      var key = 'child:' + typeToken.key;
      items.push(node);
      this.blocks.push(key);
      try {
        for (;;) {
          this.skipSeparators();
          var t = this.peek();
          var closer = this.closerAt();
          if (closer && closer.kind === key) break;
          if (t.type === 'eof' || closer || this.procStartsHere()) {
            this.report(node.type + ' ' + node.name + ' without End ' + node.type, typeToken);
            this.broken = true;
            return;
          }
          if (t.type === 'name' && t.key === 'end' && this.peek(1).type === 'name' && this.peek(1).space) {
            /* "End Something" that closes nothing that is open: a misspelt closer of this block. */
            this.report('Expected End ' + node.type + ' but found End ' + this.peek(1).value, t);
            this.i += 2;
            return;
          }
          try {
            this.broken = false;
            this.parseDesignerItem(cls, node.items, node);
            this.endStatement();
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            this.errors.push({ message: e.message, line: e.line, column: e.column });
            this.skipLine();
          }
        }
      } finally {
        this.blocks.pop();
      }
      this.i += 2;
    }

    parseInterfaceItem(iface) {
      var first = this.peek();
      var seen = iface.procs.length + iface.events.length;
      if (first.type === 'name' && first.key === 'inherits') {
        this.next();
        if (iface.inherits.length || seen) this.fail('Inherits must be the first statement in the interface', first);
        for (;;) {
          iface.inherits.push(this.parseTypeName('an interface name'));
          if (!this.acceptOp(',')) break;
        }
        return;
      }
      if (first.type === 'name' && first.keyword && first.key === 'automatable') this.fail(AUTOMATABLE_RULE, first);
      if (!this.acceptWord('public') && first.type === 'name' && first.keyword && (ACCESS_WORDS[first.key] || first.key === 'dim')) {
        this.fail('The members of an interface are always public', first);
      }
      var t = this.peek();
      if (t.type === 'name' && t.keyword) {
        switch (t.key) {
          case 'sub': case 'function': case 'property':
            iface.procs.push(this.parseProc(false, first, null));
            return;
          case 'event':
            iface.events.push(this.parseEvent(first));
            return;
        }
      }
      this.fail('An interface holds only signature lines (Sub, Function, Property Get | Let | Set, Event); found ' + describe(t), t);
    }

    parseEvent(startToken) {
      this.next();
      var nameToken = this.expectName('an event name');
      var params = this.isOp('(') ? this.parseParams() : [];
      for (var i = 0; i < params.length; i++) {
        if (params[i].optional || params[i].paramArray) this.fail('An event parameter cannot be Optional or a ParamArray', params[i]);
      }
      return this.node('Event', startToken, { name: nameToken.value, nameLine: nameToken.line, nameColumn: nameToken.column, params: params });
    }

    parseEnum(isPrivate, startToken) {
      this.expectWord('enum', 'Enum');
      var node = this.node('Enum', startToken, { name: null, isPrivate: isPrivate, members: [] });
      this.parseTypeHeader(node, 'an enum name');
      this.blocks.push('enum');
      try {
        for (;;) {
          this.skipSeparators();
          var t = this.peek();
          var closer = this.closerAt();
          if (closer && closer.kind === 'enum') break;
          if (t.type === 'eof' || closer || this.procStartsHere()) {
            this.report('Enum without End Enum', node);
            this.broken = true;
            break;
          }
          try {
            this.broken = false;
            var nameToken = this.expectName('an enum member name');
            var member = { name: nameToken.value, line: nameToken.line, column: nameToken.column, value: null };
            if (this.acceptOp('=')) member.value = this.parseExpression();
            node.members.push(member);
            this.endStatement();
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            this.errors.push({ message: e.message, line: e.line, column: e.column });
            this.skipLine();
          }
        }
      } finally {
        this.blocks.pop();
      }
      if (this.closes('enum')) this.i += 2;
      return node;
    }

    /* ---- Procedures ---- */

    /**
     * A Sub, Function or Property procedure. modifiers are those of a class member (null at
     * module level and in an interface). A MustOverride member and a member of an interface
     * are a signature line only (abstract): no body and no End line.
     */
    parseProc(isPrivate, startToken, modifiers) {
      var m = modifiers || null;
      var keyword = this.next();
      var kind = keyword.key;
      var inClass = this.inClass !== null;
      var proc = this.node('Proc', startToken, {
        name: null, isFunction: kind === 'function', isPrivate: isPrivate, params: [], returnType: T.VARIANT, returnRef: null, body: [],
        access: m && m.access ? m.access : (isPrivate ? 'private' : 'public'), propKind: null,
        overridable: !!(m && m.overridable), overrides: !!(m && m.overrides), mustOverride: !!(m && m.mustOverride),
        isDefault: !!(m && m.isDefault), isConstructor: false, automatable: !!(m && m.automatable),
        abstract: this.inInterface !== null || !!(m && m.mustOverride),
        endLine: startToken.line, endColumn: startToken.column
      });
      if (this.inProc) this.fail('A procedure cannot be defined inside another procedure', startToken);
      try {
        if (kind === 'property') {
          var which = this.peek();
          if (!this.isWord('get') && !this.isWord('let') && !this.isWord('set')) this.fail('Expected Get, Let or Set after Property but found ' + describe(which), which);
          this.next();
          proc.propKind = which.key;
          proc.isFunction = which.key === 'get';
        }
        var nameToken;
        if (kind === 'sub' && inClass && this.isWord('new')) {
          nameToken = this.next();
          proc.isConstructor = true;
        } else {
          nameToken = this.expectName(kind === 'property' ? 'a property name' : 'a procedure name');
        }
        proc.name = nameToken.value;
        proc.nameLine = nameToken.line;
        proc.nameColumn = nameToken.column;
        this.refuseGenerics();
        if (this.isOp('(')) proc.params = this.parseParams();
        if (this.acceptWord('as')) {
          if (!proc.isFunction) this.fail(kind === 'property' ? 'Only Property Get can have a type' : 'A Sub cannot have a return type', this.peek());
          var type = this.parseType();
          proc.returnType = type.code;
          proc.returnRef = type.ref;
          if (this.isOp('(')) this.unsupported('A function returning a typed array', this.peek());
        }
        if (this.isWord('handles')) this.fail(NOT_SUPPORTED.handles, this.peek());
        if (this.isWord('implements')) {
          this.fail('A member does not name the interface it implements: a public member of the same name and kind is enough', this.peek());
        }
        if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
        this.checkProc(proc, nameToken, kind);
      } catch (e) {
        if (!(e instanceof ParseFailure)) throw e;
        this.errors.push({ message: e.message, line: e.line, column: e.column });
        this.skipLine();
        proc.name = null;
      }
      if (proc.abstract) return proc;
      this.inProc = true;
      try {
        proc.body = this.parseBlock(kind, startToken);
      } finally {
        this.inProc = false;
      }
      var end = this.peek();
      proc.endLine = end.line;
      proc.endColumn = end.column;
      if (this.closes(kind)) this.i += 2;
      return proc;
    }

    /** Rules about a procedure's header that do not stop it from being parsed; each is reported, and parsing goes on. */
    checkProc(proc, nameToken, kind) {
      var key = proc.name.toLowerCase();
      var marks = [];
      if (proc.overridable) marks.push('Overridable');
      if (proc.overrides) marks.push('Overrides');
      if (proc.mustOverride) marks.push('MustOverride');
      if (proc.isDefault) marks.push('Default');
      if (this.inClass !== null) {
        if (key === 'class_terminate') {
          this.report('Class_Terminate is not supported: objects are reclaimed by the garbage collector at no predictable moment', nameToken);
        }
        if (proc.isConstructor || key === 'class_initialize') {
          var what = proc.isConstructor ? 'Sub New' : 'Class_Initialize';
          if (marks.length) this.report(what + ' cannot be ' + marks[0], nameToken);
          if (!proc.isConstructor && (kind !== 'sub' || proc.params.length)) this.report('Class_Initialize must be a Sub without parameters', nameToken);
        }
        if (proc.isDefault && kind === 'sub' && !proc.isConstructor && key !== 'class_initialize') this.report('Default can only mark a Property or a Function', nameToken);
        if (proc.automatable && (proc.params.length || proc.isConstructor || key === 'class_initialize')) {
          this.report(AUTOMATABLE_RULE, nameToken);
          proc.automatable = false;
        }
        if (proc.mustOverride && proc.overridable) this.report('A MustOverride member is overridable as it is; remove Overridable', nameToken);
        if (proc.access === 'private' && (proc.mustOverride || proc.overridable || proc.overrides)) {
          this.report('A Private member cannot be ' + marks[0] + ': derived classes could not see it', nameToken);
        }
      }
      if (proc.propKind === 'let' || proc.propKind === 'set') {
        var last = proc.params.length ? proc.params[proc.params.length - 1] : null;
        if (!last) this.report('Property ' + (proc.propKind === 'let' ? 'Let' : 'Set') + ' needs a parameter for the value being assigned', nameToken);
        else if (last.optional || last.paramArray) this.report('The value parameter of a Property ' + (proc.propKind === 'let' ? 'Let' : 'Set') + ' cannot be Optional or a ParamArray', last);
      }
    }

    parseParams() {
      var params = [];
      var seenOptional = false;
      this.expectOp('(');
      if (this.acceptOp(')')) return params;
      for (;;) {
        var first = this.peek();
        var p = this.node('Param', first, {
          name: null, byRef: true, optional: false, paramArray: false, isArray: false, type: T.VARIANT, typeRef: null, defaultValue: null
        });
        if (params.length && params[params.length - 1].paramArray) this.fail('ParamArray must be the last parameter', first);
        if (this.acceptWord('optional')) p.optional = true;
        if (this.acceptWord('byval')) p.byRef = false;
        else this.acceptWord('byref');
        if (this.acceptWord('paramarray')) p.paramArray = true;
        var nameToken = this.expectName('a parameter name');
        p.name = nameToken.value;
        p.line = nameToken.line;
        p.column = nameToken.column;
        if (this.acceptOp('(')) {
          this.expectOp(')');
          p.isArray = true;
        }
        if (this.acceptWord('as')) {
          var type = this.parseType();
          p.type = type.code;
          p.typeRef = type.ref;
        }
        if (this.acceptOp('=')) {
          if (!p.optional) this.fail('Only an Optional parameter can have a default value', nameToken);
          p.defaultValue = this.parseExpression();
        }
        if (p.paramArray) {
          if (!p.isArray || p.type !== T.VARIANT) this.fail('A ParamArray parameter must be declared as a Variant array: ParamArray ' + p.name + '()', nameToken);
          if (p.optional || seenOptional) this.fail('ParamArray cannot be combined with Optional parameters', nameToken);
          p.byRef = false;
        } else if (p.optional) {
          seenOptional = true;
          if (p.isArray) this.fail('An array parameter cannot be Optional', nameToken);
        } else if (seenOptional) {
          this.fail('A parameter after an Optional one must be Optional too', nameToken);
        }
        if (p.isArray && !p.byRef && !p.paramArray) this.fail('An array parameter must be ByRef', nameToken);
        params.push(p);
        if (this.acceptOp(')')) break;
        this.expectOp(',');
      }
      return params;
    }

    /**
     * The type after As.
     * @returns {{ code, ref }} a type code, and for a name that is not a built-in type (a class, an
     * interface, an enum, a host type: only linking can tell) ref: { name, line, column }, with code Object
     */
    parseType() {
      var t = this.peek();
      if (t.type !== 'name') this.fail('Expected a type name but found ' + describe(t));
      if (t.key === 'new') this.fail('New is only allowed where a variable is declared: Dim name As New ClassName', t);
      var code = TYPE_KEYWORDS[t.key];
      var ref = null;
      if (code === undefined) {
        if (t.keyword) this.fail('Expected a type name but found ' + describe(t));
        code = T.OBJECT;
        ref = { name: t.value, line: t.line, column: t.column };
      }
      this.next();
      if (ref) this.refuseGenerics();
      if (this.isOp('*')) this.unsupported('A fixed-length string (String * n)', this.peek());
      return { code: code, ref: ref };
    }

    /* ---- Blocks ---- */

    /**
     * Which open block would the tokens here close, if any?
     * @returns {{ kind, length, text }|null} length is the number of tokens in the closer
     */
    closerAt() {
      var t = this.peek();
      if (t.type !== 'name' || !t.keyword) return null;
      switch (t.key) {
        case 'next': return { kind: 'for', length: 1, text: 'Next' };
        case 'loop': return { kind: 'do', length: 1, text: 'Loop' };
        case 'wend': return { kind: 'while', length: 1, text: 'Wend' };
        case 'elseif': return { kind: 'if', length: 1, text: 'ElseIf' };
        case 'else': return { kind: 'if', length: 1, text: 'Else' };
        case 'case': return { kind: 'select', length: 1, text: 'Case' };
        case 'end': {
          var u = this.peek(1);
          if (u.type !== 'name') return null;
          switch (u.key) {
            case 'if': return { kind: 'if', length: 2, text: 'End If' };
            case 'select': return { kind: 'select', length: 2, text: 'End Select' };
            case 'with': return { kind: 'with', length: 2, text: 'End With' };
            case 'sub': return { kind: 'sub', length: 2, text: 'End Sub' };
            case 'function': return { kind: 'function', length: 2, text: 'End Function' };
            case 'property': return { kind: 'property', length: 2, text: 'End Property' };
            case 'class': return { kind: 'class', length: 2, text: 'End Class' };
            case 'interface': return { kind: 'interface', length: 2, text: 'End Interface' };
            case 'enum': return { kind: 'enum', length: 2, text: 'End Enum' };
          }
          /* End Page, End Control and the End of a child block: only where such a block is open. */
          for (var b = this.blocks.length - 1; b >= 0; b--) {
            var open = this.blocks[b];
            if (open === 'child:' + u.key || (open === u.key && Object.prototype.hasOwnProperty.call(DESIGNERS, u.key))) {
              return { kind: open, length: 2, text: 'End ' + u.value };
            }
          }
          return null;
        }
      }
      return null;
    }

    closes(kind) {
      var closer = this.closerAt();
      return closer !== null && closer.kind === kind;
    }

    /** Does a procedure, class, interface or enum start here? Inside a block that means the block was never closed. */
    procStartsHere() {
      for (var k = 0; k < 5; k++) {
        var t = this.peek(k);
        if (t.type !== 'name') return false;
        switch (t.key) {
          case 'sub': case 'function': case 'property':
            return t.keyword;
          case 'class': case 'interface': case 'enum':
            /* Inside a procedure these are reported as misplaced, where they stand, and skipped whole. */
            return t.keyword && !this.inProc;
          case 'public': case 'private': case 'friend': case 'static': case 'protected': case 'automatable':
          case 'overridable': case 'overrides': case 'mustoverride': case 'mustinherit': case 'default':
            break;
          default:
            return false;
        }
      }
      return false;
    }

    /**
     * Statements up to, not including, the closer of the given block kind. If the block is never
     * closed the problem is reported at its opening line and the enclosing block carries on.
     */
    parseBlock(kind, opener) {
      var statements = [];
      this.blocks.push(kind);
      try {
        for (;;) {
          this.skipSeparators();
          var t = this.peek();
          var closer = this.closerAt();
          if (closer && closer.kind === kind) break;
          if (t.type === 'eof' || (closer && this.blocks.indexOf(closer.kind) >= 0) || this.procStartsHere()) {
            this.report(OPENERS[kind] + ' without ' + CLOSERS[kind], opener);
            this.broken = true;
            break;
          }
          try {
            if (closer) {
              this.i += closer.length;
              this.fail(closer.text + ' without ' + OPENERS[closer.kind], t);
            }
            this.broken = false;
            statements.push(this.parseStatement());
            this.endStatement();
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            this.errors.push({ message: e.message, line: e.line, column: e.column });
            this.skipLine();
          }
        }
      } finally {
        this.blocks.pop();
      }
      return statements;
    }

    /* ---- Statements ---- */

    parseStatement() {
      var t = this.peek();
      if (t.type === 'number' && this.atLineStart()) this.unsupported('Line numbers are', t);
      if (t.type === 'op' && t.value === '.') return this.parseAssignmentOrCall();
      if (t.type === 'op' && t.value === '?') this.fail('\'?\' is not supported; use Debug.Print', t);
      if (t.type !== 'name') this.fail('Expected a statement but found ' + describe(t), t);

      if (t.keyword) {
        switch (t.key) {
          case 'dim': this.next(); return this.parseDim('dim', t);
          case 'static':
            if (!this.inProc) this.fail('Static is only allowed inside a procedure', t);
            this.next();
            return this.parseDim('static', t);
          case 'const': return this.parseConst(this.inProc ? 'local' : 'private');
          case 'public': case 'private': case 'global': {
            var declared = this.peek(1);
            if (declared.type === 'name' && declared.keyword && SKIPPED_BLOCKS[declared.key] && declared.key !== 'property') {
              this.next();
              return this.parseMisplaced();
            }
            this.fail(t.value + ' is only allowed at module level', t);
            break;
          }
          case 'option': this.fail('Option statements must come before any procedure, at module level', t); break;
          case 'sub': case 'function':
            this.fail('A procedure cannot be defined inside ' + (this.inProc ? 'another procedure' : 'a block'), t);
            break;
          case 'redim': return this.parseReDim();
          case 'erase': return this.parseErase();
          case 'if': return this.parseIf();
          case 'select': return this.parseSelect();
          case 'for': return this.parseFor();
          case 'do': return this.parseDo();
          case 'while': return this.parseWhile();
          case 'with': return this.parseWith();
          case 'exit': return this.parseExit();
          case 'end': return this.parseEnd();
          case 'stop': this.next(); return this.node('Stop', t);
          case 'set': this.next(); return this.parseAssignment(true, t);
          case 'let': this.next(); return this.parseAssignment(false, t);
          case 'call': return this.parseCall();
          case 'on': return this.parseOn();
          case 'resume': return this.parseResume();
          case 'goto': return this.parseGoTo();
          case 'raiseevent': return this.parseRaiseEvent();
          case 'date': case 'string': case 'me': case 'mybase': break;
          case 'addressof': this.fail(NOT_SUPPORTED.addressof, t); break;
          default:
            if (MISPLACED[t.key]) return this.parseMisplaced();
            if (LATER_BLOCKS[t.key] || LATER_STATEMENTS[t.key]) return this.parseLater();
            this.fail('Expected a statement but found ' + describe(t), t);
        }
      }

      var after = this.peek(1);
      if (t.key === 'debug' && after.type === 'op' && after.value === '.') return this.parsePrint();
      if ((t.key === 'page' || t.key === 'control') && !this.ownProcs.has(t.key) && after.space &&
          after.type === 'name' && !after.keyword) {
        var third = this.peek(2);
        if (third.type === 'eol' || third.type === 'eof' || (third.type === 'name' && third.key === 'inherits')) {
          /* A Page or Control block anywhere but at module level: one error, and the block is skipped whole. */
          this.next();
          this.skipBlock(t.key);
          this.errors.push({ message: 'A ' + DESIGNERS[t.key] + ' block must be declared at module level, outside any procedure or block', line: t.line, column: t.column });
          this.skipLine();
          return this.node('Empty', t);
        }
      }
      if (!t.keyword) {
        var foreign = this.refuseForeign(0);
        if (foreign) return foreign;
        if (Object.prototype.hasOwnProperty.call(FILE_NAMES, t.key) && !this.ownProcs.has(t.key)) this.checkFileStatement(t, after);
        if (after.type === 'op' && after.value === ':' && this.atLineStart() && t.key !== 'doevents' && t.key !== 'randomize') {
          this.next();
          return this.node('Label', t, { name: t.value });
        }
        if (t.key === 'error' && this.isErrorStatement()) {
          this.next();
          return this.node('ErrorStatement', t, { value: this.parseExpression() });
        }
      }
      return this.parseAssignmentOrCall();
    }

    /**
     * Is "Error ..." here the Error statement (raise that error number)? Error is not a reserved
     * word: it is a variable when something is assigned to it or a member is taken from it, and
     * a call when the module defines a procedure of that name.
     */
    isErrorStatement() {
      if (this.ownProcs.has('error')) return false;
      var after = this.peek(1);
      if (after.type === 'eol' || after.type === 'eof') return false;
      if (after.type === 'name' && after.key === 'else') return false;
      if (after.type !== 'op') return true;
      if (after.value === '=' || after.value === '.' || after.value === ':' || after.value === ',') return false;
      if (after.value !== '(') return true;
      var depth = 0;
      for (var k = this.i + 1; k < this.tokens.length; k++) {
        var x = this.tokens[k];
        if (x.type === 'eol' || x.type === 'eof') break;
        if (x.type === 'op' && x.value === '(') depth++;
        if (x.type === 'op' && x.value === ')' && --depth === 0) {
          var y = this.tokens[k + 1];
          return !(y.type === 'op' && (y.value === '=' || y.value === '.'));
        }
      }
      return true;
    }

    /** Is the given word among the tokens from here to the end of the line? */
    lineHasWord(key) {
      for (var k = this.i; k < this.tokens.length; k++) {
        var x = this.tokens[k];
        if (x.type === 'eol' || x.type === 'eof') return false;
        if (x.type === 'name' && x.key === key) return true;
      }
      return false;
    }

    /** Is the given operator among the tokens from here to the end of the line? */
    lineHasOp(value) {
      for (var k = this.i; k < this.tokens.length; k++) {
        var x = this.tokens[k];
        if (x.type === 'eol' || x.type === 'eof') return false;
        if (x.type === 'op' && x.value === value) return true;
      }
      return false;
    }

    /**
     * VB.NET constructs that are not part of the language: Structure, Namespace, Imports, Try,
     * AddHandler, Shared and friends. None is a reserved word, so each is recognised by its shape at
     * the start of a statement, and not at all when the module defines a procedure of that name.
     * @returns a node when a whole block was refused and skipped; null when there is nothing to refuse
     */
    refuseForeign(ahead) {
      var t = this.peek(ahead);
      if (t.type !== 'name' || t.keyword || this.ownProcs.has(t.key)) return null;
      var after = this.peek(ahead + 1);
      var third = this.peek(ahead + 2);
      var named = after.type === 'name' && after.space && !after.keyword;
      var lineEnds = third.type === 'eol' || third.type === 'eof';
      var hit = false;
      switch (t.key) {
        case 'structure': case 'namespace':
          hit = named && (lineEnds || (third.type === 'op' && (third.value === '.' || third.value === '(')));
          break;
        case 'try':
          hit = after.type === 'eol' || after.type === 'eof';
          break;
        case 'imports':
          if (named && (lineEnds || (third.type === 'op' && (third.value === '.' || third.value === '=')))) this.fail(NOT_SUPPORTED.imports, t);
          return null;
        case 'addhandler': case 'removehandler':
          if (this.lineHasWord('addressof')) this.fail(NOT_SUPPORTED[t.key], t);
          return null;
        case 'shared': case 'shadows': case 'overloads': {
          if (!(after.type === 'name' && /^(sub|function|property|shared|shadows|overloads)$/.test(after.key))) return null;
          /* The procedure is skipped whole, so that its End line is no second error. */
          this.i += ahead + 1;
          while (this.peek().type === 'name' && /^(shared|shadows|overloads)$/.test(this.peek().key)) this.next();
          var opener = this.next();
          this.skipBlock(opener.key);
          this.errors.push({ message: NOT_SUPPORTED[t.key], line: t.line, column: t.column });
          this.skipLine();
          return this.node('Empty', t);
        }
        default:
          return null;
      }
      if (!hit) return null;
      this.i += ahead + 1;
      this.skipBlock(t.key);
      this.errors.push({ message: NOT_SUPPORTED[t.key], line: t.line, column: t.column });
      this.skipLine();
      return this.node('Empty', t);
    }

    /** A declaration in a place where it is not allowed: one error, and a block is skipped whole. */
    parseMisplaced() {
      var t = this.next();
      var closeWord = SKIPPED_BLOCKS[t.key];
      if (closeWord) {
        this.skipBlock(closeWord);
        this.errors.push({ message: MISPLACED[t.key], line: t.line, column: t.column });
        this.skipLine();
        return this.node('Empty', t);
      }
      if (t.key === 'protected' || t.key === 'automatable' || t.key === 'mustoverride' || t.key === 'overridable' || t.key === 'overrides') {
        /* A class member's modifier on a procedure of a module: the procedure is skipped whole, so that its End line is no second error. */
        var bodiless = t.key === 'mustoverride';
        for (;;) {
          var w = this.peek();
          if (w.type !== 'name' || !/^(public|private|protected|friend|automatable|mustoverride|overridable|overrides|default)$/.test(w.key)) break;
          if (w.key === 'mustoverride') bodiless = true;
          this.next();
        }
        var opener = this.peek();
        if (!bodiless && opener.type === 'name' && opener.keyword && (opener.key === 'sub' || opener.key === 'function' || opener.key === 'property')) {
          this.next();
          this.skipBlock(opener.key);
          this.errors.push({ message: MISPLACED[t.key], line: t.line, column: t.column });
          this.skipLine();
          return this.node('Empty', t);
        }
      }
      this.fail(MISPLACED[t.key], t);
      return null;
    }

    /** Open, Close, Print # and friends: refused by name when the statement has the shape of the file statement. */
    checkFileStatement(t, after) {
      var isOp = after.type === 'op';
      if (isOp && (after.value === '=' || after.value === '.')) return;
      var hash = isOp && after.value === '#';
      var operand = after.type === 'string' || after.type === 'number' || (after.type === 'name' && !after.keyword);
      var hit;
      switch (t.key) {
        case 'open': hit = operand; break;
        case 'close': hit = hash || after.type === 'number' || after.type === 'eol' || after.type === 'eof' || (isOp && after.value === ':'); break;
        case 'print':
          if (!hash) this.fail('Print is not supported; use Debug.Print', t);
          hit = true;
          break;
        case 'line': hit = after.type === 'name' && after.key === 'input'; break;
        default: hit = hash;
      }
      if (hit) this.fail(FILE_NAMES[t.key] + ' is not supported yet (file statements)', t);
    }

    /** A statement or block the engine does not have: one error, and a block is skipped whole. */
    parseLater() {
      var t = this.next();
      var block = LATER_BLOCKS[t.key];
      if (block) {
        this.skipBlock(t.key, t.key === 'type');
        this.errors.push({ message: block + (/ are$/.test(block) ? '' : ' is') + ' not supported yet', line: t.line, column: t.column });
        this.skipLine();
        return this.node('Empty', t);
      }
      this.unsupported(LATER_STATEMENTS[t.key], t);
      return null;
    }

    /** On Error GoTo label | On Error GoTo 0 | On Error Resume Next. */
    parseOn() {
      var t = this.next();
      if (!this.acceptWord('error')) this.unsupported('On ... GoTo / GoSub', t);
      if (this.acceptWord('resume')) {
        this.expectWord('next', 'Next');
        return this.node('OnError', t, { mode: 'next', label: null });
      }
      this.expectWord('goto', 'GoTo');
      var target = this.peek();
      if (target.type === 'number' && target.value === 0) {
        this.next();
        return this.node('OnError', t, { mode: 'off', label: null });
      }
      if (target.type === 'number' || (target.type === 'op' && target.value === '-')) {
        this.fail('On Error GoTo needs a label or 0 (line numbers and On Error GoTo -1 are not supported)', target);
      }
      var label = this.expectName('a label');
      return this.node('OnError', t, { mode: 'goto', label: label.value, labelLine: label.line, labelColumn: label.column });
    }

    /** Resume | Resume Next | Resume label. */
    parseResume() {
      var t = this.next();
      if (this.atStatementEnd()) return this.node('Resume', t, { mode: 'retry', label: null });
      if (this.acceptWord('next')) return this.node('Resume', t, { mode: 'next', label: null });
      var target = this.peek();
      if (target.type === 'number') {
        if (target.value !== 0) this.unsupported('Line numbers are', target);
        this.next();
        return this.node('Resume', t, { mode: 'retry', label: null });
      }
      var label = this.expectName('a label');
      return this.node('Resume', t, { mode: 'label', label: label.value, labelLine: label.line, labelColumn: label.column });
    }

    parseGoTo() {
      var t = this.next();
      var target = this.peek();
      if (target.type === 'number') this.unsupported('Line numbers are', target);
      var label = this.expectName('a label');
      return this.node('GoTo', t, { label: label.value, labelLine: label.line, labelColumn: label.column });
    }

    parseRaiseEvent() {
      var t = this.next();
      var nameToken = this.expectName('an event name');
      var args = this.isOp('(') ? this.parseArguments() : [];
      return this.node('RaiseEvent', t, { name: nameToken.value, nameLine: nameToken.line, nameColumn: nameToken.column, args: args });
    }

    /**
     * The variables of a Dim, Static, Public or Private line, or the fields of a class. Each may be
     * WithEvents (module level and fields only) and may be declared As New ClassName[(arguments)].
     */
    parseDim(scope, start) {
      var vars = [];
      for (;;) {
        var eventsToken = this.peek();
        var withEvents = this.acceptWord('withevents');
        var nameToken = this.expectName('a variable name');
        var v = this.node('Var', nameToken, {
          name: nameToken.value, type: T.VARIANT, typeRef: null, typed: false, dims: null,
          withEvents: withEvents, isNew: false, newArgs: null
        });
        if (this.acceptOp('(')) v.dims = this.parseBounds();
        if (this.acceptWord('as')) {
          if (this.isWord('new')) {
            var newToken = this.next();
            v.isNew = true;
            v.type = T.OBJECT;
            v.typeRef = this.parseTypeName('a class name');
            v.newArgs = this.isOp('(') ? this.parseArguments() : [];
            v.newLine = newToken.line;
            v.newColumn = newToken.column;
            if (v.dims) this.fail('An array cannot be declared As New', nameToken);
            if (scope === 'static') this.fail('A Static variable cannot be declared As New', nameToken);
          } else {
            var type = this.parseType();
            v.type = type.code;
            v.typeRef = type.ref;
          }
          v.typed = true;
        }
        if (withEvents) {
          if (this.inProc || scope === 'static') this.fail('WithEvents is only allowed at module level and for the fields of a class', eventsToken);
          if (v.dims) this.fail('A WithEvents variable cannot be an array', nameToken);
          if (v.isNew) this.fail('A WithEvents variable cannot be declared As New', nameToken);
          if (v.type !== T.OBJECT) this.fail('A WithEvents variable must be declared As a class, an interface, a host type or Object', nameToken);
        }
        if (this.isOp('=')) this.fail('A variable cannot be given a value where it is declared; assign it on its own line', this.peek());
        vars.push(v);
        if (!this.acceptOp(',')) break;
      }
      return this.node('Dim', start, { scope: scope, vars: vars });
    }

    /** After '(': the bounds of each dimension, [] for "()". Each is { lower: expression or null, upper: expression }. */
    parseBounds() {
      var dims = [];
      if (this.acceptOp(')')) return dims;
      for (;;) {
        var first = this.parseExpression();
        if (this.acceptWord('to')) dims.push({ lower: first, upper: this.parseExpression() });
        else dims.push({ lower: null, upper: first });
        if (this.acceptOp(')')) break;
        this.expectOp(',');
      }
      return dims;
    }

    parseConst(scope) {
      var start = this.next();
      var items = [];
      for (;;) {
        var nameToken = this.expectName('a constant name');
        var item = this.node('ConstItem', nameToken, { name: nameToken.value, type: T.VARIANT, typeRef: null, typed: false, value: null });
        if (this.acceptWord('as')) {
          var type = this.parseType();
          item.type = type.code;
          item.typeRef = type.ref;
          item.typed = true;
        }
        this.expectOp('=');
        item.value = this.parseExpression();
        items.push(item);
        if (!this.acceptOp(',')) break;
      }
      return this.node('Const', start, { scope: scope, items: items });
    }

    parseReDim() {
      var start = this.next();
      var preserve = this.acceptWord('preserve');
      var vars = [];
      for (;;) {
        var nameToken = this.expectName('an array name');
        var v = this.node('Var', nameToken, { name: nameToken.value, type: T.VARIANT, typeRef: null, typed: false, dims: null });
        if (this.isOp('.')) this.fail('ReDim works on array variables only, not on members of objects', this.peek());
        this.expectOp('(');
        v.dims = this.parseBounds();
        if (!v.dims.length) this.fail('ReDim needs the new bounds', nameToken);
        if (this.acceptWord('as')) {
          var type = this.parseType();
          v.type = type.code;
          v.typeRef = type.ref;
          v.typed = true;
        }
        vars.push(v);
        if (!this.acceptOp(',')) break;
      }
      return this.node('ReDim', start, { preserve: preserve, vars: vars });
    }

    parseErase() {
      var start = this.next();
      var names = [];
      for (;;) {
        var nameToken = this.expectName('an array name');
        names.push(this.node('Name', nameToken, { name: nameToken.value, args: null }));
        if (!this.acceptOp(',')) break;
      }
      return this.node('Erase', start, { targets: names });
    }

    parseIf() {
      var start = this.next();
      var condition = this.parseExpression();
      this.expectWord('then', 'Then');
      var node = this.node('If', start, { branches: [], otherwise: null });
      if (!this.atLineEnd()) {
        node.branches.push({ condition: condition, body: this.parseInline(), line: start.line, column: start.column });
        if (this.acceptWord('else')) node.otherwise = this.parseInline();
        return node;
      }
      node.branches.push({ condition: condition, body: this.parseBlock('if', start), line: start.line, column: start.column });
      for (;;) {
        var t = this.peek();
        if (this.isWord('elseif')) {
          this.next();
          if (node.otherwise) this.report('ElseIf cannot follow Else', t);
          var c = null;
          try {
            c = this.parseExpression();
            this.expectWord('then', 'Then');
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            this.errors.push({ message: e.message, line: e.line, column: e.column });
            this.skipLine();
          }
          var body = this.parseBlock('if', start);
          if (c) node.branches.push({ condition: c, body: body, line: t.line, column: t.column });
        } else if (this.isWord('else')) {
          this.next();
          if (node.otherwise) this.report('Else cannot follow Else', t);
          node.otherwise = this.parseBlock('if', start);
        } else {
          break;
        }
      }
      if (this.closes('if')) this.i += 2;
      return node;
    }

    /** The statements of a single-line If, up to Else or the end of the line. */
    parseInline() {
      var statements = [];
      for (;;) {
        if (this.atLineEnd() || this.isWord('else')) break;
        if (this.acceptOp(':')) continue;
        this.broken = false;
        statements.push(this.parseStatement());
        this.endStatement();
      }
      return statements;
    }

    parseSelect() {
      var start = this.next();
      this.expectWord('case', 'Case');
      var node = this.node('Select', start, { value: this.parseExpression(), cases: [], otherwise: null });
      if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
      this.blocks.push('select');
      try {
        for (;;) {
          this.skipSeparators();
          var t = this.peek();
          if (!this.isWord('case')) {
            if (this.closes('select')) break;
            var closer = this.closerAt();
            if (t.type === 'eof' || (closer && this.blocks.indexOf(closer.kind) >= 0) || this.procStartsHere()) break;
            this.report('Expected Case or End Select but found ' + describe(t), t);
            this.skipLine();
            continue;
          }
          this.next();
          var tests = null;
          try {
            if (this.acceptWord('else')) {
              if (node.otherwise) this.fail('Only one Case Else is allowed', t);
            } else {
              tests = this.parseCaseTests();
            }
            if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            this.errors.push({ message: e.message, line: e.line, column: e.column });
            this.skipLine();
            tests = [];
          }
          this.blocks.pop();
          var body = this.parseBlock('select', start);
          this.blocks.push('select');
          if (tests) node.cases.push({ tests: tests, body: body, line: t.line, column: t.column });
          else node.otherwise = body;
        }
      } finally {
        this.blocks.pop();
      }
      if (this.closes('select') && !this.isWord('case')) {
        this.i += 2;
      } else {
        this.report('Select Case without End Select', start);
        this.broken = true;
      }
      return node;
    }

    parseCaseTests() {
      var tests = [];
      for (;;) {
        var t = this.peek();
        if (this.acceptWord('is')) {
          var op = this.peek();
          if (op.type !== 'op' || !/^(=|<>|<|>|<=|>=)$/.test(op.value)) this.fail('Expected a comparison operator after Is', op);
          this.next();
          tests.push({ kind: 'is', op: op.value, value: this.parseExpression(BINARY['&']), line: t.line, column: t.column });
        } else {
          var first = this.parseExpression();
          if (this.acceptWord('to')) tests.push({ kind: 'range', lower: first, upper: this.parseExpression(), line: t.line, column: t.column });
          else tests.push({ kind: 'value', value: first, line: t.line, column: t.column });
        }
        if (!this.acceptOp(',')) break;
      }
      return tests;
    }

    parseFor() {
      var start = this.next();
      if (this.acceptWord('each')) {
        var item = this.parseLoopVariable();
        this.expectWord('in', 'In');
        var each = this.node('ForEach', start, { variable: item, collection: this.parseExpression(), body: null });
        if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
        each.body = this.parseBlock('for', start);
        this.finishFor(each, start);
        return each;
      }
      var variable = this.parseLoopVariable();
      this.expectOp('=');
      var node = this.node('For', start, { variable: variable, from: this.parseExpression(), to: null, step: null, body: null });
      this.expectWord('to', 'To');
      node.to = this.parseExpression();
      if (this.acceptWord('step')) node.step = this.parseExpression();
      if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
      node.body = this.parseBlock('for', start);
      this.finishFor(node, start);
      return node;
    }

    parseLoopVariable() {
      var t = this.expectName('a loop variable');
      if (this.isOp('(') || this.isOp('.')) this.fail('The loop variable must be a plain variable', t);
      return this.node('Name', t, { name: t.value, args: null });
    }

    finishFor(node, start) {
      var end = this.peek();
      node.endLine = end.line;
      node.endColumn = end.column;
      if (!this.closes('for')) return;
      this.next();
      if (!this.atStatementEnd()) {
        var t = this.expectName('the loop variable');
        if (t.key !== node.variable.name.toLowerCase()) this.fail('Next ' + t.value + ' does not match For ' + node.variable.name, t);
        if (this.isOp(',')) this.unsupported('Next with several variables', this.peek());
      }
    }

    parseDo() {
      var start = this.next();
      var node = this.node('Do', start, { pre: null, post: null, body: null });
      if (this.isWord('while') || this.isWord('until')) {
        node.pre = { until: this.next().key === 'until', condition: this.parseExpression() };
      }
      if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
      node.body = this.parseBlock('do', start);
      var end = this.peek();
      node.endLine = end.line;
      node.endColumn = end.column;
      if (this.closes('do')) {
        this.next();
        if (this.isWord('while') || this.isWord('until')) {
          var t = this.next();
          if (node.pre) this.fail('A loop cannot have a condition on both Do and Loop', t);
          node.post = { until: t.key === 'until', condition: this.parseExpression() };
        }
      }
      return node;
    }

    parseWhile() {
      var start = this.next();
      var node = this.node('While', start, { condition: this.parseExpression(), body: null });
      if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
      node.body = this.parseBlock('while', start);
      var end = this.peek();
      node.endLine = end.line;
      node.endColumn = end.column;
      if (this.closes('while')) this.next();
      return node;
    }

    parseWith() {
      var start = this.next();
      var node = this.node('With', start, { object: this.parseExpression(), body: null });
      if (!this.atStatementEnd()) this.fail('Expected end of statement but found ' + describe(this.peek()));
      node.body = this.parseBlock('with', start);
      if (this.closes('with')) this.i += 2;
      return node;
    }

    parseExit() {
      var start = this.next();
      var t = this.peek();
      if (t.type === 'name') {
        switch (t.key) {
          case 'for': case 'do': case 'sub': case 'function': case 'property':
            this.next();
            return this.node('Exit', start, { what: t.key });
        }
      }
      this.fail('Expected For, Do, Sub or Function after Exit', t);
      return null;
    }

    parseEnd() {
      var start = this.next();
      if (!this.atStatementEnd()) {
        var t = this.peek();
        if (t.type === 'name') {
          this.next();
          this.fail('End ' + t.value + ' without ' + t.value, start);
        }
        this.fail('Expected end of statement but found ' + describe(t), t);
      }
      return this.node('End', start);
    }

    parsePrint() {
      var start = this.next();
      this.expectOp('.');
      var method = this.peek();
      if (!this.acceptWord('print')) {
        this.fail('Debug.' + (method.type === 'name' ? method.value : '?') + ' is not supported; only Debug.Print is', method);
      }
      var items = [];
      var open = false;
      while (!this.atStatementEnd()) {
        if (this.acceptOp(';')) {
          open = true;
        } else if (this.acceptOp(',')) {
          items.push({ tab: true });
          open = true;
        } else {
          items.push({ value: this.parseExpression() });
          open = false;
        }
      }
      return this.node('Print', start, { items: items, open: open });
    }

    parseCall() {
      var start = this.next();
      var target = this.parsePostfix(this.parsePrimary());
      if (target.kind !== 'Name' && target.kind !== 'Member' && target.kind !== 'Index') this.fail('Expected a procedure call after Call', start);
      return this.node('CallStatement', start, { call: target, explicit: true });
    }

    parseAssignment(isSet, start) {
      var target = this.parsePostfix(this.parsePrimary());
      if (target.kind !== 'Name' && target.kind !== 'Member' && target.kind !== 'Index') this.fail('Expected a variable or property to assign to', start);
      this.expectOp('=');
      return this.node('Assign', start, { target: target, value: this.parseExpression(), isSet: isSet });
    }

    /**
     * A statement that starts with a name or a With member: an assignment, or a call with or
     * without arguments. In "Foo (a), b" the parentheses belong to the first argument, so a
     * parenthesised group is only taken as Foo's own argument list when what follows it says so.
     */
    parseAssignmentOrCall() {
      var start = this.peek();
      var target;
      if (start.type === 'op') {
        this.next();
        var member = this.peek();
        if (member.type !== 'name') this.fail('Expected a member name after \'.\'', member);
        this.next();
        target = this.node('Member', start, { object: null, name: member.value, args: null });
      } else {
        var isMe = start.keyword && (start.key === 'me' || start.key === 'mybase');
        if (start.keyword && !isMe && start.key !== 'date' && start.key !== 'string') this.fail('Expected a statement but found ' + describe(start), start);
        this.next();
        if (isMe) {
          var dot = this.peek();
          var follows = dot.type === 'op' && !dot.space && (dot.value === '.' || (dot.value === '(' && start.key === 'me'));
          if (!follows) this.fail('Expected \'.\' after ' + start.value, dot);
          target = this.node(start.key === 'me' ? 'Me' : 'MyBase', start);
        } else {
          target = this.node('Name', start, { name: start.value, args: null });
        }
      }
      var closedByParens = false;
      for (;;) {
        var t = this.peek();
        if (t.type !== 'op') break;
        if (t.value === '.' && !t.space) {
          this.next();
          var m = this.peek();
          if (m.type !== 'name') this.fail('Expected a member name after \'.\'', m);
          this.next();
          target = this.node('Member', t, { object: target, name: m.value, args: null });
          closedByParens = false;
        } else if (t.value === '(') {
          var mark = this.i;
          var errorCount = this.errors.length;
          var args;
          try {
            args = this.parseArguments();
          } catch (e) {
            if (!(e instanceof ParseFailure)) throw e;
            args = null;
          }
          var after = this.peek();
          var isPostfix = after.type === 'op' && ((after.value === '.' && !after.space) || after.value === '(' || after.value === '=');
          if (args && (isPostfix || this.atStatementEnd())) {
            target = this.attach(target, args, t);
            closedByParens = !isPostfix;
            if (closedByParens) break;
          } else {
            this.i = mark;
            this.errors.length = errorCount;
            break;
          }
        } else {
          break;
        }
      }
      if (this.isOp('=')) {
        this.next();
        return this.node('Assign', start, { target: target, value: this.parseExpression(), isSet: false });
      }
      if (closedByParens) {
        var last = target.args;
        if (last.length === 1 && last[0].value && !last[0].name) {
          last[0].value = this.node('Paren', last[0].value, { value: last[0].value });
        }
      } else if (!this.atStatementEnd()) {
        target = this.attach(target, this.parseBareArguments(), this.peek());
      }
      return this.node('CallStatement', start, { call: target, explicit: false });
    }

    attach(target, args, token) {
      if ((target.kind === 'Name' || target.kind === 'Member') && target.args === null) {
        target.args = args;
        return target;
      }
      return this.node('Index', token, { object: target, args: args });
    }

    /* ---- Arguments ---- */

    parseArgument() {
      var t = this.peek();
      if (t.type === 'name' && this.isOp(':=', 1)) {
        this.i += 2;
        return { name: t.value, value: this.parseExpression(), line: t.line, column: t.column };
      }
      if (this.isWord('byval')) this.next();
      return { name: null, value: this.parseExpression(), line: t.line, column: t.column };
    }

    /** "(a, , b, name:=c)"; an omitted argument has value null. */
    parseArguments() {
      var args = [];
      this.expectOp('(');
      if (this.acceptOp(')')) return args;
      for (;;) {
        var t = this.peek();
        if (this.isOp(',') || this.isOp(')')) args.push({ name: null, value: null, line: t.line, column: t.column });
        else args.push(this.parseArgument());
        if (this.acceptOp(')')) break;
        this.expectOp(',');
      }
      return args;
    }

    /** The arguments of a call statement written without parentheses. */
    parseBareArguments() {
      var args = [];
      for (;;) {
        var t = this.peek();
        if (this.isOp(',')) args.push({ name: null, value: null, line: t.line, column: t.column });
        else if (this.atStatementEnd()) {
          if (args.length) args.push({ name: null, value: null, line: t.line, column: t.column });
          break;
        } else args.push(this.parseArgument());
        if (!this.acceptOp(',')) break;
      }
      return args;
    }

    /* ---- Expressions ---- */

    parseExpression(minimum) {
      var min = minimum || 1;
      var left = this.parseUnary();
      for (;;) {
        var t = this.peek();
        var key = t.type === 'op' ? t.value : (t.type === 'name' && t.keyword ? t.key : null);
        var precedence = key === null ? undefined : BINARY[key];
        if (precedence === undefined || precedence < min) break;
        if (!Object.prototype.hasOwnProperty.call(BINARY, key)) break;
        this.next();
        var right = this.parseExpression(precedence + 1);
        left = this.node('Binary', t, { op: key, left: left, right: right });
      }
      return left;
    }

    parseUnary() {
      var t = this.peek();
      if (t.type === 'op' && (t.value === '-' || t.value === '+')) {
        this.next();
        var operand = this.parseExpression(NEGATE_OPERAND);
        if (t.value === '-' && operand.kind === 'Literal' && typeof operand.value === 'number') {
          return this.node('Literal', t, { value: -operand.value + 0 });
        }
        return this.node('Unary', t, { op: t.value, operand: operand });
      }
      if (t.type === 'name' && t.key === 'not') {
        this.next();
        return this.node('Unary', t, { op: 'not', operand: this.parseExpression(NOT_OPERAND) });
      }
      return this.parsePostfix(this.parsePrimary());
    }

    parsePrimary() {
      var t = this.peek();
      switch (t.type) {
        case 'number': case 'string':
          this.next();
          return this.node('Literal', t, { value: t.value });
        case 'date':
          this.next();
          return this.node('Literal', t, { value: new B.DateValue(t.value) });
        case 'op':
          if (t.value === '(') {
            this.next();
            var inner = this.parseExpression();
            this.expectOp(')');
            return this.node('Paren', t, { value: inner });
          }
          if (t.value === '.') {
            this.next();
            var m = this.peek();
            if (m.type !== 'name') this.fail('Expected a member name after \'.\'', m);
            this.next();
            return this.node('Member', t, { object: null, name: m.value, args: null });
          }
          break;
        case 'name':
          if (!t.keyword) {
            this.next();
            return this.node('Name', t, { name: t.value, args: null });
          }
          switch (t.key) {
            case 'true': this.next(); return this.node('Literal', t, { value: true });
            case 'false': this.next(); return this.node('Literal', t, { value: false });
            case 'nothing': this.next(); return this.node('Literal', t, { value: null });
            case 'empty': this.next(); return this.node('Literal', t, { value: undefined });
            case 'null': this.next(); return this.node('Literal', t, { value: B.Null });
            case 'date': case 'string':
              this.next();
              return this.node('Name', t, { name: t.value, args: null });
            case 'new': return this.parseNew();
            case 'me': this.next(); return this.node('Me', t);
            case 'mybase':
              this.next();
              if (!this.isOp('.')) this.fail('Expected \'.\' after MyBase', this.peek());
              return this.node('MyBase', t);
            case 'typeof': return this.parseTypeOf();
            case 'addressof': this.fail(NOT_SUPPORTED.addressof, t); break;
          }
          break;
      }
      this.fail('Expected an expression but found ' + describe(t), t);
      return null;
    }

    /** New ClassName or New ClassName(arguments). */
    parseNew() {
      var t = this.next();
      var ref = this.parseTypeName('a class name');
      var args = this.isOp('(') ? this.parseArguments() : [];
      return this.node('New', t, { typeRef: ref, args: args });
    }

    /** TypeOf object Is TypeName. */
    parseTypeOf() {
      var t = this.next();
      var value = this.parsePostfix(this.parsePrimary());
      this.expectWord('is', 'Is');
      var u = this.peek();
      var ref;
      if (u.type === 'name' && u.key === 'object') {
        this.next();
        ref = { name: 'Object', line: u.line, column: u.column };
      } else {
        ref = this.parseTypeName('the name of a class, an interface or a host type');
      }
      return this.node('TypeOf', t, { value: value, typeRef: ref });
    }

    parsePostfix(node) {
      for (;;) {
        var t = this.peek();
        if (t.type !== 'op') break;
        if (t.value === '(') {
          if (node.kind === 'Literal' || node.kind === 'Paren') break;
          node = this.attach(node, this.parseArguments(), t);
        } else if (t.value === '.') {
          if (node.kind === 'Literal') break;
          this.next();
          var m = this.peek();
          if (m.type !== 'name') this.fail('Expected a member name after \'.\'', m);
          this.next();
          node = this.node('Member', t, { object: node, name: m.value, args: null });
        } else if (t.value === '!') {
          this.fail('The \'!\' member operator is not supported', t);
        } else {
          break;
        }
      }
      return node;
    }
  }

  /**
   * Parses one module.
   * @returns {{ module: object, errors: Array }} errors are { message, line, column } in source order
   */
  function parse(source, name) {
    var lexed = B.lex(source);
    var parser = new Parser(lexed.tokens, name || 'Script');
    var module = parser.parseModule();
    var seen = new Set();
    var errors = lexed.errors.concat(parser.errors).filter(function (e) {
      var key = e.line + ':' + e.column + ':' + e.message;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    errors.sort(function (a, b) { return a.line - b.line || a.column - b.column; });
    return { module: module, errors: errors };
  }

  B.parse = parse;
})(typeof globalThis !== 'undefined' ? globalThis : this);
