/*
 * BasicScript: Page and Control blocks as a form designer needs them: what is declared in
 * one, and which lines have to change for what its user does. It knows nothing of a screen.
 *
 *   BasicScript.design.forms(project, file)         the forms of a file: [{ name, kind, line, lastLine }]
 *   BasicScript.design.read(project, file, name)    a form as it is written; see below
 *   BasicScript.design.offers(project, name)        the control types that can be put on a form, as symbols
 *   BasicScript.design.fits(project, name, holder, type)   whether a type can be put directly into another
 *   BasicScript.design.about(project, type)         a control type: its properties, and what a designer knows of it
 *
 * "project" is a BasicScript.Project (assist.js). These change a form; each returns { steps, names }:
 *   add(project, file, form, { type, parent, before, cell })            a new control
 *   setProperty(project, file, form, names, property, value)            value undefined: back to the usual one
 *   move(project, file, form, names, { parent, before, cell })          before undefined: the order may stay
 *   remove(project, file, form, names)
 *   rename(project, file, form, name, newName)                          everywhere in the file
 *   paste(project, file, form, text, { parent, before, cell })          "text" comes from copy(project, file, form, names)
 * "steps" is a list of changes, [{ from, to, insert }], to be made one after the other as one step
 * of undo. "names" are the controls to be selected then. "parent" is a control or the form itself,
 * "before" the control that will come after it, or "" for the end. "cell" is undefined to leave the
 * property Cell as it is, and may be a function (old cell, index) for several controls.
 * What cannot be done fails with BasicScript.design.Refused and words for the author.
 *
 * read() returns { name, kind, base, line, problem, root, levels, controls }:
 *   problem   { line, message } if the declaration cannot be read; the rest is then missing
 *   base      the type from outside the scripts that the form is built on
 *   root      a node: { name, type, file, line, lastLine, isOwn, properties, controls, items }
 *             isOwn is false for what comes from a form this one is based on; "items" are the
 *             properties and controls together, in their order
 *   levels    the nodes of the forms it is based on, the first one first, and then root
 *   controls  every control by its name in small letters -> { node, parent }, of all levels
 * A property is { name, line, text, isFixed, value, isObject }. "isFixed" says that the text is a
 * plain value; otherwise it is worked out when the program runs, and "value" is missing.
 *
 * Only whole lines are moved, and nothing is changed that an action does not concern.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var isOp = B.outline.isOp;
  var keyOf = B.outline.keyOf;
  var isProcedure = B.outline.isProcedure;

  var LINE_ENDS = new Map([['vblf', '\n'], ['vbcrlf', '\n'], ['vbnewline', '\n'], ['vbtab', '\t']]);

  class Refused extends Error {
    constructor(message) {
      super(message);
      this.name = 'Refused';
    }
  }

  function refuse(message) {
    throw new Refused(message);
  }

  function lower(text) {
    return String(text).toLowerCase();
  }

  /** The spaces and tabs that reach a column, as the project lays code out. */
  function margin(project, columns) {
    return B.writing.margin(columns, project.options);
  }

  /* ---- Values ----------------------------------------------------------------- */

  function split(tokens, op) {
    var parts = [[]];
    tokens.forEach(function (token) {
      if (isOp(token, op)) parts.push([]);
      else parts[parts.length - 1].push(token);
    });
    return parts;
  }

  /** What some tokens say if they are a plain value: { value }, or null if it has to be worked out. */
  function plainValue(tokens) {
    var first = tokens[0];
    if (!first) return null;
    if (tokens.length === 1) {
      if (first.type === 'number' || first.type === 'string') return { value: first.value };
      if (first.type !== 'name') return null;
      if (first.key === 'true' || first.key === 'false') return { value: first.key === 'true' };
      return LINE_ENDS.has(first.key) ? { value: LINE_ENDS.get(first.key) } : null;
    }
    if (tokens.length === 2 && isOp(first, '-') && tokens[1].type === 'number') return { value: -tokens[1].value };
    if (first.key === 'array' && isOp(tokens[1], '(') && isOp(tokens[tokens.length - 1], ')')) {
      var values = tokens.length === 3 ? [] : split(tokens.slice(2, -1), ',').map(plainValue);
      return values.some(function (v) { return !v || Array.isArray(v.value); }) ? null : { value: values.map(function (v) { return v.value; }) };
    }
    var parts = split(tokens, '&').map(function (part) { return part.length === 1 ? plainValue(part) : null; });
    if (parts.length < 2 || parts.some(function (p) { return !p || typeof p.value !== 'string'; })) return null;
    return { value: parts.map(function (p) { return p.value; }).join('') };
  }

  /** A value as it is written in a program. */
  function written(value) {
    if (typeof value === 'boolean') return value ? 'True' : 'False';
    if (typeof value === 'number') return String(value).replace('e', 'E');
    if (Array.isArray(value)) return 'Array(' + value.map(written).join(', ') + ')';
    var parts = [];
    String(value).replace(/\r\n?/g, '\n').split('\n').forEach(function (line, i) {
      if (i) parts.push('vbLf');
      if (line) parts.push('"' + line.replace(/"/g, '""') + '"');
    });
    return parts.join(' & ') || '""';
  }

  /* ---- Reading ------------------------------------------------------------------ */

  function classBlock(outline, name) {
    return outline.blocks.find(function (b) { return b.designer && lower(b.name) === lower(name); }) || null;
  }

  /** The line "Name = value" as { at: where the name is, isObject }, or null if the statement is something else. */
  function assignment(statement) {
    var tokens = statement.tokens;
    if (tokens[0].type !== 'name') return null;
    if (isOp(tokens[1], '=')) return { at: 0, isObject: false };
    return tokens[0].key === 'set' && isOp(tokens[2], '=') ? { at: 1, isObject: true } : null;
  }

  function readNode(outline, block, type, file, isOwn) {
    var node = { name: block.name, type: type, file: file, line: block.line, lastLine: block.close, isOwn: isOwn, properties: [], controls: [], items: [] };
    outline.statements.forEach(function (statement) {
      var set = statement.block === block ? assignment(statement) : null;
      if (!set) return;
      var tokens = statement.tokens.slice(set.at + 2);
      var plain = set.isObject ? null : plainValue(tokens);
      var property = {
        name: statement.tokens[set.at].value, line: statement.line, isObject: set.isObject, isFixed: !!plain,
        text: tokens.length ? outline.text.slice(tokens[0].start, tokens[tokens.length - 1].end) : ''
      };
      if (plain) property.value = plain.value;
      node.properties.push(property);
      node.items.push({ property: property, line: statement.line });
    });
    outline.blocks.forEach(function (child) {
      if (child.kind !== 'child' || child.parent !== block) return;
      var inner = readNode(outline, child, child.type, file, isOwn);
      node.controls.push(inner);
      node.items.push({ control: inner, line: child.line });
    });
    node.items.sort(function (a, b) { return a.line - b.line; });
    return node;
  }

  /** What keeps a declaration from being read: { line, message }, or null. Mistakes in procedures do not count. */
  function problemOf(outline, block) {
    if (!block.close) return { line: block.line, message: block.designer + ' ' + block.name + ' has no End ' + block.designer + '.' };
    var open = outline.blocks.find(function (b) { return b.kind === 'child' && b.line > block.line && b.line < block.close && !b.close; });
    if (open) return { line: open.line, message: open.type + ' ' + open.name + ' has no End ' + open.type + '.' };
    var error = outline.errors.concat(B.parse(outline.text, outline.file || '').errors).find(function (e) {
      if (e.line < block.line || e.line > block.close) return false;
      for (var b = outline.blockAt(e.line, true); b; b = b.parent) if (isProcedure(b)) return false;
      return true;
    });
    return error ? { line: error.line, message: error.message } : null;
  }

  /** Whether controls can be put on what is built on a type from outside the scripts. */
  function canHold(type) {
    return type.contains ? type.contains.length > 0 : type.container;
  }

  function forms(project, file) {
    var outline = project.outline(file);
    if (!outline) return [];
    return outline.blocks.filter(function (b) {
      if (!b.designer) return false;
      var base = project.worldBase(b.name);
      return !base || canHold(base);
    }).map(function (b) { return { name: b.name, kind: b.designer, line: b.line, lastLine: b.close || b.lastLine }; });
  }

  function read(project, file, name) {
    var outline = project.outline(file);
    var block = outline && classBlock(outline, name);
    if (!block) return null;
    var form = { name: block.name, kind: block.designer, line: block.line, base: '', problem: problemOf(outline, block), root: null, levels: [], controls: new Map() };
    if (form.problem) return form;
    var base = project.worldBase(block.name);
    if (!base) {
      form.problem = { line: block.line, message: block.base && project.world.types.length ? 'There is no type "' + block.base + '" to build on.' : 'Which controls there are is not known yet.' };
      return form;
    }
    form.base = base.name;
    form.root = readNode(outline, block, block.name, file, true);
    form.levels = [form.root];
    var seen = new Set([lower(block.name)]);
    for (var next = block.base; next && !seen.has(lower(next));) {
      seen.add(lower(next));
      var own = project.ownType(next);
      if (!own || !own.block.designer) break;
      var other = project.outline(own.symbol.file);
      if (problemOf(other, own.block)) {
        form.problem = { line: block.line, message: own.symbol.name + ', which it is based on, has a mistake in ' + own.symbol.file + '.' };
        return form;
      }
      form.levels.unshift(readNode(other, own.block, own.symbol.name, own.symbol.file, false));
      next = own.block.base;
    }
    form.levels.forEach(function (level) {
      (function walk(node, parent) {
        node.controls.forEach(function (child) {
          if (!form.controls.has(lower(child.name))) form.controls.set(lower(child.name), { node: child, parent: parent });
          walk(child, child);
        });
      })(level, form.root);
    });
    return form;
  }

  /* ---- Types ---------------------------------------------------------------------- */

  /** The names of the own control types that a type is made of, itself included. */
  function madeOf(project, name, found) {
    found = found || new Set();
    var own = project.ownType(name);
    if (!own || found.has(lower(name))) return found;
    found.add(lower(name));
    if (own.block.base) madeOf(project, own.block.base, found);
    project.outline(own.symbol.file).blocks.forEach(function (b) {
      for (var p = b.kind === 'child' ? b.parent : null; p; p = p.parent) if (p === own.block) madeOf(project, b.type, found);
    });
    return found;
  }

  /** Every control type that has a place on a form, also inside another one. A control cannot be put on itself. */
  function offers(project, formName) {
    var found = new Map();
    var open = project.typesFor(formName);
    while (open.length) {
      var type = open.shift();
      if (found.has(lower(type.name))) continue;
      found.set(lower(type.name), type);
      // What fits only into one of these, such as a Column into a Row.
      if (!project.ownType(type.name)) open = open.concat(project.typesFor(type.name));
    }
    return Array.from(found.values()).filter(function (t) { return !madeOf(project, t.name).has(lower(formName)); });
  }

  /** Whether a type can be put directly into a holder: the form itself, or a control on it. */
  function fits(project, formName, holderType, type) {
    if (lower(holderType) !== lower(formName) && project.ownType(holderType)) return false;       // what is in it is its own matter
    return project.typesFor(holderType).some(function (t) { return lower(t.name) === lower(type); }) && !madeOf(project, type).has(lower(formName));
  }

  /**
   * The properties that say where a control is in a holder: their name in small letters -> the
   * description such a property has on the holder that names it among its measures. A type that
   * has a property of the same name with another meaning, as a column has a width, says so by
   * describing it otherwise.
   */
  function placeProperties(project) {
    var found = new Map();
    project.world.types.forEach(function (type) {
      (type.measures || []).forEach(function (name) {
        var member = project.membersOf(type.name).members.get(lower(name));
        if (member && !found.has(lower(name))) found.set(lower(name), member.description);
      });
    });
    return found;
  }

  /**
   * What a designer knows of a type: { name, description, isOwn, container, places, measures, atMost,
   * group, icon, prefix, defaultEvent, defaultProperty, properties, events }, or null. "measures" are
   * the properties of what it holds that say where that is. A property that counts only in a holder
   * that names it among its measures has isPlace; one that a script declares has isOwn. "prefix" is
   * how names of new controls of the type begin, where the type says so. An event is
   * { name, description, params }.
   */
  function about(project, typeName) {
    var base = project.worldBase(typeName);
    if (!base) return null;
    var own = project.ownType(typeName);
    var places = placeProperties(project);
    var properties = [];
    var events = [];
    var ownEvent = '';
    project.membersOf(typeName).members.forEach(function (m, key) {
      var isMine = !!m.file;
      if (isMine && m.kind === 'event' && !ownEvent) ownEvent = m.name;
      if (m.kind === 'event') events.push({ name: m.name, description: m.description || '', params: m.params || [] });
      if (m.access === 'private' || !(m.kind === 'property' && !m.readOnly || m.kind === 'variable')) return;
      // An object is given by a script that runs, with Set; it is no value to write in a block.
      if (m.kind === 'property' && m.type === 'Object') return;
      properties.push({
        name: m.name, type: m.type || 'Variant', description: m.description || '', group: isMine ? '' : m.group || 'Other', editor: m.editor || '',
        choices: m.choices || null, default: isMine ? undefined : m.default, isOwn: isMine,
        isPlace: !isMine && places.has(key) && m.description === places.get(key)
      });
    });
    return {
      name: own ? own.symbol.name : base.name, description: (own ? own.symbol : base).description || '', isOwn: !!own,
      container: canHold(base), places: !!base.places, measures: base.measures || [], atMost: base.atMost || 0,
      group: own ? '' : base.group || 'Other', icon: base.icon || '', prefix: own ? '' : base.prefix || '',
      defaultEvent: ownEvent || base.defaultEvent || 'Click', defaultProperty: base.defaultProperty || '', properties: properties, events: events
    };
  }

  /* ---- Changing ---------------------------------------------------------------------- */

  function isComment(line) {
    return /^\s*('|rem\b)/i.test(line);
  }

  /** A line of dashes is a heading, and belongs to no control. */
  function isHeading(line) {
    return /^\s*'\s*[-=*]{2,}|[-=*]{2,}\s*$/.test(line);
  }

  /** Lines moved to the right, or to the left. A blank line stays blank. */
  function shift(project, lines, by) {
    return lines.map(function (line) {
      if (!line.trim()) return '';
      var before = /^[ \t]*/.exec(line)[0];
      return margin(project, B.writing.columns(before, project.options) + by) + line.slice(before.length);
    }).join('\n');
  }

  /** A form while it is being changed: every step is made on the text that the step before left. */
  class Draft {
    constructor(project, file, formName) {
      this.project = project;
      this.file = file;
      this.formName = formName;
      this.steps = [];
      this.outline = project.outline(file);
      var problem = problemOf(this.outline, this.form());
      if (problem) refuse('Line ' + problem.line + ': ' + problem.message);
    }

    form() {
      return classBlock(this.outline, this.formName) || refuse('There is no form "' + this.formName + '".');
    }

    /** The controls of the form, as blocks. */
    inside() {
      var form = this.form();
      return this.outline.blocks.filter(function (b) { return b.kind === 'child' && b.line > form.line && b.line < form.close; });
    }

    /** The block of a control, or of the form. */
    block(name) {
      var form = this.form();
      if (lower(name) === lower(form.name)) return form;
      return this.inside().find(function (b) { return lower(b.name) === lower(name); }) ||
        refuse('"' + name + '" is not declared in ' + form.name + ' itself, so it cannot be changed here.');
    }

    children(block) {
      return this.inside().filter(function (b) { return b.parent === block; });
    }

    typeOf(block) {
      return block.kind === 'child' ? block.type : block.name;
    }

    apply(changes) {
      changes = changes.filter(function (c) { return c.to > c.from || c.insert; }).sort(function (a, b) { return a.from - b.from; });
      if (!changes.length) return;
      this.steps.push(changes);
      this.outline = B.outline(applied(this.outline.text, [changes]), this.project.options.width);
      this.outline.file = this.file;
    }

    /** Where a line begins; for the line after the last, the end of the text. */
    start(line) {
      var starts = this.outline.lineStarts;
      return line <= starts.length ? starts[line - 1] : this.outline.text.length;
    }

    lineText(line) {
      return this.outline.text.slice(this.start(line), this.start(line + 1)).replace(/\n$/, '');
    }

    isBlank(line) {
      return line >= 1 && line <= this.outline.lineStarts.length && !this.lineText(line).trim();
    }

    /** Refuses to touch a line that holds more than one statement. */
    single(line) {
      var count = this.outline.statements.filter(function (s) { return s.line <= line && line <= s.lastLine; }).length;
      if (count > 1) refuse('Line ' + line + ' holds several statements. Put each on a line of its own in the code first.');
    }

    /** The first line of a control: the comments directly above belong to it. */
    firstLine(block) {
      var line = block.line;
      while (line > 1 && isComment(this.lineText(line - 1)) && !isHeading(this.lineText(line - 1))) line--;
      return line;
    }

    insert(line, text) {
      var at = this.start(line);
      var isOpen = at > 0 && this.outline.text.charAt(at - 1) !== '\n';       // the last line has no end
      this.apply([{ from: at, to: at, insert: (isOpen ? '\n' : '') + text }]);
    }

    done(names) {
      return { steps: this.steps, names: names };
    }

    /* ---- properties ---- */

    property(block, name) {
      return this.outline.statements.find(function (s) {
        var set = s.block === block ? assignment(s) : null;
        return !!set && s.tokens[set.at].key === lower(name);
      }) || null;
    }

    dropProperty(block, name) {
      var statement = this.property(block, name);
      if (!statement) return;
      this.single(statement.line);
      this.apply([{ from: this.start(statement.line), to: this.start(statement.lastLine + 1), insert: '' }]);
    }

    /** The last of the lines a block begins with: its first line, and the properties before its controls. */
    headEnd(block) {
      var children = this.children(block);
      var until = children.length ? children[0].line : block.close;
      return this.outline.statements.reduce(function (last, s) {
        var isHead = s.line === block.line || (s.block === block && s.line > block.line && s.line < until &&
          (assignment(s) || /^(inherits|implements)$/.test(keyOf(s.tokens[0]))));
        return isHead ? Math.max(last, s.lastLine) : last;
      }, block.line);
    }

    setProperty(block, name, value) {
      var statement = this.property(block, name);
      if (statement) {
        this.single(statement.line);
        var from = statement.tokens[assignment(statement).at + 2];
        this.apply([{ from: from.start, to: statement.tokens[statement.tokens.length - 1].end, insert: written(value) }]);
        return;
      }
      this.single(block.line);
      var known = this.project.membersOf(this.typeOf(block)).members.get(lower(name));
      this.insert(this.headEnd(block) + 1, margin(this.project, block.indent + this.project.options.width) + (known ? known.name : name) + ' = ' + written(value) + '\n');
    }

    setCell(name, cell, index) {
      var block = this.block(name);
      var statement = this.property(block, 'Cell');
      var old = statement ? plainValue(statement.tokens.slice(2)) : null;
      if (typeof cell === 'function') cell = cell(old ? String(old.value) : '', index);
      if (cell) this.setProperty(block, 'Cell', cell);
      else this.dropProperty(block, 'Cell');
    }

    /* ---- whole controls ---- */

    /** The text of a control with its comments, as if it stood at the margin. */
    textOf(block) {
      var lines = this.outline.text.slice(this.start(this.firstLine(block)), this.start(block.close + 1)).replace(/\n$/, '').split('\n');
      return shift(this.project, lines, -block.indent) + '\n';
    }

    cut(block) {
      this.single(block.line);
      this.single(block.close);
      var first = this.firstLine(block);
      var after = block.close + 1;
      // Between two blank lines it would leave a hole.
      if (this.isBlank(first - 1) && this.isBlank(after)) after++;
      this.apply([{ from: this.start(first), to: this.start(after), insert: '' }]);
    }

    /** Puts the text of controls into a holder, in front of one of its controls or after the last. */
    put(holderName, beforeName, text) {
      var holder = this.block(holderName);
      this.single(holder.line);
      text = shift(this.project, text.replace(/\n$/, '').split('\n'), holder.indent + this.project.options.width) + '\n';
      if (beforeName) {
        var before = this.block(beforeName);
        if (before.parent !== holder) refuse('"' + beforeName + '" is not in "' + holderName + '".');
        this.single(before.line);
        this.insert(this.firstLine(before), text);
        return;
      }
      var last = this.children(holder).pop();
      if (last) this.single(last.close);
      var line = (last ? last.close : this.headEnd(holder)) + 1;
      if (holder.kind === 'class') {
        if (!last && line > holder.line + 1) text = '\n' + text;
        if (!this.isBlank(line) && line !== holder.close) text += '\n';
      }
      this.insert(line, text);
    }

    /** Those of the controls that are not inside another one of them, in the order of the text. */
    outermost(names) {
      var blocks = names.map(this.block, this);
      if (blocks.indexOf(this.form()) >= 0) refuse('That cannot be done with the whole form.');
      return blocks.filter(function (b, i) {
        for (var p = b.parent; p; p = p.parent) if (blocks.indexOf(p) >= 0) return false;
        return blocks.indexOf(b) === i;
      }).sort(function (a, b) { return a.line - b.line; });
    }

    /** Refuses controls that a holder does not take: those of other types, or more than it has room for. */
    check(holder, types) {
      types.forEach(function (type) {
        if (!fits(this.project, this.formName, this.typeOf(holder), type)) refuse(type + ' cannot be put into ' + holder.name + '.');
      }, this);
      var limit = (about(this.project, this.typeOf(holder)) || {}).atMost;
      if (limit && types.length && this.children(holder).length + types.length > limit) refuse(holder.name + ' holds ' + limit + ' controls and is full.');
    }

    /** Whether a name already means something on the form. */
    isTaken(name) {
      return this.inside().some(function (b) { return lower(b.name) === lower(name); }) || lower(name) === lower(this.formName) ||
        this.project.membersOf(this.formName).members.has(lower(name)) || B.isKeyword(name);
    }

    /** A name for a new control: what its type says names begin with, or the first consonants of the type's name, and the first number that is free. */
    newName(type) {
      var key = lower(type.name);
      var prefix = type.prefix;
      if (!prefix) {
        var consonants = key.charAt(0) + key.slice(1).replace(/[^a-z]|[aeiou]/g, '');
        prefix = consonants.replace(/(.)\1+/g, '$1').slice(0, 3);
        if (prefix.length < 2) prefix = key.slice(0, 3);
      }
      for (var n = 1; ; n++) if (!this.isTaken(prefix + n)) return prefix + n;
    }
  }

  function add(project, file, form, what) {
    var draft = new Draft(project, file, form);
    draft.check(draft.block(what.parent), [what.type]);
    var type = about(project, what.type);
    var name = draft.newName(type);
    var lines = [type.name + ' ' + name];
    var inner = B.writing.unit(project.options);
    if (what.cell) lines.push(inner + 'Cell = ' + written(what.cell));
    // Without a text there would be nothing to see of it.
    if (type.defaultProperty === 'Caption' && !type.container) lines.push(inner + 'Caption = ' + written(name));
    lines.push('End ' + type.name);
    draft.put(what.parent, what.before, lines.join('\n'));
    return draft.done([name]);
  }

  function setProperty(project, file, form, names, property, value) {
    var draft = new Draft(project, file, form);
    names.forEach(function (name) {
      var block = draft.block(name);
      var type = draft.typeOf(block);
      var known = project.membersOf(type).members.get(lower(property));
      var own = project.ownType(type);
      // A value that a script gives at the start is not known here, so there the line stays.
      var isPlain = !own || (block.designer && !project.ownType(own.block.base));
      var isUsual = isPlain && known && known.default !== undefined &&
        (JSON.stringify(value) === JSON.stringify(known.default) || (value === '' && known.default === null));
      if (value === undefined || isUsual) draft.dropProperty(block, property);
      else draft.setProperty(block, property, value);
    });
    return draft.done(names);
  }

  function move(project, file, form, names, to) {
    var draft = new Draft(project, file, form);
    var blocks = draft.outermost(names);
    var holder = draft.block(to.parent);
    for (var p = holder; p; p = p.parent) if (blocks.indexOf(p) >= 0) refuse('A control cannot be put into itself.');
    draft.check(holder, blocks.filter(function (b) { return b.parent !== holder; }).map(function (b) { return b.type; }));
    var moved = blocks.map(function (b) { return b.name; });
    var isMoving = function (name) { return moved.some(function (m) { return lower(m) === lower(name); }); };
    var before = to.before || '';
    if (before && isMoving(before)) {
      // In front of one that moves too means: in front of the next one that stays.
      var from = draft.block(before).line;
      var next = draft.children(holder).find(function (b) { return b.line > from && !isMoving(b.name); });
      before = next ? next.name : '';
    }
    if (to.before !== undefined || blocks.some(function (b) { return b.parent !== holder; })) {
      var text = blocks.map(draft.textOf, draft).join('');
      moved.forEach(function (name) { draft.cut(draft.block(name)); });
      draft.put(to.parent, before, text);
    }
    if (to.cell !== undefined) moved.forEach(function (name, i) { draft.setCell(name, to.cell, i); });
    return draft.done(moved);
  }

  function remove(project, file, form, names) {
    var draft = new Draft(project, file, form);
    draft.outermost(names).map(function (b) { return b.name; }).forEach(function (name) { draft.cut(draft.block(name)); });
    return draft.done([]);
  }

  function copy(project, file, form, names) {
    var draft = new Draft(project, file, form);
    return draft.outermost(names).map(draft.textOf, draft).join('');
  }

  function paste(project, file, form, text, to) {
    var draft = new Draft(project, file, form);
    // What was copied is read as the content of a block of the kind the form is.
    var kind = draft.form().designer;
    var source = kind + ' PastedControls\n' + String(text).replace(/\r\n?/g, '\n').replace(/\n*$/, '\n') + 'End ' + kind + '\n';
    var outline = B.outline(source, project.options.width);
    var page = outline.blocks[0];
    var inner = outline.blocks.filter(function (b) { return b.kind === 'child'; });
    var top = inner.filter(function (b) { return b.parent === page; });
    var isMore = outline.blocks.length !== inner.length + 1 || page.members.length !== inner.length ||
      outline.statements.some(function (s) { return s.block === page && s.line !== page.close && !top.some(function (b) { return b.line === s.line; }); });
    if (!top.length || isMore || problemOf(outline, page)) refuse('What was copied is not a control.');
    draft.check(draft.block(to.parent), top.map(function (b) { return b.type; }));

    var names = new Map();
    var given = new Set();
    inner.forEach(function (b) {
      var name = b.name;
      for (var n = 1; draft.isTaken(name) || given.has(lower(name)); n++) name = b.name.replace(/\d+$/, '') + n;
      given.add(lower(name));
      names.set(b, name);
    });
    source = applied(source, [inner.map(function (b) { return { from: b.symbol.start, to: b.symbol.start + b.name.length, insert: names.get(b) }; })]);
    var lines = source.split('\n').slice(1, -2);
    var least = Math.min.apply(null, top.map(function (b) { return b.indent; }));
    draft.put(to.parent, to.before, shift(project, lines, -least));
    var pasted = top.map(function (b) { return names.get(b); });
    if (to.cell !== undefined) pasted.forEach(function (name, i) { draft.setCell(name, to.cell, i); });
    return draft.done(pasted);
  }

  function rename(project, file, form, name, newName) {
    newName = String(newName).trim();
    var draft = new Draft(project, file, form);
    var block = draft.block(name);
    if (newName === block.name) return draft.done([name]);
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(newName)) refuse('A name begins with a letter and holds letters, digits and "_".');
    var isUsed = block.designer ? B.isKeyword(newName) || !!project.typeSymbol(newName) : draft.isTaken(newName);
    if (isUsed && lower(newName) !== lower(block.name)) refuse('The name "' + newName + '" is already used here, or is a word of the language.');
    var outline = draft.outline;
    var key = lower(block.name);
    // Its event procedures are called after it.
    var handlers = new Map();
    if (!block.designer) {
      draft.form().members.forEach(function (m) {
        if (m.kind === 'sub' && lower(m.name).indexOf(key + '_') === 0) handlers.set(m.start, newName + m.name.slice(key.length));
      });
    }
    var changes = [];
    outline.statements.forEach(function (statement) {
      statement.tokens.forEach(function (token, i) {
        if (token.type !== 'name' || (token.key !== key && token.key.indexOf(key + '_') !== 0)) return;
        var symbol = project.meaning(outline, statement, i);
        if (!symbol || symbol.file !== file) return;
        var becomes = symbol.start === block.symbol.start ? newName : handlers.get(symbol.start);
        if (becomes) changes.push({ from: token.start, to: token.start + token.value.length, insert: becomes });
      });
    });
    draft.apply(changes);
    return draft.done([newName]);
  }

  /** A text after the steps of a change. */
  function applied(text, steps) {
    steps.forEach(function (changes) {
      changes.slice().sort(function (a, b) { return b.from - a.from; }).forEach(function (c) { text = text.slice(0, c.from) + c.insert + text.slice(c.to); });
    });
    return text;
  }

  B.design = {
    Refused: Refused, forms: forms, read: read, offers: offers, fits: fits, about: about, written: written, applied: applied,
    add: add, setProperty: setProperty, move: move, remove: remove, rename: rename, copy: copy, paste: paste
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
