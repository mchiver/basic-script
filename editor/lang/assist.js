/*
 * BasicScript: what an editor can tell about a program while it is being written.
 *
 *   var project = new BasicScript.Project(world);
 *   project.set('Main.bas', text);                     each file as it stands; lines end with "\n"
 *   project.complete('Main.bas', position)             what can come next
 *   project.signature('Main.bas', position)            the call the position is in
 *   project.hover('Main.bas', position)                what a name is
 *   project.definition('Main.bas', position)           where it is declared
 *   project.objects('Main.bas')                        its objects, with their events and procedures
 *   project.mistakes('Main.bas')                       what is wrong, as far as one file shows it
 *   project.setOptions({ tabs, width, indentCase })    how code is laid out; see OPTIONS
 *
 * "world" is what exists besides the scripts, as plain data. WebStarter's comes from
 * kernel.scripts.known(); this file knows nothing of WebStarter, of a screen or of an editor.
 *   designers   { Page: <type a Page block is based on>, Control: ... }
 *   types       [{ name, base, description, kind, open, isPage, facility, container, contains, placedIn, atMost, places,
 *                  group, icon, defaultEvent, defaultProperty, members }]
 *               kind is "control", "interface" or "space"; "open" means that an object of the type can
 *               have more members than these. contains and placedIn are null for "any". A space is
 *               what a global such as Storage holds; its name begins with "$".
 *   globals     [{ name, type, description }]
 *   a member    { name, kind, type, params: [{ name, type, optional, list }], readOnly, choices, description, group, editor, default }
 *               kind is "property", "method", "event" or "instance"
 *
 * Nothing is guessed: where a type is not known, there is no answer. How a text is taken
 * apart is in outline.js, and what the editor writes by itself in writing.js.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var isOp = B.outline.isOp;
  var keyOf = B.outline.keyOf;
  var isProcedure = B.outline.isProcedure;

  var VALUE_TYPES = ['Boolean', 'Byte', 'Currency', 'Date', 'Double', 'Integer', 'Long', 'Object', 'Single', 'String', 'Variant'];
  var VALUE_WORDS = ['True', 'False', 'Nothing', 'Null', 'Empty', 'Not', 'New', 'TypeOf'];
  var OPERATORS = ['And', 'Or', 'Then', 'Mod', 'Is', 'Like', 'To', 'Step', 'Xor', 'In'];
  var STATEMENTS = ['If', 'For', 'For Each', 'Do', 'While', 'Select Case', 'With', 'Dim', 'Static', 'Const', 'Set', 'Call', 'Exit Sub', 'Exit Function', 'Exit For', 'Exit Do',
    'On Error GoTo', 'On Error Resume Next', 'Resume', 'GoTo', 'ReDim', 'ReDim Preserve', 'Erase', 'RaiseEvent', 'Else', 'ElseIf', 'Case', 'Loop', 'Next'];
  var DECLARATIONS = ['Private Sub', 'Public Sub', 'Private Function', 'Public Function', 'Public Property Get', 'Public Property Let', 'Public Property Set', 'Private', 'Public', 'Dim', 'Const'];
  var IN_CLASS = ['Inherits', 'Implements', 'Event'];
  var IN_MODULE = ['Class', 'Interface', 'Enum', 'Option Explicit'];
  /** How code is laid out unless told otherwise: spaces, four to a step, and Case one step inside Select. */
  var OPTIONS = Object.freeze({ tabs: false, width: 4, indentCase: true });
  var ENDS = { class: 'Class', interface: 'Interface', enum: 'Enum', type: 'Type', sub: 'Sub', function: 'Function', property: 'Property', if: 'If', with: 'With', select: 'Select' };
  var CALLABLE = { sub: true, function: true, method: true, event: true, property: true };
  /** After these words a name is being made up, so there is nothing to offer. */
  var NAMING = /^(function|get|let|event|class|interface|enum|page|control|dim|const|static|redim|byval|byref|optional|paramarray|goto|withevents)$/;

  function lower(text) {
    return String(text).toLowerCase();
  }

  /* ---- Words about a symbol ---------------------------------------------- */

  var KIND_WORDS = { sub: 'Sub', function: 'Function', property: 'Property', event: 'Event', method: 'Method', constant: 'Const', class: 'Class', interface: 'Interface', enum: 'Enum', member: 'Const' };

  function shownType(symbol) {
    return symbol.type && symbol.type !== 'Variant' && symbol.type.charAt(0) !== '$' ? symbol.type : '';
  }

  function parameterText(p) {
    return (p.list ? 'ParamArray ' : p.optional ? 'Optional ' : '') + p.name + (p.type && p.type !== 'Variant' ? ' As ' + p.type : '');
  }

  /** "Function Left(text As String, length As Long) As String" */
  function titleOf(symbol) {
    if (symbol.kind === 'class' || symbol.kind === 'interface' || symbol.kind === 'enum') return (symbol.designer || KIND_WORDS[symbol.kind]) + ' ' + symbol.name;
    var type = shownType(symbol) ? ' As ' + symbol.type + (symbol.isArray ? '()' : '') : '';
    if (symbol.kind === 'constant') return 'Const ' + symbol.name + (symbol.value ? ' = ' + symbol.value : type);
    var withParameters = symbol.params && (symbol.params.length || symbol.kind === 'sub' || symbol.kind === 'function' || symbol.kind === 'method');
    return (KIND_WORDS[symbol.kind] ? KIND_WORDS[symbol.kind] + ' ' : '') + symbol.name +
      (withParameters ? '(' + symbol.params.map(parameterText).join(', ') + ')' : '') + type + (symbol.readOnly ? ' (read-only)' : '');
  }

  /** The few words beside a name in the list. */
  function detailOf(symbol) {
    if (symbol.kind === 'class' || symbol.kind === 'interface' || symbol.kind === 'enum' || symbol.kind === 'global') return '';
    if (symbol.params && symbol.params.length) return '(' + symbol.params.map(function (p) { return p.optional ? '[' + p.name + ']' : p.name; }).join(', ') + ')';
    return shownType(symbol);
  }

  /** The parameters of a procedure that handles an event. */
  function handlerParameters(event) {
    return (event.params || []).map(function (p) { return 'ByVal ' + p.name + (p.type && p.type !== 'Variant' ? ' As ' + p.type : ''); }).join(', ');
  }

  function describeCall(symbol, commas, from) {
    var last = symbol.params.length - 1;
    var active = commas <= last ? commas : (symbol.params[last].list ? last : -1);
    return { name: symbol.name, from: from, type: shownType(symbol), params: symbol.params.map(parameterText), active: active, description: symbol.description || '' };
  }

  /* ---- The project --------------------------------------------------------- */

  class Project {
    constructor(world, options) {
      this._files = new Map();       // name -> { name, text, outline }
      this.options = OPTIONS;
      if (options) this.setOptions(options);
      this.setWorld(world || null);
    }

    /**
     * How code is laid out: { tabs, width, indentCase }; what is not given stays as it was.
     * False if nothing changed.
     */
    setOptions(given) {
      var next = Object.assign({}, this.options, given);
      if (!(Number.isInteger(next.width) && next.width >= 1 && next.width <= 16)) throw new RangeError('The width of an indent must be a whole number from 1 to 16.');
      next.tabs = !!next.tabs;
      next.indentCase = !!next.indentCase;
      if (Object.keys(OPTIONS).every(function (key) { return next[key] === this.options[key]; }, this)) return false;
      this.options = Object.freeze(next);
      this._files.forEach(function (file) { file.outline = null; });
      this._forget();
      return true;
    }

    /** What exists besides the scripts. */
    setWorld(world) {
      this.world = world || { designers: {}, types: [], globals: [] };
      this._worldTypes = new Map();
      this.world.types.forEach(function (type) { this._worldTypes.set(lower(type.name), type); }, this);
      B.help.classes.forEach(function (type, key) {
        this._worldTypes.set(key, { name: type.name, kind: 'control', description: type.description, isBuiltIn: true, members: type.members });
      }, this);
      this._globals = new Map();
      [
        { name: 'Debug', type: 'DebugObject', description: 'Output for the author.' },
        { name: 'Err', type: 'ErrObject', description: 'The error that happened last.' }
      ].concat(this.world.globals).forEach(function (g) {
        this._globals.set(lower(g.name), { name: g.name, kind: 'global', type: g.type, description: g.description });
      }, this);
      this._forget();
    }

    /** Takes a file, or its new text. False if nothing changed. */
    set(name, text) {
      var file = this._files.get(name);
      if (file && file.text === text) return false;
      this._files.set(name, { name: name, text: text, outline: null });
      this._forget();
      return true;
    }

    remove(name) {
      if (this._files.delete(name)) this._forget();
    }

    names() {
      return Array.from(this._files.keys());
    }

    text(name) {
      return this._files.has(name) ? this._files.get(name).text : null;
    }

    outline(name) {
      var file = this._files.get(name);
      if (!file) return null;
      if (!file.outline) {
        var outline = file.outline = B.outline(file.text, this.options.width);
        outline.file = name;
        outline.blocks.concat(outline.root).forEach(function (block) {
          block.members.forEach(function (symbol) { symbol.file = name; });
          if (block.designer) block.symbol.designer = block.designer;
        });
      }
      return file.outline;
    }

    _forget() {
      this._shared = null;
      this._members = new Map();
    }

    /* ---- names and types ---- */

    /** What all files share: { names: key -> symbol, types: key -> { symbol, block } }. */
    _common() {
      if (this._shared) return this._shared;
      var shared = this._shared = { names: new Map(), types: new Map() };
      function share(symbol) {
        if (!shared.names.has(lower(symbol.name))) shared.names.set(lower(symbol.name), symbol);
      }
      this.names().forEach(function (name) {
        var outline = this.outline(name);
        outline.root.members.forEach(function (symbol) {
          if (symbol.kind === 'class' || symbol.kind === 'interface' || symbol.kind === 'enum') {
            var block = outline.blocks.find(function (b) { return b.symbol === symbol; });
            if (!shared.types.has(lower(symbol.name))) shared.types.set(lower(symbol.name), { symbol: symbol, block: block });
            if (symbol.kind === 'enum') {
              block.members.forEach(share);
              share(symbol);
            }
          } else if (symbol.access !== 'private') {
            share(symbol);
          }
        });
      }, this);
      return shared;
    }

    /**
     * The members of a type: { members: key -> symbol, open, known }. "open" means that an
     * object can have others too. Inherited members come first.
     */
    membersOf(typeName) {
      var key = lower(typeName || '');
      if (this._members.has(key)) return this._members.get(key);
      var result = { members: new Map(), open: true, known: false };
      this._members.set(key, result);         // also stops a class that is based on itself
      var own = this._common().types.get(key);
      var world = this._worldTypes.get(key);
      if (own) {
        var base = own.block.base || this.world.designers[own.block.designer];
        var from = base ? this.membersOf(base) : { members: new Map(), open: false, known: true };
        from.members.forEach(function (symbol, k) { result.members.set(k, symbol); });
        own.block.members.forEach(function (symbol) { result.members.set(lower(symbol.name), symbol); });
        result.known = from.known;
        // Controls can be added to a page in code; they become members of it.
        result.open = from.open || !!own.block.designer;
      } else if (world) {
        world.members.forEach(function (m) {
          result.members.set(lower(m.name), Object.assign({ owner: world.name.charAt(0) === '$' ? '' : world.name }, m));
        });
        result.known = true;
        result.open = !!world.open || world.kind === 'interface';
      }
      return result;
    }

    /**
     * A property line that gives a property with choices a text that is none of them: added to
     * "found", the mistakes of the file. Only a text written out can be told; anything else is left.
     */
    _wrongChoice(property, tokens, found) {
      var choices = property.choices || [];
      if (!choices.length || tokens.length !== 3 || tokens[2].type !== 'string') return;
      var given = lower(tokens[2].value);
      var isOne = choices.some(function (choice) { return lower(choice) === given; });
      if (isOne) return;
      found.push({ from: tokens[2].start, to: tokens[2].end, line: tokens[2].line, message: property.name + ' must be one of ' + choices.join(', ') + '.' });
    }

    /** Whether some type is based on this one, so that a variable of it can hold an object with more members. */
    _hasHeirs(typeName) {
      var key = lower(typeName);
      return this.world.types.some(function (type) { return type.base && lower(type.base) === key; }) ||
        Array.from(this._common().types.values()).some(function (type) { return lower(type.block.base || '') === key; });
    }

    /** A type as a symbol, or null if there is none of that name that scripts can name. */
    typeSymbol(name) {
      var own = this._common().types.get(lower(name));
      if (own) return own.symbol;
      var world = this._worldTypes.get(lower(name));
      if (!world || world.kind === 'space' || world.name === 'DebugObject') return null;
      return { name: world.name, kind: world.kind === 'interface' ? 'interface' : 'class', type: world.name, description: world.description };
    }

    /** The type from outside the scripts that a type is or builds on, or null. */
    worldBase(name) {
      var seen = new Set();
      while (name && !seen.has(lower(name))) {
        seen.add(lower(name));
        var own = this._common().types.get(lower(name));
        if (!own) return this._worldTypes.get(lower(name)) || null;
        name = own.block.base || this.world.designers[own.block.designer];
      }
      return null;
    }

    _classAt(outline, line) {
      for (var block = outline.blockAt(line, true); block; block = block.parent) if (block.kind === 'class') return block;
      return null;
    }

    _procedureAt(outline, line, orOpens) {
      for (var block = outline.blockAt(line, orOpens); block; block = block.parent) if (isProcedure(block)) return block;
      return null;
    }

    /** What a name means at a line, or null. */
    _resolve(outline, line, name) {
      var key = lower(name);
      var named = function (m) { return lower(m.name) === key; };
      var procedure = this._procedureAt(outline, line, true);
      var type = this._classAt(outline, line);
      if (key === 'me' || key === 'mybase') {
        if (!type) return null;
        var base = type.base || this.world.designers[type.designer] || '';
        return { name: key === 'me' ? 'Me' : 'MyBase', kind: 'variable', type: key === 'me' ? type.name : base, description: '' };
      }
      var found = (procedure && procedure.members.find(named)) ||
        (type && this.membersOf(type.name).members.get(key)) ||
        outline.root.members.find(function (m) { return named(m) && !/^(class|interface)$/.test(m.kind); }) ||
        this._common().names.get(key) || this._globals.get(key) || B.help.functions.get(key);
      if (found) return found;
      var constant = B.builtins.constants.get(key);
      if (constant) return { name: constant.name, kind: 'constant', type: '', value: typeof constant.value === 'number' ? String(constant.value) : '', description: '' };
      return this.typeSymbol(name);
    }

    /** The symbol that the name at tokens[i] stands for, or null. "line" is where it is. */
    _symbolAt(outline, tokens, i, line) {
      var token = tokens[i];
      if (!token || token.type !== 'name') return null;
      if (isOp(tokens[i - 1], '.')) {
        var owner = this._ownerOf(outline, tokens, i - 1, line);
        return owner ? this.membersOf(owner).members.get(token.key) || null : null;
      }
      var before = keyOf(tokens[i - 1]);
      if (/^(as|new|inherits|implements)$/.test(before)) return this.typeSymbol(token.value);
      if (before === 'is') return this.typeSymbol(token.value) || this._resolve(outline, line, token.value);
      return this._resolve(outline, line, token.value);
    }

    /** The type of what stands before the dot at tokens[dot], or "". */
    _ownerOf(outline, tokens, dot, line) {
      var last = tokens[dot - 1];
      var isObject = last && !tokens[dot].space && (isOp(last, ')') || (last.type === 'name' && (!last.keyword || last.key === 'me' || last.key === 'mybase' || isOp(tokens[dot - 2], '.'))));
      return isObject ? this._typeBefore(outline, tokens, dot, line) : this._withType(outline, line);
    }

    /** The type of the expression that ends before tokens[end], or "". */
    _typeBefore(outline, tokens, end, line) {
      var i = end - 1;
      var called = isOp(tokens[i], ')');
      if (called) {
        for (var depth = 0; i >= 0; i--) {
          if (isOp(tokens[i], ')')) depth++;
          if (isOp(tokens[i], '(') && --depth === 0) break;
        }
        i--;
      }
      if (!tokens[i] || tokens[i].type !== 'name') return '';
      if (keyOf(tokens[i - 1]) === 'new') return tokens[i].value;
      var symbol = this._symbolAt(outline, tokens, i, line);
      if (!symbol || symbol.kind === 'class' || symbol.kind === 'interface') return '';
      if (symbol.kind === 'enum') return symbol.name;
      if (symbol.isArray) return called ? symbol.type : '';
      // x(1) on a variable is its default member, whose type is not known.
      if (called && !(symbol.params && CALLABLE[symbol.kind])) return '';
      return symbol.type || '';
    }

    /** The type of the object of the innermost With around a line, or "". */
    _withType(outline, line) {
      for (var block = outline.blockAt(line); block && !isProcedure(block); block = block.parent) {
        if (block.kind === 'with') return this._typeBefore(outline, block.expression, block.expression.length, block.line);
      }
      return '';
    }

    /* ---- where a position is ---- */

    /**
     * { outline, line, before, word, text, comment }: the tokens of the statement that end before
     * the position, the name or number it touches, the string it is in, and whether it is in a comment.
     */
    _place(name, position) {
      var outline = this.outline(name);
      if (!outline) return null;
      var place = { outline: outline, line: outline.lineAt(position), before: [], word: null, text: null };
      place.comment = outline.comments.some(function (c) { return c.start < position && position <= c.end; });
      var tokens = outline.tokens;
      for (var i = 0; i < tokens.length && tokens[i].start < position; i++) {
        var token = tokens[i];
        if (token.type === 'eol') place.before = [];
        else if (token.type === 'string' && (token.end > position || !/^"[^]*"$/.test(outline.text.slice(token.start, token.end)) || token.end === token.start + 1)) place.text = token;
        else if ((token.type === 'name' || token.type === 'number') && token.end >= position) place.word = token;
        else place.before.push(token);
      }
      for (var j = place.before.length - 1; j >= 0; j--) {
        if (isOp(place.before[j], ':') || /^(then|else)$/.test(keyOf(place.before[j]))) {
          place.before = place.before.slice(j + 1);
          break;
        }
      }
      return place;
    }

    /** The Page, Control or child block that a line gives properties to, or null. */
    _designAt(outline, line) {
      var block = outline.blockAt(line);
      return block.kind === 'child' || (block.kind === 'class' && block.designer) ? block : null;
    }

    /* ---- what can come next ---- */

    /**
     * { from, to, items: [{ label, kind, detail, insert, symbol }] }, or null where there is
     * nothing to say. from and to are the part of the text that a choice replaces.
     */
    complete(name, position) {
      var place = this._place(name, position);
      if (!place || place.comment || (place.word && place.word.type !== 'name')) return null;
      var items = new Map();
      var list = {
        add: function (label, kind, symbol, insert) {
          if (!items.has(lower(label))) items.set(lower(label), { label: label, kind: kind, detail: symbol ? detailOf(symbol) : '', insert: insert || label, symbol: symbol || null });
        },
        symbol: function (symbol) {
          // Procedures that handle events are not called by name.
          if (!(symbol.kind === 'sub' && symbol.name.indexOf('_') >= 0)) list.add(symbol.name, symbol.kind, symbol);
        },
        words: function (words) {
          words.forEach(function (word) { list.add(word, 'keyword'); });
        }
      };
      this._offer(place, list, items);
      var from = (place.text || place.word || { start: position }).start;
      return items.size ? { from: from, to: position, items: Array.from(items.values()) } : null;
    }

    /** Fills the list for a place: the first rule that fits decides. */
    _offer(place, list, items) {
      var outline = place.outline;
      var line = place.line;
      var tokens = place.before;
      var last = tokens[tokens.length - 1];
      var previous = keyOf(last);
      var design = this._designAt(outline, line);
      var block = outline.blockAt(line);
      var procedure = this._procedureAt(outline, line);

      if (isOp(last, '=')) {
        var target = design
          ? (tokens.length === 2 ? this.membersOf(design.kind === 'child' ? design.type : design.name).members.get(tokens[0].key) : null)
          : this._symbolAt(outline, tokens, tokens.length - 2, line);
        this._valuesOf(target).forEach(function (value) {
          if (!place.text || value.charAt(0) === '"') list.add(value, 'value');
        });
        if (place.text || design) return;
      }
      if (place.text) return;
      if (isOp(last, '.')) return this._offerMembers(place, list);
      if (/^(as|new|inherits|implements)$/.test(previous)) return this._offerTypes(previous, list);
      if (previous === 'end') {
        if (block.kind === 'child' || block.designer) list.words([block.designer || block.type]);
        else if (ENDS[block.kind]) list.words([ENDS[block.kind]]);
        return;
      }
      if (previous === 'exit') return list.words(['Sub', 'Function', 'Property', 'For', 'Do']);
      if (previous === 'property') return list.words(['Get', 'Let', 'Set']);
      if (previous === 'sub') {
        return this._missingHandlers(outline, line).forEach(function (h) { list.add(h.name, 'event', h.event, h.name + '(' + h.parameters + ')'); });
      }
      if (NAMING.test(previous) && !(previous === 'let' && tokens.length === 1)) return;
      if (!procedure && /^(public|private)$/.test(previous)) {
        return list.words(['Sub', 'Function', 'Property Get', 'Property Let', 'Property Set', 'Const', 'WithEvents', 'Event', 'Class']);
      }
      if (last && last.type === 'name' && !last.keyword && !design && /^(dim|static|private|public|const)$/.test(keyOf(tokens[0])) && !isOp(tokens[tokens.length - 2], '=')) {
        return list.words(['As']);
      }
      if (block.kind === 'enum' || (block.kind === 'interface' && tokens.length)) return;
      if (design) return tokens.length ? undefined : this._offerDesign(design, list);
      if (!procedure && !tokens.length) {
        list.words(DECLARATIONS.concat(block.kind === 'module' ? IN_MODULE.concat(Object.keys(this.world.designers)) : IN_CLASS.concat('End ' + ENDS[block.kind])));
        if (block.kind !== 'module') return;
      }
      // After a value comes an operator, not another name.
      var isValue = last && (last.type === 'number' || last.type === 'string' || last.type === 'date' || isOp(last, ')') || (last.type === 'name' && !last.keyword));
      var isCall = tokens.length === 1 || isOp(tokens[tokens.length - 2], '.') || previous === 'call';
      if (isValue && !(last.type === 'name' && isCall)) return list.words(OPERATORS);
      this._offerNames(place, procedure, block, list);
    }

    _offerMembers(place, list) {
      var owner = this._ownerOf(place.outline, place.before, place.before.length - 1, place.line);
      if (!owner) return;
      var here = this._classAt(place.outline, place.line);
      var isOwn = here && lower(here.name) === lower(owner);
      this.membersOf(owner).members.forEach(function (symbol) {
        if (symbol.kind !== 'event' && (isOwn || symbol.access !== 'private')) list.symbol(symbol);
      });
    }

    _offerTypes(after, list) {
      this._common().types.forEach(function (type) { list.symbol(type.symbol); });
      if (after === 'as') list.words(VALUE_TYPES.concat('New'));
      this._worldTypes.forEach(function (type) {
        var fits = after === 'new' ? type.isBuiltIn && !/^(DebugObject|ErrObject)$/.test(type.name)
          : after === 'inherits' ? type.kind === 'control' && !type.isBuiltIn
          : type.name !== 'ErrObject';
        var symbol = fits && this.typeSymbol(type.name);
        if (symbol) list.symbol(symbol);
      }, this);
    }

    /** A line of a Page, Control or child block: its properties, and the controls it can hold. */
    _offerDesign(design, list) {
      var base = design.kind === 'child' ? design.type : design.base || this.world.designers[design.designer];
      this.membersOf(base).members.forEach(function (symbol) {
        var canBeSet = (symbol.kind === 'property' && !symbol.readOnly) || (symbol.kind === 'variable' && symbol.access !== 'private');
        if (canBeSet) list.add(symbol.name, 'property', symbol, symbol.name + ' = ');
      });
      this.typesFor(base).forEach(list.symbol);
      list.words(['End ' + (design.kind === 'child' ? design.type : design.designer)]);
      if (design.kind === 'class') list.words(DECLARATIONS.concat(IN_CLASS));
    }

    /** Everything that can be named at a place. */
    _offerNames(place, procedure, block, list) {
      var atStart = !place.before.length;
      var type = this._classAt(place.outline, place.line);
      if (procedure) procedure.members.forEach(list.symbol);
      if (type) {
        type.members.forEach(function (symbol) { if (symbol.kind !== 'event') list.symbol(symbol); });
        list.words(['Me']);
      }
      place.outline.root.members.forEach(function (symbol) { if (!/^(class|interface)$/.test(symbol.kind)) list.symbol(symbol); });
      this._common().names.forEach(list.symbol);
      this._globals.forEach(list.symbol);
      if (atStart && procedure) list.words((ENDS[block.kind] ? ['End ' + ENDS[block.kind]] : []).concat('End ' + ENDS[procedure.kind], STATEMENTS));
      if (!atStart) list.words(VALUE_WORDS);
      B.help.functions.forEach(list.symbol);
      if (!atStart) B.builtins.constants.forEach(function (constant) { list.symbol(this._resolve(place.outline, place.line, constant.name)); }, this);
    }

    /** A Page, Control or class that the scripts declare: { symbol, block }, or null. */
    ownType(name) {
      return this._common().types.get(lower(name || '')) || null;
    }

    /** What a property or variable can be set to, as it is written in the text; [] if that is open. */
    _valuesOf(symbol) {
      if (!symbol) return [];
      if (symbol.choices && symbol.choices.length) {
        return symbol.choices.map(function (choice) { return typeof choice === 'string' ? '"' + choice.replace(/"/g, '""') + '"' : String(choice); });
      }
      if (lower(symbol.type || '') === 'boolean') return ['True', 'False'];
      var type = symbol.type && this._common().types.get(lower(symbol.type));
      return type && type.block.kind === 'enum' ? type.block.members.map(function (m) { return m.name; }) : [];
    }

    /** The control types that a control of the given type can hold, as symbols. */
    typesFor(holderName) {
      var types = this._worldTypes;
      var holder = this.worldBase(holderName);
      if (!holder || (!holder.container && !(holder.contains || []).length)) return [];
      function isOneOf(type, names) {
        for (; type; type = type.base ? types.get(lower(type.base)) : null) {
          if (names.some(function (name) { return lower(name) === lower(type.name); })) return true;
        }
        return false;
      }
      function fits(type) {
        return type && type.kind === 'control' && !type.isBuiltIn && !type.isPage &&
          (!holder.contains || isOneOf(type, holder.contains)) && (!type.placedIn || isOneOf(holder, type.placedIn));
      }
      var own = Array.from(this._common().types.values()).filter(function (type) { return type.block.designer === 'Control' && fits(this.worldBase(type.symbol.name)); }, this);
      return this.world.types.filter(fits).map(function (type) { return this.typeSymbol(type.name); }, this).concat(own.map(function (type) { return type.symbol; }));
    }

    /* ---- the call a position is in ---- */

    /** { name, from, type, params: [text], active, description }, or null. "from" is where the call begins, "active" the argument at the position, or -1. */
    signature(name, position) {
      var place = this._place(name, position);
      if (!place || place.comment) return null;
      var outline = place.outline;
      var tokens = place.before.concat(place.word || [], place.text || []);
      var open = [];
      tokens.forEach(function (token, i) {
        if (isOp(token, '(')) open.push({ at: i, commas: 0 });
        else if (isOp(token, ')')) open.pop();
        else if (isOp(token, ',') && open.length) open[open.length - 1].commas++;
      });
      for (var k = open.length - 1; k >= 0; k--) {
        var found = this._callee(outline, tokens, open[k].at - 1, place.line);
        if (found) return describeCall(found, open[k].commas, tokens[open[k].at - 1].start);
      }
      // "MsgBox prompt, buttons": a call without brackets begins the statement.
      var depth = 0;
      var i = keyOf(tokens[0]) === 'call' ? 1 : 0;
      for (; i < tokens.length; i++) {
        if (isOp(tokens[i], '(')) depth++;
        if (isOp(tokens[i], ')')) depth--;
        if (depth === 0 && tokens[i].type === 'name' && !isOp(tokens[i + 1], '.') && !isOp(tokens[i + 1], '(')) break;
      }
      var callee = tokens[i] && position > tokens[i].end && !isOp(tokens[i + 1], '=') && this._callee(outline, tokens, i, place.line);
      if (!callee || callee.kind === 'property') return null;
      var commas = 0;
      tokens.slice(i + 1).forEach(function (token) {
        if (isOp(token, '(')) depth++;
        if (isOp(token, ')')) depth--;
        if (depth === 0 && isOp(token, ',')) commas++;
      });
      return describeCall(callee, commas, tokens[i].start);
    }

    /** What tokens[i] calls, if it takes arguments, or null. */
    _callee(outline, tokens, i, line) {
      if (!tokens[i] || tokens[i].type !== 'name') return null;
      // Where a procedure is declared, it is not called.
      if (tokens.slice(0, i).some(function (t, at) { return /^(sub|function|property|event)$/.test(keyOf(t)) && keyOf(tokens[at - 1]) !== 'exit'; })) return null;
      var symbol = this._symbolAt(outline, tokens, i, line);
      return symbol && CALLABLE[symbol.kind] && symbol.kind !== 'event' && symbol.params && symbol.params.length ? symbol : null;
    }

    /* ---- looking at a name ---- */

    /** The name at a position and what it means: { token, symbol }, or null. */
    _named(name, position) {
      var outline = this.outline(name);
      if (!outline) return null;
      var line = outline.lineAt(position);
      for (var s = 0; s < outline.statements.length; s++) {
        var statement = outline.statements[s];
        if (line < statement.line || line > statement.lastLine) continue;
        for (var i = 0; i < statement.tokens.length; i++) {
          var token = statement.tokens[i];
          if (token.type !== 'name' || position < token.start || position > token.start + token.value.length) continue;
          var symbol = this.meaning(outline, statement, i);
          if (symbol) return { token: token, symbol: symbol };
        }
      }
      return null;
    }

    /** What a name in a statement means: a symbol, or null. It takes the lines of Page and Control blocks into account. */
    meaning(outline, statement, i) {
      var tokens = statement.tokens;
      var token = tokens[i];
      var block = statement.block;
      var isDesign = block.kind === 'child' || !!block.designer;
      if (isDesign && i === 0 && isOp(tokens[1], '=')) return this.membersOf(block.kind === 'child' ? block.type : block.name).members.get(token.key) || null;
      if (token.keyword && !isOp(tokens[i - 1], '.') && !/^(me|mybase|date|string)$/.test(token.key)) return null;
      if (/^(date|string)$/.test(token.key) && !isOp(tokens[i - 1], '.')) return keyOf(tokens[i - 1]) === 'as' ? null : B.help.functions.get(token.key);
      if (isDesign && tokens.length === 2 && i === 0) return this.typeSymbol(token.value);
      if (keyOf(tokens[0]) === 'end' || isOp(tokens[i + 1], ':=')) return null;
      // The parameters of an event, or of a member of an interface, are only words.
      var isOnlyNamed = block.kind === 'interface' || /^(event|(public|private) event)$/.test(tokens.slice(0, /^(public|private)$/.test(keyOf(tokens[0])) ? 2 : 1).map(keyOf).join(' '));
      if (isOnlyNamed && keyOf(tokens[i - 1]) !== 'as') return null;
      // Where it is declared, it is what is declared there.
      for (var b = outline.blockAt(token.line, true); b; b = b.parent) {
        var own = b.members.find(function (m) { return m.start === token.start; });
        if (own) return own;
      }
      return this._symbolAt(outline, tokens, i, token.line);
    }

    /** { from, to, title, description }, or null. */
    hover(name, position) {
      var found = this._named(name, position);
      if (!found) return null;
      var event = found.symbol.kind === 'sub' && !found.symbol.description ? this._handled(found.symbol) : null;
      return {
        from: found.token.start, to: found.token.start + found.token.value.length,
        title: titleOf(found.symbol) + (found.symbol.owner ? '  (' + found.symbol.owner + ')' : ''),
        description: found.symbol.description || (event && event.description) || ''
      };
    }

    /** The event that a procedure named object_Event handles, or null. */
    _handled(symbol) {
      var cut = symbol.name.lastIndexOf('_');
      if (cut < 0 || !symbol.file || !symbol.block || symbol.block.kind !== 'class') return null;
      var prefix = symbol.name.slice(0, cut);
      var isSelf = lower(prefix) === lower(symbol.block.designer || '');
      var object = isSelf ? { type: symbol.block.name } : this._resolve(this.outline(symbol.file), symbol.line, prefix);
      var event = object && object.type && this.membersOf(object.type).members.get(lower(symbol.name.slice(cut + 1)));
      return event && event.kind === 'event' ? event : null;
    }

    /** Where a name is declared: { file, position, line }, or null if that is not in a script. */
    definition(name, position) {
      var found = this._named(name, position);
      return found && found.symbol.file ? { file: found.symbol.file, position: found.symbol.start, line: found.symbol.line } : null;
    }

    /* ---- objects and their events ---- */

    /**
     * The objects of a file, in order: [{ name, label, block, prefix, items: [{ name, line, parameters, event }] }].
     * An item is an event or a procedure; line is 0 for an event that has no procedure yet.
     * block is the Page, Control or class the object is in, and a handler is called prefix_Event.
     */
    objects(name) {
      var self = this;
      var outline = this.outline(name);
      if (!outline) return [];
      function procedures(block, handlers) {
        return block.members.filter(function (m) { return isProcedure(m) && !handlers.has(m); }).map(function (m) { return { name: m.name, line: m.line, parameters: '', event: null }; });
      }
      var result = [];
      var classes = outline.blocks.filter(function (b) { return b.kind === 'class'; });
      var general = procedures(outline.root, new Set());
      if (general.length || !classes.length) result.push({ name: '', label: '(General)', block: '', prefix: '', items: general });
      classes.forEach(function (block) {
        var handlers = new Set();
        function events(prefix, type) {
          return Array.from(self.membersOf(type).members.values()).filter(function (s) { return s.kind === 'event'; }).map(function (event) {
            var wanted = lower(prefix + '_' + event.name);
            var handler = block.members.find(function (m) { return m.kind === 'sub' && lower(m.name) === wanted; });
            if (handler) handlers.add(handler);
            return { name: event.name, line: handler ? handler.line : 0, parameters: handlerParameters(event), event: event };
          });
        }
        var inner = block.members.filter(function (m) { return m.kind === 'control' || m.withEvents; }).map(function (m) {
          return { name: m.name, label: m.name, block: block.name, prefix: m.name, items: events(m.name, m.type) };
        });
        var own = block.designer ? events(block.designer, block.base || self.world.designers[block.designer] || '') : [];
        result.push({ name: block.name, label: block.name, block: block.name, prefix: block.designer || '', items: own.concat(procedures(block, handlers)) });
        result = result.concat(inner);
      });
      return result;
    }

    /** The event procedures that the class at a line could still have: [{ name, parameters, event }]. */
    _missingHandlers(outline, line) {
      var block = this._classAt(outline, line);
      var found = [];
      this.objects(outline.file).forEach(function (object) {
        if (!block || object.block !== block.name || !object.prefix) return;
        object.items.forEach(function (item) {
          if (item.event && !item.line) found.push({ name: object.prefix + '_' + item.name, parameters: item.parameters, event: item.event });
        });
      });
      return found;
    }

    /* ---- what is wrong ---- */

    /**
     * [{ from, to, line, message }] in the order of the text: what the engine finds in this file
     * alone, and members that do not exist where the type of the object is certain.
     */
    mistakes(name) {
      var outline = this.outline(name);
      if (!outline) return [];
      var errors = B.parse(outline.text, name).errors;
      if (!errors.length && B.compile) {
        try {
          B.compile(outline.text, { name: name });
        } catch (error) {
          errors = error.errors || [error];
        }
      }
      var found = errors.map(function (e) { return this.locate(name, e); }, this);
      this._unknownMembers(outline, found);
      return found.sort(function (a, b) { return a.from - b.from; });
    }

    /** An error of the engine, { line, column, message }, as a part of the text: the word it names, or the line. */
    locate(name, error) {
      var outline = this.outline(name);
      var line = Math.max(1, Math.min(error.line || 1, outline.lineStarts.length));
      var start = outline.lineStarts[line - 1];
      var end = line < outline.lineStarts.length ? outline.lineStarts[line] - 1 : outline.text.length;
      var at = error.column ? start + error.column - 1 : -1;
      var token = outline.tokens.find(function (t) { return t.start === at && t.type !== 'eol' && t.type !== 'eof'; });
      var from = token ? at : start + /^\s*/.exec(outline.text.slice(start, end))[0].length;
      return { from: from, to: token ? token.end : end, line: line, message: error.message };
    }

    _unknownMembers(outline, found) {
      if (!this.world.types.length) return;
      outline.statements.forEach(function (statement) {
        var tokens = statement.tokens;
        var complain = function (token, type) {
          if (found.some(function (f) { return f.from === token.start; })) return;
          found.push({ from: token.start, to: token.start + token.value.length, line: token.line, message: (this.typeSymbol(type) || { name: type }).name + ' has no member "' + token.value + '".' });
        }.bind(this);
        // A property line of a Page or Control block, or of a control in one: the property must exist, and its value fit.
        var block = statement.block;
        var isChild = block.kind === 'child';
        var isDesign = isChild || (block.kind === 'class' && !!block.designer);
        if (isDesign && tokens[0].type === 'name' && isOp(tokens[1], '=')) {
          var designed = isChild ? block.type : block.name;
          var design = this.membersOf(designed);
          var property = design.members.get(tokens[0].key);
          if (design.known && !property) complain(tokens[0], designed);
          if (design.known && property) this._wrongChoice(property, tokens, found);
        }
        if (isChild && isOp(tokens[1], '=')) return;
        for (var i = 1; i < tokens.length; i++) {
          if (tokens[i].type !== 'name' || !isOp(tokens[i - 1], '.')) continue;
          var owner = this._ownerOf(outline, tokens, i - 1, tokens[i].line);
          var of = owner && this.membersOf(owner);
          if (!of || !of.known || of.open || of.members.has(tokens[i].key)) continue;
          // A control written in the text is exactly of its type. A variable can hold something built on it.
          var object = this._symbolAt(outline, tokens, i - 2, tokens[i].line);
          if (this._hasHeirs(owner) && !(object && object.kind === 'control')) continue;
          complain(tokens[i], owner);
        }
      }, this);
    }
  }

  B.Project = Project;
  B.Project.titleOf = titleOf;
  B.Project.ENDS = ENDS;
  B.Project.OPTIONS = OPTIONS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
