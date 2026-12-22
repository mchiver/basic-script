/*
 * BasicScript: the uses of a name, and giving it another one. Adds to Project (assist.js).
 *
 *   project.references('Main.bas', position)         { name, symbol, uses, unsure } or null
 *   project.rename('Main.bas', position, newName)    { edits, unsure } or { error }
 *
 * A use and an edit are { file, from, to, line }; an edit also has "insert". "unsure" are places
 * where a member of that name is written after something whose type is not known: they may or may
 * not be this one, so a member that has such places is not renamed.
 *
 * Some declarations go together, and are found and renamed together: a member that others in the
 * same line of inheritance or an interface declare too, and the procedures named object_Event
 * that handle an event.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var isOp = B.outline.isOp;
  var keyOf = B.outline.keyOf;
  var P = B.Project.prototype;

  function lower(text) {
    return String(text).toLowerCase();
  }

  function idOf(symbol) {
    return symbol.file + ':' + symbol.start;
  }

  /** The class or interface a symbol is a member of, or "". */
  function ownerOf(symbol) {
    var block = symbol.block;
    return block && (block.kind === 'class' || block.kind === 'interface') && symbol.kind !== 'parameter' ? block.name : '';
  }

  /** The types a type builds on: its bases and interfaces, and theirs. Keys. */
  function ancestors(project, name, seen) {
    seen = seen || new Set();
    var own = project.ownType(name);
    if (!own) return seen;
    [own.block.base].concat(own.block.interfaces || []).forEach(function (up) {
      if (!up || seen.has(lower(up))) return;
      seen.add(lower(up));
      ancestors(project, up, seen);
    });
    return seen;
  }

  /** The declarations of a member that stand for the same one: in bases, in heirs and in interfaces. */
  function family(project, symbol) {
    var key = lower(symbol.name);
    var declaring = [];
    project._common().types.forEach(function (type, typeKey) {
      if (type.block.kind === 'enum') return;
      type.block.members.forEach(function (m) {
        if (lower(m.name) === key) declaring.push({ type: typeKey, symbol: m, up: ancestors(project, typeKey) });
      });
    });
    var found = declaring.filter(function (d) { return idOf(d.symbol) === idOf(symbol); });
    if (!found.length) return [symbol];
    for (var i = 0; i < found.length; i++) {
      declaring.forEach(function (d) {
        if (found.indexOf(d) < 0 && (d.up.has(found[i].type) || found[i].up.has(d.type))) found.push(d);
      });
    }
    return found.map(function (d) { return d.symbol; });
  }

  /** All blocks that can hold handlers: each file and each class in it. */
  function holders(project) {
    var list = [];
    project.names().forEach(function (file) {
      var outline = project.outline(file);
      list.push(outline.root);
      outline.blocks.forEach(function (b) { if (b.kind === 'class') list.push(b); });
    });
    return list;
  }

  /**
   * What is renamed or looked for together with a symbol: [{ symbol, prefix, suffix }], where the
   * new name of each is prefix + newName + suffix.
   */
  function targetsOf(project, symbol) {
    var same = ownerOf(symbol) ? family(project, symbol) : [symbol];
    var targets = same.map(function (s) { return { symbol: s, prefix: '', suffix: '' }; });
    var classes = holders(project);
    function procedure(block, name) {
      return block.members.find(function (m) { return m.kind === 'sub' && lower(m.name) === lower(name); });
    }
    same.forEach(function (s) {
      // An object whose events are handled: btnSave_Click goes with btnSave.
      if (s.kind === 'control' || s.withEvents) {
        var events = Array.from(project.membersOf(s.type).members.values()).filter(function (m) { return m.kind === 'event'; });
        classes.forEach(function (block) {
          if (block !== s.block && !(s.block.kind === 'class' && ancestors(project, block.name).has(lower(s.block.name)))) return;
          events.forEach(function (event) {
            var handler = procedure(block, s.name + '_' + event.name);
            if (handler) targets.push({ symbol: handler, prefix: '', suffix: handler.name.slice(s.name.length) });
          });
        });
      }
      // An event: the handlers of every object that raises it.
      if (s.kind === 'event' && ownerOf(s)) {
        var owner = lower(s.block.name);
        classes.forEach(function (block) {
          block.members.forEach(function (object) {
            if (!(object.kind === 'control' || object.withEvents) || !object.type) return;
            if (lower(object.type) !== owner && !ancestors(project, object.type).has(owner)) return;
            var handler = procedure(block, object.name + '_' + s.name);
            if (handler) targets.push({ symbol: handler, prefix: handler.name.slice(0, object.name.length + 1), suffix: '' });
          });
        });
      }
    });
    return targets;
  }

  /** The token that names the procedure a block is, on the line that opens it. A property can have three. */
  function headOf(statement, block) {
    var tokens = statement.tokens;
    for (var i = 1; i < tokens.length; i++) {
      if (/^(sub|function|property|get|let|set)$/.test(keyOf(tokens[i - 1])) && lower(tokens[i].value) === lower(block.name)) return i;
    }
    return -1;
  }

  /** The symbol that "name :=" at tokens[i] is a parameter of the call of, or null. */
  function calledAt(project, file, outline, tokens, i) {
    var call = project.signature(file, tokens[i].start);
    if (!call) return null;
    var at = tokens.findIndex(function (t) { return t.start === call.from; });
    return at < 0 ? null : project._symbolAt(outline, tokens, at, tokens[at].line);
  }

  /** Every place that names one of the targets. */
  function search(project, targets) {
    var byId = new Map();
    var names = new Set();
    targets.forEach(function (t) {
      byId.set(idOf(t.symbol), t);
      names.add(lower(t.symbol.name));
    });
    var isMember = targets.some(function (t) { return ownerOf(t.symbol); });
    var uses = [];
    var unsure = [];
    project.names().forEach(function (file) {
      var outline = project.outline(file);
      var seen = new Set();
      function place(token) {
        return { file: file, from: token.start, to: token.start + token.value.length, line: token.line };
      }
      function add(token, target) {
        if (seen.has(token.start)) return;
        seen.add(token.start);
        uses.push(Object.assign(place(token), { target: target }));
      }
      // Where it is declared. A member of an interface means nothing to meaning(), so it is not left to that.
      targets.forEach(function (t) {
        if (t.symbol.file !== file) return;
        var token = outline.tokens.find(function (x) { return x.start === t.symbol.start && x.type === 'name'; });
        if (token) add(token, t);
      });
      outline.statements.forEach(function (statement) {
        var tokens = statement.tokens;
        outline.blocks.forEach(function (block) {
          if (block.line !== statement.line || !block.symbol || !byId.has(idOf(block.symbol))) return;
          var at = headOf(statement, block);
          if (at >= 0) add(tokens[at], byId.get(idOf(block.symbol)));
        });
        tokens.forEach(function (token, i) {
          if (token.type !== 'name' || !names.has(token.key)) return;
          if (isOp(tokens[i + 1], ':=')) {
            var callee = calledAt(project, file, outline, tokens, i);
            targets.forEach(function (t) {
              var s = t.symbol;
              if (s.kind === 'parameter' && lower(s.name) === token.key && callee && s.block.symbol === callee) add(token, t);
            });
            return;
          }
          var symbol = project.meaning(outline, statement, i);
          var target = symbol && symbol.file && byId.get(idOf(symbol));
          if (target) add(token, target);
          else if (!symbol && isMember && !seen.has(token.start) && isOp(tokens[i - 1], '.')) {
            var type = project._ownerOf(outline, tokens, i - 1, token.line);
            if (!type || !project.membersOf(type).known) unsure.push(place(token));
          }
        });
      });
    });
    function order(a, b) { return a.file === b.file ? a.from - b.from : (a.file < b.file ? -1 : 1); }
    return { uses: uses.sort(order), unsure: unsure.sort(order) };
  }

  /** The name at a position: what is declared there, or what it refers to. { token, symbol } or null. */
  function named(project, file, position) {
    var outline = project.outline(file);
    if (!outline) return null;
    var token = outline.tokens.find(function (t) { return t.type === 'name' && t.start <= position && position <= t.start + t.value.length; });
    var declared = null;
    if (token) {
      outline.blocks.concat(outline.root).forEach(function (block) {
        declared = declared || block.members.find(function (m) { return m.start === token.start; }) || null;
      });
    }
    return declared ? { token: token, symbol: declared } : project._named(file, position);
  }

  P.references = function (file, position) {
    var found = named(this, file, position);
    if (!found || !found.symbol.file) return null;
    var targets = targetsOf(this, found.symbol);
    var result = search(this, targets);
    return {
      name: found.token.value, symbol: found.symbol,
      uses: result.uses.map(function (u) { return { file: u.file, from: u.from, to: u.to, line: u.line }; }),
      unsure: result.unsure
    };
  };

  P.rename = function (file, position, newName) {
    var found = named(this, file, position);
    if (!found) return { error: 'There is no name here that the program declares.' };
    var symbol = found.symbol;
    if (!symbol.file) return { error: found.token.value + ' is not declared in the program, so it cannot be renamed.' };
    var name = String(newName);
    var key = lower(name);
    var lexed = B.lex(name).tokens.filter(function (t) { return t.type !== 'eol' && t.type !== 'eof'; });
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || lexed.length !== 1 || lexed[0].keyword ||
        B.reservedNames.some(function (w) { return lower(w) === key; })) {
      return { error: '"' + name + '" cannot be used as a name.' };
    }
    var targets = targetsOf(this, symbol);
    var result = search(this, targets);
    if (result.unsure.length) {
      var first = result.unsure[0];
      return {
        error: 'Not renamed: ' + symbol.name + ' is also written after something whose type is not known (' +
          first.file.split(/[\\/]/).pop() + ', line ' + first.line + (result.unsure.length > 1 ? ' and ' + (result.unsure.length - 1) + ' more' : '') + ').',
        unsure: result.unsure
      };
    }
    var ids = new Set(targets.map(function (t) { return idOf(t.symbol); }));
    var taken = function (other) { return other && !(other.file && ids.has(idOf(other))); };
    if (key !== lower(symbol.name)) {
      for (var i = 0; i < targets.length; i++) {
        var t = targets[i];
        var wanted = t.prefix + name + t.suffix;
        var owner = ownerOf(t.symbol);
        if (owner && taken(this.membersOf(owner).members.get(lower(wanted)))) return { error: owner + ' already has a member called ' + wanted + '.' };
      }
      for (var u = 0; u < result.uses.length; u++) {
        var use = result.uses[u];
        var outline = this.outline(use.file);
        if (outline.text.charAt(use.from - 1) === '.') continue;
        var other = this._resolve(outline, use.line, use.target.prefix + name + use.target.suffix);
        if (taken(other)) return { error: 'The name ' + name + ' already means something else at line ' + use.line + ' of ' + use.file.split(/[\\/]/).pop() + '.' };
      }
    }
    return {
      edits: result.uses.map(function (u) { return { file: u.file, from: u.from, to: u.to, line: u.line, insert: u.target.prefix + name + u.target.suffix }; }),
      unsure: []
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
