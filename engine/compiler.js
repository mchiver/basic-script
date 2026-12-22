/*
 * BasicScript: compiler and linker. Turns syntax trees into instructions.
 *
 * BasicScript.compile(source, { name }) parses a module and checks everything that can be
 * checked without knowing the other modules or the host. The instructions themselves are
 * generated when a Runtime links its modules, because only then is it known whether a
 * name is a variable, a procedure of another module, a class, a built-in or a host global.
 *
 * Each procedure (and each module's top-level code) becomes one flat list of instructions,
 * held as parallel arrays: ops[pc] the opcode, a[pc] and b[pc] its operands, lines[pc] and
 * cols[pc] the position of the statement it belongs to. Control flow is jumps; a call pushes
 * a frame in the virtual machine. Nothing here recurses at run time.
 *
 * A procedure that contains On Error also gets retry[pc] and next[pc]: for every
 * instruction, where the statement it belongs to starts (Resume) and where the statement
 * after it starts (Resume Next, On Error Resume Next).
 *
 * Classes: classes.js works out the members of each class; here every method, property
 * accessor and constructor is compiled like any other procedure, with Me in a local slot.
 * Members are reached by name at run time (MEMGET, MEMSET, MEMLET), which is what makes calls
 * virtual; when the class or interface of the receiver is declared, the member is checked
 * here first (early binding).
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var T = B.T;
  var Missing = B.Missing;
  var BArray = B.BArray;
  var K = B.classes;

  var OP_NAMES = [
    'NOP', 'STMT', 'CONST', 'POP',
    'LDLOC', 'STLOC', 'LDVAR', 'STVAR', 'LDREF', 'STREF', 'STREFV',
    'REFLOC', 'REFVAR', 'REFELEM', 'NEWARR',
    'CONV', 'CONVARG', 'CHKSET', 'COPYARR', 'TONUM', 'ARRLET',
    'ADD', 'SUB', 'MUL', 'DIV', 'IDIV', 'MOD', 'POW', 'NEG', 'CONCAT',
    'EQ', 'NE', 'LT', 'GT', 'LE', 'GE', 'LIKE', 'IS',
    'NOT', 'AND', 'OR', 'XOR', 'EQV', 'IMP',
    'JMP', 'JMPF', 'JMPT', 'FORTEST', 'FORUP', 'FORNEXT',
    'INDEX', 'STINDEX', 'MEMGET', 'MEMSET', 'MEMLET',
    'CALL', 'CALLB', 'CALLH', 'LDGLOBAL', 'CALLGLOBAL', 'CALLDYN', 'RET', 'RAISE',
    'REDIM', 'ERASE', 'MKARRAY', 'FEINIT', 'FENEXT', 'PRINT', 'YIELD', 'END',
    'LDFLD', 'STFLD', 'REFFLD', 'REFLOCC', 'CHKTYPE', 'TYPEOF',
    'ONERR', 'ONERRGO', 'RESUME', 'RESUMEL', 'LDERR', 'RETN', 'RETV',
    'CALLM', 'NEWOBJ', 'CTORPRE', 'CTORROOT', 'CTORINIT', 'ENDNEW', 'RAISEEV', 'STWE', 'SPREAD', 'ADDCHILD', 'ENDLINE', 'STOP'
  ];
  var OP = {};
  OP_NAMES.forEach(function (name, code) { OP[name] = code; });

  var BINARY_OPS = {
    '+': OP.ADD, '-': OP.SUB, '*': OP.MUL, '/': OP.DIV, '\\': OP.IDIV, mod: OP.MOD, '^': OP.POW, '&': OP.CONCAT,
    '=': OP.EQ, '<>': OP.NE, '<': OP.LT, '>': OP.GT, '<=': OP.LE, '>=': OP.GE, like: OP.LIKE, is: OP.IS,
    and: OP.AND, or: OP.OR, xor: OP.XOR, eqv: OP.EQV, imp: OP.IMP
  };
  var CONST_OPS = {
    '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '\\': 'idiv', mod: 'mod', '^': 'pow', '&': 'concat',
    '=': 'eq', '<>': 'ne', '<': 'lt', '>': 'gt', '<=': 'le', '>=': 'ge', like: 'like', is: 'is',
    and: 'and', or: 'or', xor: 'xor', eqv: 'eqv', imp: 'imp'
  };
  var TAKES_COMPARE = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, like: 1 };

  /** VB's file-handling procedures. They are ordinary names, so a host may define them; if nothing does, the call is refused by name. */
  var FILE_PROCEDURES = { kill: 'Kill', mkdir: 'MkDir', rmdir: 'RmDir', chdir: 'ChDir', chdrive: 'ChDrive', filecopy: 'FileCopy' };

  /** What RaiseEvent puts on the stack below the arguments; the virtual machine swaps it for the list of handlers still to run. */
  var EVENT_START = Object.freeze({ toString: function () { return 'event start'; } });

  /** The type descriptor of "As Object": any object will do. */
  var ANY_OBJECT = Object.freeze({ kind: 'object', name: 'Object', has: function () { return true; } });

  /** What the name Err stands for when nothing in the program is called that. */
  var ERR_SYMBOL = Object.freeze({ kind: 'err' });

  /** The result of BasicScript.compile: a parsed and checked module, ready for Runtime.load. */
  class Program {
    constructor(name, module) {
      this.name = name;
      this.module = module;
    }
  }

  /**
   * A compiled procedure, or a module's top-level code (isModule). For a member of a class, cls is
   * the class and meSlot the local that holds Me; title is the name shown in call stacks
   * (Class.Member). noResult marks procedures that leave nothing on the stack when they return:
   * constructors, Property Let and Set, and the hidden initialisers of a class.
   */
  class Procedure {
    constructor(name, unit) {
      this.name = name;
      this.title = name;
      this.unit = unit;
      this.script = unit.name;
      this.kind = 'sub';
      this.cls = null;
      this.meSlot = -1;
      this.isFunction = false;
      this.isPrivate = false;
      this.isModule = false;
      this.noResult = false;
      this.hidden = false;
      this.params = [];
      this.returnType = T.VARIANT;
      this.returnCls = null;
      this.retSlot = -1;
      this.localInit = [];
      this.statics = [];
      /* The names of the parameters and variables, and where each is kept: for a debugger. */
      this.names = [];
      this.ops = [];
      this.a = [];
      this.b = [];
      this.lines = [];
      this.cols = [];
      this.retry = null;
      this.next = null;
      this.line = 1;
    }
  }

  /** A module inside a Runtime: its variables, its names and its compiled code. */
  class Unit {
    constructor(program) {
      this.name = program.name;
      this.module = program.module;
      this.options = program.module.options;
      this.vars = [];
      this.symbols = new Map();
      this.types = new Map();
      this.procs = [];
      this.classes = [];
      this.interfaces = [];
      this.enums = [];
      this.init = null;
      this.hasRun = false;
    }
  }

  function walk(statements, visit) {
    for (var i = 0; i < statements.length; i++) {
      var s = statements[i];
      visit(s);
      switch (s.kind) {
        case 'If':
          s.branches.forEach(function (b) { walk(b.body, visit); });
          if (s.otherwise) walk(s.otherwise, visit);
          break;
        case 'Select':
          s.cases.forEach(function (c) { walk(c.body, visit); });
          if (s.otherwise) walk(s.otherwise, visit);
          break;
        case 'For': case 'ForEach': case 'Do': case 'While': case 'With':
          if (s.body) walk(s.body, visit);
          break;
      }
    }
  }

  /** Can this expression only ever produce a number, string, Boolean, date, Empty or Null? Then a Variant store needs no check. */
  function isPlain(node) {
    switch (node.kind) {
      case 'Literal': return node.value !== null;
      case 'Unary': case 'Binary': case 'TypeOf': return true;
      case 'Paren': return isPlain(node.value);
    }
    return false;
  }

  /** Is this type descriptor one whose members are known when linking (a script class or an interface)? */
  function isStatic(type) {
    return type !== null && type !== undefined && (type.kind === 'class' || type.kind === 'interface');
  }

  function ConstFailure(message, node) {
    this.message = message;
    this.node = node;
  }

  /** Thrown in a trial compile when a constant expression uses a name that only linking can resolve. */
  function ConstUnknown() {}

  /* ---- Linker --------------------------------------------------------- */

  /**
   * Compiles a set of modules against each other and against what a Runtime already holds.
   * Without a Runtime (BasicScript.compile's trial run) names that cannot be resolved are assumed
   * to be host globals, host types or classes of other modules, so only the errors that are
   * certain are reported.
   */
  class Linker {
    constructor(runtime) {
      this.runtime = runtime || null;
      this.publics = runtime ? runtime._publics : new Map();
      /* Classes, interfaces and enums are names of their own kind: a variable may be called what its class is called (Dim account As Account). */
      this.types = runtime ? runtime._publicTypes : new Map();
      this.addedTypes = [];
      this.lenient = !runtime;
      this.errors = [];
      this.warnings = [];
      this.added = [];
    }

    error(unit, message, node) {
      this.errors.push({ message: message, script: unit.name, line: node.line, column: node.column });
    }

    /** A finding that does not stop the program: it ends up in Runtime.warnings. */
    warn(unit, message, node) {
      this.warnings.push({ message: message, script: unit.name, line: node.line, column: node.column });
    }

    isGlobal(name) {
      return this.runtime !== null && this.runtime._hasGlobal(name);
    }

    /** The names a host class lists as members of its objects (option members), lower case, or null when it gives no list. */
    hostMembers(hostClass) {
      if (hostClass.memberKeys === undefined) {
        var list = hostClass.def.members;
        hostClass.memberKeys = Array.isArray(list) ? new Set(list.map(function (n) { return String(n).toLowerCase(); })) : null;
      }
      return hostClass.memberKeys;
    }

    /** The name of the default base class of a Page or Control block (Runtime option designers), or null. */
    designerBase(kind) {
      return this.runtime !== null ? this.runtime._designerBase(kind) : null;
    }

    /** The host class of that name, as { name, def }, or null. */
    hostClass(name) {
      return this.runtime !== null ? this.runtime._hostClass(name) : null;
    }

    link(programs) {
      var self = this;
      var units = programs.map(function (p) { return new Unit(p); });
      units.forEach(function (u) { K.declare(self, u); });
      units.forEach(function (u) { self.declare(u); });
      K.resolve(this, units);
      units.forEach(function (u) { K.bindHandlers(self, u); });
      units.forEach(function (u) { self.allocate(u); });
      units.forEach(function (u) { self.generate(u); });
      if (this.errors.length) {
        this.added.forEach(function (key) { self.publics.delete(key); });
        this.addedTypes.forEach(function (key) { self.types.delete(key); });
        var order = new Map(units.map(function (u, i) { return [u.name, i]; }));
        var seen = new Set();
        var errors = this.errors.filter(function (e) {
          var key = e.script + ':' + e.line + ':' + e.column + ':' + e.message;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        errors.sort(function (x, y) {
          return order.get(x.script) - order.get(y.script) || x.line - y.line || x.column - y.column;
        });
        throw new B.CompileError(errors);
      }
      return units;
    }

    addSymbol(unit, name, symbol, node) {
      var key = name.toLowerCase();
      if (unit.symbols.has(key)) {
        this.error(unit, '\'' + name + '\' is already declared in this module', node);
        return false;
      }
      symbol.name = name;
      symbol.unit = unit;
      unit.symbols.set(key, symbol);
      if (symbol.isPublic) {
        var other = this.publics.get(key);
        if (other) {
          this.error(unit, 'The public name \'' + name + '\' is already defined in ' + other.unit.name, node);
        } else {
          this.publics.set(key, symbol);
          this.added.push(key);
        }
      }
      return true;
    }

    /** Declares a class, an interface or an enum of a module. */
    addType(unit, name, symbol, node) {
      var key = name.toLowerCase();
      if (unit.types.has(key)) {
        this.error(unit, '\'' + name + '\' is already declared in this module', node);
        return false;
      }
      symbol.name = name;
      symbol.unit = unit;
      unit.types.set(key, symbol);
      if (symbol.isPublic) {
        var other = this.types.get(key);
        if (other) {
          this.error(unit, 'The public name \'' + name + '\' is already defined in ' + other.unit.name, node);
        } else {
          this.types.set(key, symbol);
          this.addedTypes.push(key);
        }
      }
      return true;
    }

    /* ---- Types ---- */

    /**
     * What a type name stands for, seen from a module: classes, interfaces and enums of the
     * script first, then the built-in classes, then the types the host has named.
     * @returns {{ kind: 'class' | 'interface' | 'enum' | 'native' | 'host', def }|null}
     */
    findType(unit, name) {
      var key = name.toLowerCase();
      var symbol = unit.types.get(key) || this.types.get(key);
      if (symbol) return symbol;
      var native = B.natives ? B.natives.get(key) : undefined;
      if (native) return { kind: 'native', def: native };
      if (this.runtime !== null) {
        var host = this.runtime._hostType(name);
        if (host) return { kind: 'host', def: host };
      }
      return null;
    }

    /**
     * The declared type of a variable, parameter, constant or function: node has type (a type
     * code) and typeRef (a name, when the type is not a built-in one).
     * @returns {{ type, cls }} cls is the descriptor an object must satisfy, or null for "any"
     */
    typeOf(unit, node) {
      var ref = node.typeRef;
      if (!ref) return { type: node.type, cls: null };
      var found = this.findType(unit, ref.name);
      if (!found) {
        if (!this.lenient) this.error(unit, 'Unknown type \'' + ref.name + '\': there is no class, interface, enum or host type of that name', ref);
        return { type: T.OBJECT, cls: null };
      }
      if (found.kind === 'enum') return { type: T.LONG, cls: null };
      return { type: T.OBJECT, cls: found.def };
    }

    /** Pass 1: every module-level name, so that later passes can resolve forward and cross-module references. */
    declare(unit) {
      var self = this;
      unit.module.procs.forEach(function (node) {
        if (!node.name) return;
        var proc = new Procedure(node.name, unit);
        var type = self.typeOf(unit, { type: node.returnType, typeRef: node.returnRef });
        proc.isFunction = node.isFunction;
        proc.kind = node.isFunction ? 'function' : 'sub';
        proc.isPrivate = node.isPrivate;
        proc.returnType = type.type;
        proc.returnCls = type.cls;
        proc.line = node.line;
        proc.node = node;
        proc.params = K.paramList(self, unit, node.params);
        var where = { line: node.nameLine, column: node.nameColumn };
        if (self.addSymbol(unit, node.name, { kind: 'proc', proc: proc, isPublic: !node.isPrivate }, where)) unit.procs.push(proc);
      });
      walk(unit.module.body, function (s) {
        if (s.kind === 'Dim') {
          s.vars.forEach(function (v) {
            var type = self.typeOf(unit, v);
            var symbol = {
              kind: 'var', storage: 'module', arr: unit.vars, idx: unit.vars.length, type: type.type, cls: type.cls,
              isArray: v.dims !== null, fixed: v.dims !== null && v.dims.length > 0, isPublic: s.scope === 'public', node: v,
              withEvents: v.withEvents, handlers: null
            };
            if (v.withEvents && type.type !== T.OBJECT) {
              self.error(unit, 'A WithEvents variable must be declared As a class, an interface, a host type or Object', v);
              symbol.withEvents = false;
            }
            if (!self.addSymbol(unit, v.name, symbol, v)) return;
            unit.vars.push(B.defaults[type.type]);
            /* The slot after a WithEvents variable holds what it is attached to. */
            if (symbol.withEvents) unit.vars.push(null);
          });
        } else if (s.kind === 'Const') {
          s.items.forEach(function (item) {
            self.addSymbol(unit, item.name, { kind: 'const', node: item, value: undefined, state: 0, isPublic: s.scope === 'public' }, item);
          });
        }
      });
    }

    /** Pass 2: constants, parameter defaults and module-level arrays, all of which need constant expressions. */
    allocate(unit) {
      var self = this;
      var scope = function (name) { return self.moduleLookup(unit, name); };
      function defaults(proc, lookup) {
        proc.params.forEach(function (p) {
          if (p.node.defaultValue) {
            p.hasDefault = true;
            p.defaultValue = self.evaluate(unit, p.node.defaultValue, lookup, function (v) {
              v = B.coerceArg(p.type, v);
              if (p.cls && v !== null) throw new ConstFailure('The default value of an object parameter can only be Nothing', p.node.defaultValue);
              return v;
            });
          }
        });
      }
      unit.symbols.forEach(function (symbol) {
        if (symbol.kind === 'const') {
          self.constantValue(symbol, scope);
        } else if (symbol.kind === 'var' && symbol.isArray) {
          unit.vars[symbol.idx] = self.newArray(unit, symbol.node, scope, symbol.cls);
        } else if (symbol.kind === 'proc') {
          defaults(symbol.proc, scope);
        }
      });
      unit.classes.forEach(function (cls) {
        var classScope = self.classScope(cls);
        cls.own.forEach(function (member) {
          if (member.kind === 'const') {
            self.constantValue(member.symbol, classScope);
          } else if (member.kind === 'field' && member.symbol.isArray) {
            member.symbol.bounds = self.bounds(unit, member.symbol.node, classScope);
          } else if (member.kind === 'method') {
            defaults(member.proc, classScope);
          } else if (member.kind === 'property') {
            ['get', 'let', 'set'].forEach(function (a) {
              if (member[a] && member[a].owner === cls) defaults(member[a].proc, classScope);
            });
          }
        });
        if (cls.ctorNode) defaults(cls.ctor, classScope);
      });
    }

    moduleLookup(unit, name) {
      var key = name.toLowerCase();
      return unit.symbols.get(key) || this.publics.get(key) || unit.types.get(key) || this.types.get(key) || null;
    }

    /** Name lookup for the constant expressions of a class: its constants, then the module. */
    classScope(cls) {
      var self = this;
      return function (name) {
        var member = cls.members.get(name.toLowerCase());
        if (member && K.accessible(member.access, member.owner, cls)) return member.symbol || { kind: 'member', member: member };
        return self.moduleLookup(cls.unit, name);
      };
    }

    /** The value of a constant expression; on failure the error is recorded and Empty is returned. */
    evaluate(unit, node, scope, convert) {
      try {
        var value = this.constant(unit, node, scope);
        return convert ? convert(value) : value;
      } catch (e) {
        if (e instanceof ConstUnknown) return undefined;
        if (e instanceof ConstFailure) this.error(unit, e.message, e.node);
        else if (e instanceof B.RuntimeError) this.error(unit, e.message + ' in constant expression', node);
        else throw e;
        return undefined;
      }
    }

    constantValue(symbol, scope) {
      if (symbol.state === 2) return symbol.value;
      var unit = symbol.unit;
      var item = symbol.node;
      var self = this;
      if (symbol.state === 1) throw new ConstFailure('Circular definition of constant \'' + symbol.name + '\'', item);
      symbol.state = 1;
      if (symbol.enumOf) {
        /* A member of an Enum: its own value, or one more than the member before it. */
        if (item.value) {
          symbol.value = this.evaluate(unit, item.value, scope, B.toLong);
        } else if (symbol.previous) {
          var before;
          try {
            before = this.constantValue(symbol.previous, scope);
          } catch (e) {
            /* The member before this one depends, through later members, on this one. */
            if (!(e instanceof ConstFailure)) throw e;
            this.error(unit, e.message, e.node);
          }
          symbol.value = before === undefined ? 0 : before + 1;
          if (symbol.value > 2147483647) {
            this.error(unit, 'Overflow: the value of \'' + symbol.name + '\' does not fit a Long', item);
            symbol.value = 0;
          }
        } else {
          symbol.value = 0;
        }
        if (symbol.value === undefined) symbol.value = 0;
      } else {
        var type = this.typeOf(unit, item);
        symbol.value = this.evaluate(unit, item.value, scope, function (v) {
          if (B.isObjectRef(v) || v instanceof BArray || type.cls) throw new ConstFailure('Constant expression required', item.value);
          return item.typed ? B.coerce(type.type, v) : v;
        });
      }
      symbol.state = 2;
      return symbol.value;
    }

    constant(unit, node, scope) {
      var self = this;
      switch (node.kind) {
        case 'Literal': return node.value;
        case 'Paren': return this.constant(unit, node.value, scope);
        case 'Unary': {
          var v = this.constant(unit, node.operand, scope);
          if (node.op === '-') return B.ops.neg(v);
          if (node.op === 'not') return B.ops.not(v);
          return B.toNumber(v);
        }
        case 'Binary': {
          var left = this.constant(unit, node.left, scope);
          var right = this.constant(unit, node.right, scope);
          return B.ops[CONST_OPS[node.op]](left, right, unit.options.compareText);
        }
        case 'Member': {
          /* Colour.Red: a member of an Enum by its qualified name. */
          var owner = node.object && node.object.kind === 'Name' && node.object.args === null ? scope(node.object.name) : null;
          if (owner && owner.kind !== 'enum') {
            var sameName = this.findType(unit, node.object.name);
            if (sameName && sameName.kind === 'enum' && sameName.def.members.has(node.name.toLowerCase())) owner = sameName;
          }
          if (owner && owner.kind === 'enum' && node.args === null) {
            var member = owner.def.members.get(node.name.toLowerCase());
            if (!member) throw new ConstFailure('The Enum \'' + owner.def.name + '\' has no member \'' + node.name + '\'', node);
            return this.constantValue(member, function (name) { return self.moduleLookup(member.unit, name); });
          }
          /* In a trial compile the name before the dot may be an Enum of another module. */
          if (!owner && this.lenient && node.object && node.object.kind === 'Name' && node.object.args === null && node.args === null) throw new ConstUnknown();
          break;
        }
        case 'Name': {
          var key = node.name.toLowerCase();
          var symbol = scope(node.name);
          if (symbol) {
            if (symbol.kind !== 'const' || node.args) break;
            if (symbol.local) return this.constantValue(symbol, scope);
            return this.constantValue(symbol, symbol.owner ? this.classScope(symbol.owner) : function (name) { return self.moduleLookup(symbol.unit, name); });
          }
          var fn = B.builtins.functions.get(key);
          if (fn) {
            var args = (node.args || []).map(function (arg) {
              if (arg.name) throw new ConstFailure('Constant expression required', node);
              return arg.value ? self.constant(unit, arg.value, scope) : Missing;
            });
            if (!fn.pure || args.length < fn.min || args.length > fn.max) break;
            return fn.fn(args, null, unit.options);
          }
          var c = B.builtins.constants.get(key);
          if (c && !node.args) return c.value;
          if (this.lenient) throw new ConstUnknown();
          break;
        }
      }
      throw new ConstFailure('Constant expression required', node);
    }

    /** A BArray for a declared array variable: fixed when it has bounds, dynamic (unallocated) for "()". */
    newArray(unit, v, scope, cls) {
      var bounds = this.bounds(unit, v, scope);
      var type = this.typeOf(unit, v).type;
      var array;
      try {
        array = bounds ? new BArray(type, bounds.lb, bounds.ub, true) : new BArray(type);
      } catch (e) {
        if (!(e instanceof B.RuntimeError)) throw e;
        this.error(unit, e.message + ' in the bounds of \'' + v.name + '\'', v);
        array = new BArray(type);
      }
      array.cls = cls || null;
      return array;
    }

    /** Constant bounds of a declared fixed array, or null for a dynamic one. */
    bounds(unit, v, scope) {
      if (!v.dims || !v.dims.length) return null;
      var self = this;
      var lb = [];
      var ub = [];
      var whole = function (x) { return B.roundEven(B.toNumber(x)); };
      v.dims.forEach(function (d) {
        var low = d.lower ? self.evaluate(unit, d.lower, scope, whole) : unit.options.base;
        var high = self.evaluate(unit, d.upper, scope, whole);
        if (low === undefined) low = 0;
        if (high === undefined) high = low;
        if (high < low) {
          self.error(unit, 'The upper bound of \'' + v.name + '\' is below its lower bound', v);
          high = low;
        }
        lb.push(low);
        ub.push(high);
      });
      return { lb: lb, ub: ub };
    }

    /** Pass 3: instructions. Module code first, so that the variables it creates implicitly are known to the procedures. */
    generate(unit) {
      var init = new Procedure('(module)', unit);
      init.isModule = true;
      unit.init = init;
      new Generator(this, unit, init, unit.module.body, unit.module).run();
      var self = this;
      unit.procs.forEach(function (proc) {
        new Generator(self, unit, proc, proc.node.body, proc.node).run();
      });
      unit.classes.forEach(function (cls) { self.generateClass(unit, cls); });
    }

    /** The procedures of one class: its members, its constructor (made up when there is no Sub New) and the initialiser of its "As New" fields. */
    generateClass(unit, cls) {
      var self = this;
      cls.own.forEach(function (member) {
        if (member.kind === 'method') {
          new Generator(self, unit, member.proc, member.node.body, member.node).run();
        } else if (member.kind === 'property') {
          ['get', 'let', 'set'].forEach(function (a) {
            var accessor = member[a];
            if (accessor && accessor.owner === cls) new Generator(self, unit, accessor.proc, accessor.node.body, accessor.node).run();
          });
        }
      });
      if (cls.classInit) new Generator(this, unit, cls.classInit, cls.classInitNode.body, cls.classInitNode).run();
      if (cls.designInit) {
        var d = new Generator(this, unit, cls.designInit, [], cls.node);
        d.begin();
        d.designItems(cls.design, -1);
        d.end();
      }
      var ctorNode = cls.ctorNode;
      var endOfClass = { line: cls.node.endLine || cls.node.line, column: cls.node.endColumn || cls.node.column, endLine: cls.node.endLine, endColumn: cls.node.endColumn };
      new Generator(this, unit, cls.ctor, ctorNode ? ctorNode.body : [], ctorNode || endOfClass).run();
      if (cls.fieldInit) {
        var g = new Generator(this, unit, cls.fieldInit, [], cls.node);
        g.begin();
        cls.own.forEach(function (member) {
          if (member.kind !== 'field' || !member.symbol.isNew) return;
          var v = member.symbol.node;
          g.at(v);
          g.emit(OP.STMT);
          g.newObject(v.typeRef, v.newArgs, v, true);
          g.emit(OP.STFLD, member.symbol.slot, cls.fieldInit.meSlot);
        });
        g.end();
      }
    }
  }

  /* ---- Code generation for one procedure ------------------------------ */

  class Generator {
    constructor(linker, unit, proc, body, node) {
      this.linker = linker;
      this.unit = unit;
      this.proc = proc;
      this.cls = proc.cls || null;
      this.body = body;
      this.node = node;
      this.locals = new Map();
      this.labels = new Map();
      this.loops = [];
      this.withs = [];
      this.withTypes = [];
      this.line = node.line;
      this.column = node.column;
      this.exit = this.label();
      this.compareText = unit.options.compareText ? 1 : 0;
      /* For procedures with On Error: the statement being compiled, as where it starts and the label of what follows it. */
      this.track = false;
      this.nexts = null;
      this.stmtStart = 0;
      this.stmtNext = this.exit;
    }

    /* ---- Emitting ---- */

    error(message, node) {
      this.linker.error(this.unit, message, node || { line: this.line, column: this.column });
    }

    emit(op, a, b) {
      var p = this.proc;
      p.ops.push(op);
      p.a.push(a);
      p.b.push(b);
      p.lines.push(this.line);
      p.cols.push(this.column);
      if (this.track) {
        p.retry.push(this.stmtStart);
        this.nexts.push(this.stmtNext);
      }
      return p.ops.length - 1;
    }

    at(node) {
      this.line = node.line;
      this.column = node.column;
    }

    label() {
      return { target: -1, uses: [] };
    }

    jump(op, label) {
      label.uses.push(this.emit(op, label.target));
    }

    mark(label) {
      label.target = this.proc.ops.length;
      for (var i = 0; i < label.uses.length; i++) this.proc.a[label.uses[i]] = label.target;
    }

    slot(initial) {
      this.proc.localInit.push(initial);
      return this.proc.localInit.length - 1;
    }

    /** From here on, instructions belong to a statement that starts at the next instruction and is followed by next. */
    region(next) {
      this.stmtStart = this.proc.ops.length;
      this.stmtNext = next;
    }

    /* ---- Names ---- */

    declareLocal(name, symbol, node) {
      var key = name.toLowerCase();
      if (this.locals.has(key)) {
        this.error('\'' + name + '\' is already declared in this procedure', node);
        return false;
      }
      symbol.name = name;
      symbol.unit = this.unit;
      symbol.local = true;
      this.locals.set(key, symbol);
      return true;
    }

    /** The symbol a member of the enclosing class stands for when it is used by its bare name; null if this code may not use it. */
    memberSymbol(member) {
      var cls = this.cls;
      if (member.kind === 'property') {
        var visible = ['get', 'let', 'set'].some(function (a) {
          return member[a] && K.accessible(member[a].access, member[a].owner, cls);
        });
        return visible ? { kind: 'member', member: member } : null;
      }
      if (!K.accessible(member.access, member.owner, cls)) return null;
      if (member.kind === 'field' || member.kind === 'const') return member.symbol;
      return { kind: 'member', member: member };
    }

    lookup(name) {
      var key = name.toLowerCase();
      var symbol = this.locals.get(key);
      if (symbol) return symbol;
      var hostNames = null;
      if (this.cls !== null) {
        var member = this.cls.members.get(key);
        if (member) {
          symbol = this.memberSymbol(member);
          if (symbol) return symbol;
        }
        /* The names of child blocks (Page and Control blocks), which the host makes members of the host base object. */
        if (this.cls.children.has(key)) return { kind: 'hostmember', name: name };
        /* The members the host class says its objects have come before the names of the module. */
        hostNames = this.cls.hostClass ? this.linker.hostMembers(this.cls.hostClass) : null;
        if (hostNames !== null && hostNames.has(key)) return { kind: 'hostmember', name: name };
      }
      symbol = this.unit.symbols.get(key) || this.linker.publics.get(key) || this.unit.types.get(key) || this.linker.types.get(key);
      if (symbol) return symbol;
      var fn = B.builtins.functions.get(key);
      if (fn) return { kind: 'builtin', def: fn };
      var c = B.builtins.constants.get(key);
      if (c) return { kind: 'bconst', value: c.value };
      if (key === 'err') return ERR_SYMBOL;
      if (this.linker.isGlobal(name)) return { kind: 'global', name: name };
      /* In a class on top of a host class that does not list its members, a name nothing else explains is a member of the host base object. */
      if (this.cls !== null && this.cls.hostClass && hostNames === null && !this.unit.options.explicit) return { kind: 'hostmember', name: name };
      return null;
    }

    /**
     * An undeclared name used as a variable: a Variant of the procedure, or of the module in
     * module-level code (and then the module's procedures see it too). Under Option Explicit
     * it is an error, reported when linking, since only then are all names known.
     */
    implicit(name, node) {
      if (this.unit.options.explicit && !this.linker.lenient) this.error('Variable not defined: ' + name, node);
      var symbol;
      if (this.proc.isModule) {
        symbol = { kind: 'var', storage: 'module', arr: this.unit.vars, idx: this.unit.vars.length, type: T.VARIANT, isArray: false, name: name, unit: this.unit };
        this.unit.vars.push(undefined);
        this.unit.symbols.set(name.toLowerCase(), symbol);
      } else {
        symbol = { kind: 'var', storage: 'local', slot: this.slot(undefined), type: T.VARIANT, isArray: false, name: name, unit: this.unit, local: true };
        this.locals.set(name.toLowerCase(), symbol);
      }
      return symbol;
    }

    constScope() {
      var self = this;
      return function (name) {
        var key = name.toLowerCase();
        var symbol = self.locals.get(key);
        if (symbol) return symbol;
        if (self.cls !== null) {
          var member = self.cls.members.get(key);
          if (member) {
            symbol = self.memberSymbol(member);
            if (symbol) return symbol;
          }
        }
        return self.linker.moduleLookup(self.unit, name);
      };
    }

    /** Finds the labels of the body and whether it uses On Error (then the statement tables are kept). */
    scan() {
      var self = this;
      var proc = this.proc;
      walk(this.body, function (s) {
        if (s.kind === 'OnError') {
          self.track = true;
        } else if (s.kind === 'Label') {
          var key = s.name.toLowerCase();
          if (self.labels.has(key)) self.error('The label \'' + s.name + '\' is already defined in this procedure', s);
          else self.labels.set(key, self.label());
        }
      });
      if (this.track) {
        proc.retry = [];
        this.nexts = [];
      }
    }

    /** Pass over the body that declares parameters, locals, statics and local constants before any code is generated. */
    declareLocals() {
      var self = this;
      var proc = this.proc;
      var linker = this.linker;
      var scope = this.constScope();
      if (!proc.isModule) {
        proc.params.forEach(function (p) {
          var storage = p.byRef ? 'ref' : 'local';
          self.declareLocal(p.name, { kind: 'var', storage: storage, slot: self.slot(undefined), type: p.type, cls: p.cls, isArray: p.isArray || p.paramArray }, p.node);
        });
        if (proc.cls !== null) proc.meSlot = this.slot(null);
        if (proc.isFunction) {
          proc.retSlot = this.slot(B.defaults[proc.returnType]);
          this.declareLocal(proc.name, { kind: 'retvar', storage: 'local', slot: proc.retSlot, type: proc.returnType, cls: proc.returnCls, isArray: false, proc: proc }, this.node);
        }
        walk(this.body, function (s) {
          if (s.kind === 'Dim') {
            s.vars.forEach(function (v) {
              var isArray = v.dims !== null;
              var type = linker.typeOf(self.unit, v);
              var symbol = { kind: 'var', type: type.type, cls: type.cls, isArray: isArray, fixed: isArray && v.dims.length > 0, node: v };
              if (!self.declareLocal(v.name, symbol, v)) return;
              if (s.scope === 'static') {
                symbol.storage = 'static';
                symbol.arr = proc.statics;
                symbol.idx = proc.statics.length;
                proc.statics.push(isArray ? linker.newArray(self.unit, v, scope, type.cls) : B.defaults[type.type]);
              } else {
                symbol.storage = 'local';
                symbol.slot = self.slot(isArray ? null : B.defaults[type.type]);
                if (isArray) {
                  var bounds = linker.bounds(self.unit, v, scope);
                  self.emit(OP.NEWARR, { type: type.type, lb: bounds ? bounds.lb : null, ub: bounds ? bounds.ub : null, cls: type.cls }, symbol.slot);
                }
              }
            });
          } else if (s.kind === 'Const') {
            s.items.forEach(function (item) {
              var symbol = { kind: 'const', node: item, value: undefined, state: 0 };
              if (self.declareLocal(item.name, symbol, item)) linker.constantValue(symbol, scope);
            });
          }
        });
      }
      /* ReDim of a name that is declared nowhere declares it, as a dynamic array of this procedure. */
      walk(this.body, function (s) {
        if (s.kind !== 'ReDim') return;
        s.vars.forEach(function (v) {
          if (self.lookup(v.name)) return;
          var type = linker.typeOf(self.unit, v);
          if (proc.isModule) {
            var m = { kind: 'var', storage: 'module', arr: self.unit.vars, idx: self.unit.vars.length, type: type.type, cls: type.cls, isArray: true, fixed: false, name: v.name, unit: self.unit };
            var array = new BArray(type.type);
            array.cls = type.cls;
            self.unit.vars.push(array);
            self.unit.symbols.set(v.name.toLowerCase(), m);
          } else {
            var symbol = { kind: 'var', storage: 'local', slot: self.slot(null), type: type.type, cls: type.cls, isArray: true, fixed: false };
            self.declareLocal(v.name, symbol, v);
            self.emit(OP.NEWARR, { type: type.type, lb: null, ub: null, cls: type.cls }, symbol.slot);
          }
        });
      });
    }

    begin() {
      this.scan();
      this.declareLocals();
    }

    end() {
      var proc = this.proc;
      this.line = this.node.endLine || this.line;
      this.column = this.node.endColumn || this.column;
      this.mark(this.exit);
      /* "End Sub" of a procedure written out: a place a debugger can stop, on every way out, Exit included. */
      if (!proc.isModule && this.node.body && this.node.endLine) {
        this.stmtStart = proc.ops.length;
        this.stmtNext = this.exit;
        this.emit(OP.ENDLINE);
      }
      this.stmtStart = proc.ops.length;
      this.stmtNext = this.exit;
      this.emit(proc.noResult ? OP.RETN : OP.RET, proc.retSlot);
      if (this.track) proc.next = this.nexts.map(function (label) { return label.target; });
      this.locals.forEach(function (symbol) {
        if (symbol.kind === 'const') proc.names.push({ name: symbol.name, value: symbol.value });
        else if (symbol.storage === 'static') proc.names.push({ name: symbol.name, statics: symbol.idx });
        else proc.names.push({ name: symbol.name, slot: symbol.slot });
      });
      (this.unit.code || (this.unit.code = [])).push(proc);
    }

    run() {
      var proc = this.proc;
      var body = this.body;
      this.begin();
      if (this.cls !== null && proc === this.cls.ctor) body = this.constructorStart();
      if (proc.node && proc.node.abstract) this.emit(OP.RAISE, 438, proc.name);
      this.statements(body);
      this.end();
    }

    /**
     * The start of Sub New: the fields that are declared As New, then MyBase.New (the one the
     * body begins with, or one without arguments), then, in the class at the root of the chain,
     * the host base object and Class_Initialize of every class of the chain.
     * @returns the statements of the body that are still to be compiled
     */
    constructorStart() {
      var cls = this.cls;
      var proc = this.proc;
      var body = this.body;
      var first = body.length ? body[0] : null;
      var chained = first !== null && first.kind === 'CallStatement' && first.call.kind === 'Member' && first.call.object !== null &&
        first.call.object.kind === 'MyBase' && first.call.name.toLowerCase() === 'new';
      var args = chained ? (first.call.args || []) : [];
      var base = cls.base;
      this.emit(OP.CTORPRE, proc.meSlot);
      if (chained) {
        this.at(first);
        this.emit(OP.STMT);
      }
      if (base !== null) {
        if (!K.accessible(base.ctorAccess, base, cls)) {
          this.error('Sub New of the base class \'' + base.name + '\' is Private, so \'' + cls.name + '\' cannot be created', chained ? first :
            cls.ctorNode ? { line: cls.ctorNode.nameLine, column: cls.ctorNode.nameColumn } : { line: cls.node.nameLine, column: cls.node.nameColumn });
        }
        this.emit(OP.LDLOC, proc.meSlot);
        if (chained) {
          if (!this.matchArguments(base.ctor.params, args, first, base.name + '.New')) return body.slice(1);
        } else if (base.ctor.params.some(function (p) { return !p.optional && !p.paramArray; })) {
          /* A MyBase.New further down is reported where it stands, as not being the first statement; that says it all. */
          var misplaced = false;
          walk(body, function (s) {
            if (s.kind === 'CallStatement' && s.call.kind === 'Member' && s.call.object !== null && s.call.object.kind === 'MyBase' && s.call.name.toLowerCase() === 'new') misplaced = true;
          });
          if (!misplaced) this.error('Sub New of \'' + cls.name + '\' must begin with MyBase.New and its arguments: Sub New of the base class \'' + base.name + '\' has required parameters',
            cls.ctorNode ? { line: cls.ctorNode.nameLine, column: cls.ctorNode.nameColumn } : { line: cls.node.nameLine, column: cls.node.nameColumn });
          return body;
        } else {
          base.ctor.params.forEach(function (p) {
            if (p.paramArray) this.emit(OP.MKARRAY, 0);
            else this.emit(OP.CONST, Missing);
          }, this);
        }
        this.emit(OP.CALLM, base.ctor);
        this.emit(OP.POP);
      } else {
        if (chained && !cls.open) this.error('MyBase.New: the class \'' + cls.name + '\' has no base class', first);
        this.emit(OP.CTORROOT, proc.meSlot, this.plainArguments(args, first));
        this.emit(OP.CTORINIT, proc.meSlot);
      }
      return chained ? body.slice(1) : body;
    }

    /**
     * The content of a Page or Control block, in the order written. A property line assigns to a
     * member of the new object, exactly as Me.Name = value would; a child block has the host
     * make the child (ADDCHILD) and then applies its own lines to that object, which is kept in a
     * local slot meanwhile. parentSlot is that slot, or -1 at the top of the block.
     */
    designItems(items, parentSlot) {
      var self = this;
      items.forEach(function (item) {
        if (item.kind === 'Prop') {
          if (parentSlot < 0) {
            var me = { kind: 'Me', line: item.line, column: item.column };
            self.statement({
              kind: 'Assign', line: item.line, column: item.column, isSet: item.isSet, value: item.value,
              target: { kind: 'Member', object: me, name: item.name, args: null, line: item.line, column: item.column }
            });
          } else {
            self.at(item);
            self.emit(OP.STMT);
            self.emit(OP.LDLOC, parentSlot);
            self.value(item);
            self.emit(OP.MEMSET, self.access(item.name, null, { isSet: item.isSet }));
          }
          return;
        }
        var slot = self.slot(null);
        self.at(item);
        self.emit(OP.STMT);
        self.emit(OP.LDLOC, parentSlot < 0 ? self.proc.meSlot : parentSlot);
        self.emit(OP.ADDCHILD, { type: item.type, name: item.name, meSlot: self.proc.meSlot });
        self.emit(OP.STLOC, slot);
        self.designItems(item.items, slot);
      });
    }

    /* ---- Variables ---- */

    load(symbol) {
      if (symbol.storage === 'local') this.emit(OP.LDLOC, symbol.slot);
      else if (symbol.storage === 'ref') this.emit(OP.LDREF, symbol.slot);
      else if (symbol.storage === 'field') this.emit(OP.LDFLD, symbol.slot, this.proc.meSlot);
      else this.emit(OP.LDVAR, symbol.arr, symbol.idx);
    }

    /**
     * Stores the value on the stack. A ByRef parameter without a type may alias storage of any
     * declared type, so a store through it (STREFV) converts to the type of what it aliases.
     * A store to a WithEvents variable also moves its event handlers to the new object.
     */
    store(symbol) {
      if (symbol.withEvents) {
        var isField = symbol.storage === 'field';
        this.emit(OP.STWE, {
          arr: isField ? null : symbol.arr, idx: isField ? symbol.slot : symbol.idx, meSlot: isField ? this.proc.meSlot : -1,
          name: symbol.name, handlers: symbol.handlers || []
        });
      } else if (symbol.storage === 'local') this.emit(OP.STLOC, symbol.slot);
      else if (symbol.storage === 'ref') this.emit(symbol.type === T.VARIANT && !symbol.isArray ? OP.STREFV : OP.STREF, symbol.slot);
      else if (symbol.storage === 'field') this.emit(OP.STFLD, symbol.slot, this.proc.meSlot);
      else this.emit(OP.STVAR, symbol.arr, symbol.idx);
    }

    /** Pushes a reference to the variable's storage, which remembers the variable's declared type. */
    pushRef(symbol) {
      if (symbol.storage === 'local') {
        if (symbol.cls) this.emit(OP.REFLOCC, symbol.slot, symbol.cls);
        else this.emit(OP.REFLOC, symbol.slot, symbol.type);
      } else if (symbol.storage === 'ref') this.emit(OP.LDLOC, symbol.slot);
      else if (symbol.storage === 'field') this.emit(OP.REFFLD, { slot: symbol.slot, type: symbol.type, cls: symbol.cls || null }, this.proc.meSlot);
      else this.emit(OP.REFVAR, { arr: symbol.arr, idx: symbol.idx, type: symbol.type, cls: symbol.cls || null });
    }

    /** Conversion of the value on the stack for a Let assignment to storage of the given type. */
    letConversion(type, valueNode) {
      if (type === T.VARIANT && isPlain(valueNode)) return;
      this.emit(OP.CONV, type);
    }

    describeSymbol(symbol) {
      switch (symbol.kind) {
        case 'const': case 'bconst': return 'a constant';
        case 'proc': return 'a procedure';
        case 'builtin': return 'a built-in function';
        case 'class': return 'a class';
        case 'interface': return 'an interface';
        case 'enum': return 'an Enum';
        case 'err': return 'the Err object';
        case 'member': return symbol.member.kind === 'event' ? 'an event' : symbol.member.kind === 'property' ? 'a property' : 'a procedure';
        case 'hostmember': return 'a member of the host object';
        default: return 'a host object';
      }
    }

    /** The variable a name stands for when it is assigned to or used as a loop variable; null (after reporting) if it is not one. */
    variable(node, purpose) {
      var symbol = this.lookup(node.name);
      if (!symbol || symbol.kind === 'hostmember') return this.implicit(node.name, node);
      if (symbol.kind === 'var' || symbol.kind === 'retvar') return symbol;
      this.error('Cannot ' + purpose + ' \'' + node.name + '\': it is ' + this.describeSymbol(symbol), node);
      return null;
    }

    /* ---- Types known when linking (early binding) ---- */

    /** The descriptor for a type name used in New, TypeOf and the like; reports what is wrong and returns null when there is none. */
    typeNamed(ref, what) {
      var found = this.linker.findType(this.unit, ref.name);
      if (!found) {
        if (!this.linker.lenient) this.error('Unknown ' + what + ' \'' + ref.name + '\'', ref);
        return null;
      }
      return found;
    }

    /** The Default member's result type for a receiver of the given class, or null. */
    defaultResult(type) {
      if (!type || type.kind !== 'class' || !type.defaultMember) return null;
      return this.memberResult(type.defaultMember, true, false);
    }

    /** The declared class or interface of what a member yields: member(args) when called is true, else the member alone. */
    memberResult(member, called, hasArgs) {
      var proc;
      switch (member.kind) {
        case 'field': {
          var symbol = member.symbol;
          if (symbol.isArray) return hasArgs ? symbol.cls : null;
          return hasArgs ? this.defaultResult(symbol.cls) : symbol.cls;
        }
        case 'method':
          if (member.proc) return member.isFunction ? member.proc.returnCls : null;
          return member.cls || null;
        case 'property': {
          var get = member.get;
          if (!get) return null;
          proc = get.proc;
          var cls = proc ? proc.returnCls : get.cls;
          var count = proc ? proc.params.length : get.params.length;
          return hasArgs && count === 0 ? this.defaultResult(cls) : cls;
        }
      }
      return null;
    }

    /**
     * The declared class or interface of an expression, when it has one: a variable, parameter,
     * field or function result declared As a script class or interface, or Me. Null for
     * everything else, which is then late bound.
     */
    staticType(node) {
      var type;
      var symbol;
      switch (node.kind) {
        case 'Me': return this.cls;
        case 'Paren': return this.staticType(node.value);
        case 'New': {
          var found = this.linker.findType(this.unit, node.typeRef.name);
          return found && found.kind === 'class' ? found.def : null;
        }
        case 'Name':
          symbol = this.lookup(node.name);
          if (!symbol) return null;
          if (symbol.kind === 'var' || symbol.kind === 'retvar') {
            type = isStatic(symbol.cls) ? symbol.cls : null;
            if (symbol.kind === 'retvar' && node.args !== null) return type;
            if (symbol.isArray) return node.args !== null ? type : null;
            return node.args !== null ? this.defaultResult(type) : type;
          }
          if (symbol.kind === 'proc') return isStatic(symbol.proc.returnCls) ? symbol.proc.returnCls : null;
          if (symbol.kind === 'member') {
            type = this.memberResult(symbol.member, true, node.args !== null && node.args.length > 0);
            return isStatic(type) ? type : null;
          }
          return null;
        case 'Member': {
          if (node.object !== null && node.object.kind === 'MyBase') type = this.cls !== null ? this.cls.base : null;
          else type = node.object !== null ? this.staticType(node.object) : (this.withTypes.length ? this.withTypes[this.withTypes.length - 1] : null);
          if (!isStatic(type)) return null;
          var member = type.members.get(node.name.toLowerCase());
          if (!member) return null;
          type = this.memberResult(member, true, node.args !== null && node.args.length > 0);
          return isStatic(type) ? type : null;
        }
        case 'Index':
          type = this.defaultResult(this.staticType(node.object));
          return isStatic(type) ? type : null;
      }
      return null;
    }

    /**
     * Early binding: the receiver has a declared class or interface, so the member must exist
     * there and this code must be allowed to use it the way it does (usage: 'get', 'let' or 'set').
     * A class on top of a host class leaves names it does not have to run time.
     */
    checkMember(type, node, usage) {
      if (!isStatic(type)) return;
      var name = node.name;
      var member = type.members.get(name.toLowerCase());
      var hasArgs = node.args !== null && node.args.length > 0;
      var kind = type.kind === 'class' ? 'class' : 'interface';
      if (!member) {
        if (type.kind === 'class' && type.open) return;
        this.error('The ' + kind + ' \'' + type.name + '\' has no member \'' + name + '\'', node);
        return;
      }
      this.checkUse(member, type, node, usage, hasArgs);
    }

    /** Is the member, found in the class or interface type, usable here in this way? Reports if not. */
    checkUse(member, type, node, usage, hasArgs) {
      var cls = this.cls;
      var name = type.name + '.' + member.name;
      var assign = usage !== 'get';
      if (member.kind === 'event') {
        this.error('\'' + name + '\' is an event: it can be raised with RaiseEvent and handled through a WithEvents variable, nothing else', node);
        return;
      }
      if (member.kind === 'property') {
        var accessor = member[usage];
        /* name(args) = value can also mean: read the property, then assign to an element of what it returned. */
        if (assign && !accessor && hasArgs && member.get && this.paramCount(member.get) === 0) accessor = member.get;
        if (!accessor) {
          this.error('The property \'' + name + '\' ' + (usage === 'get' ? 'cannot be read: it has no Property Get' :
            usage === 'let' ? 'cannot be assigned to: it has no Property Let' : 'cannot be assigned with Set: it has no Property Set'), node);
          return;
        }
        if (accessor.owner && !K.accessible(accessor.access, accessor.owner, cls)) {
          this.error('\'' + name + '\' is ' + K.accessNames[accessor.access] + ' ' + (usage === 'get' ? 'for reading' : 'for assignment') + ' and cannot be used here', node);
        }
        return;
      }
      if (member.owner && member.owner.kind === 'class' && !K.accessible(member.access, member.owner, cls)) {
        this.error('\'' + name + '\' is ' + K.accessNames[member.access] + ' and cannot be used here', node);
        return;
      }
      if (assign && (member.kind === 'method' || member.kind === 'const')) {
        this.error('\'' + name + '\' is ' + (member.kind === 'const' ? 'a constant' : member.isFunction ? 'a Function' : 'a Sub') + ' and cannot be assigned to', node);
      }
    }

    paramCount(accessor) {
      return accessor.proc ? accessor.proc.params.length : accessor.params.length;
    }

    /** The operand of MEMGET, MEMSET and MEMLET: the member's name, who is asking (for Private and Protected), and the names of named arguments. */
    access(name, names, extra) {
      var acc = { name: name, key: name.toLowerCase(), from: this.cls, names: names || null, isSet: false, direct: null, hostOnly: false };
      if (extra) Object.assign(acc, extra);
      return acc;
    }

    /* ---- Statements ---- */

    statements(list) {
      for (var i = 0; i < list.length; i++) this.statement(list[i]);
    }

    statement(s) {
      var outerStart = this.stmtStart;
      var outerNext = this.stmtNext;
      var next = this.label();
      this.at(s);
      this.region(next);
      this.generate(s);
      this.mark(next);
      this.stmtStart = outerStart;
      this.stmtNext = outerNext;
    }

    generate(s) {
      switch (s.kind) {
        case 'Const': case 'Empty': return;
        case 'Dim': this.dimStatement(s); return;
        case 'Assign': this.emit(OP.STMT); this.assign(s); return;
        case 'CallStatement': this.emit(OP.STMT); this.callStatement(s); return;
        case 'If': this.ifStatement(s); return;
        case 'Select': this.emit(OP.STMT); this.select(s); return;
        case 'For': this.emit(OP.STMT); this.forLoop(s); return;
        case 'ForEach': this.emit(OP.STMT); this.forEach(s); return;
        case 'Do': this.doLoop(s); return;
        case 'While': this.whileLoop(s); return;
        case 'With': this.emit(OP.STMT); this.withBlock(s); return;
        case 'Exit': this.emit(OP.STMT); this.exitStatement(s); return;
        case 'End': this.emit(OP.STMT); this.emit(OP.END); return;
        case 'Stop': this.emit(OP.STMT); this.emit(OP.STOP); return;
        case 'Print': this.emit(OP.STMT); this.print(s); return;
        case 'ReDim': this.emit(OP.STMT); this.redim(s); return;
        case 'Erase': this.emit(OP.STMT); this.erase(s); return;
        case 'Label': this.mark(this.labels.get(s.name.toLowerCase())); return;
        case 'GoTo': this.emit(OP.STMT); this.goTo(OP.JMP, s); return;
        case 'OnError':
          this.emit(OP.STMT);
          if (s.mode === 'goto') this.goTo(OP.ONERRGO, s);
          else this.emit(OP.ONERR, s.mode === 'next' ? -1 : 0);
          return;
        case 'Resume':
          this.emit(OP.STMT);
          if (s.mode === 'label') this.goTo(OP.RESUMEL, s);
          else this.emit(OP.RESUME, s.mode === 'next' ? 1 : 0);
          return;
        case 'RaiseEvent': this.emit(OP.STMT); this.raiseEvent(s); return;
        case 'ErrorStatement':
          this.emit(OP.STMT);
          this.emit(OP.LDERR, 0);
          this.expression(s.value);
          this.emit(OP.MEMGET, this.access('Raise', null, { from: null }), 1);
          this.emit(OP.POP);
          return;
      }
      throw new Error('Unknown statement kind ' + s.kind);
    }

    /** GoTo, On Error GoTo and Resume with a label: all are an instruction whose operand is where the label stands. */
    goTo(op, s) {
      var label = this.labels.get(s.label.toLowerCase());
      if (!label) {
        this.error('The label \'' + s.label + '\' is not defined in this ' + (this.proc.isModule ? 'module-level code' : 'procedure'), { line: s.labelLine, column: s.labelColumn });
        return;
      }
      this.jump(op, label);
    }

    /** Dim name As New ClassName: the object is created where the declaration stands. */
    dimStatement(s) {
      var self = this;
      s.vars.forEach(function (v) {
        if (!v.isNew) return;
        var symbol = self.lookup(v.name);
        self.at(v);
        self.emit(OP.STMT);
        self.newObject(v.typeRef, v.newArgs, v, true);
        if (symbol && symbol.kind === 'var' && symbol.node === v) self.store(symbol);
        else self.emit(OP.POP);
      });
    }

    /**
     * New ClassName(arguments): the object, then its constructor, which finds the object below its
     * arguments and leaves nothing behind. Built-in classes take no arguments and have no constructor.
     */
    newObject(ref, args, node, declared) {
      /* For "As New" the declaration has already reported a name that is no type. */
      var found = declared ? this.linker.findType(this.unit, ref.name) : this.typeNamed(ref, 'class');
      if (!found) {
        this.emit(OP.CONST, null);
        return;
      }
      if (found.kind === 'native') {
        if (args.length) this.error('New ' + found.def.name + ' takes no arguments', node);
        this.emit(OP.NEWOBJ, found.def);
        return;
      }
      if (found.kind !== 'class') {
        this.error('\'' + ref.name + '\' is ' + (found.kind === 'interface' ? 'an interface' : found.kind === 'enum' ? 'an Enum' : 'a host type') +
          ' and cannot be created with New', ref);
        this.emit(OP.CONST, null);
        return;
      }
      var cls = found.def;
      if (cls.mustInherit) this.error('\'' + cls.name + '\' is MustInherit and cannot be created with New', ref);
      if (!K.accessible(cls.ctorAccess, cls, this.cls)) this.error('Sub New of \'' + cls.name + '\' is ' + K.accessNames[cls.ctorAccess] + ' and cannot be used here', ref);
      this.emit(OP.NEWOBJ, cls);
      if (!this.matchArguments(cls.ctor.params, args, node, cls.name + '.New')) return;
      this.emit(OP.CALLM, cls.ctor);
      if (cls.hostClass) this.emit(OP.ENDNEW);
    }

    raiseEvent(s) {
      var at = { line: s.nameLine, column: s.nameColumn };
      if (this.cls === null) {
        this.error('RaiseEvent can only be used inside a class', s);
        return;
      }
      var event = this.cls.members.get(s.name.toLowerCase());
      if (!event || event.kind !== 'event') {
        if (!(this.cls.open && this.linker.lenient)) this.error('\'' + s.name + '\' is not an event of the class \'' + this.cls.name + '\' or of its base classes', at);
        return;
      }
      this.emit(OP.CONST, EVENT_START);
      if (!this.matchArguments(event.params, s.args, s, event.name)) return;
      this.emit(OP.RAISEEV, { key: event.key, name: event.name, n: event.params.length, meSlot: this.proc.meSlot });
    }

    /** The expression of a Set or With: as any expression, except that the bare name Err means the object, not its number. */
    objectExpression(node) {
      if (node.kind === 'Name' && node.args === null && this.lookup(node.name) === ERR_SYMBOL) this.emit(OP.LDERR, 0);
      else this.expression(node);
    }

    assign(s) {
      var target = s.target;
      var usage = s.isSet ? 'set' : 'let';
      var names;
      if (target.kind === 'Member') {
        var extra = null;
        if (target.object !== null && target.object.kind === 'Name' && target.object.args === null && this.enumNamed(target.object.name, target.name)) {
          this.error('Cannot assign to \'' + target.object.name + '.' + target.name + '\': it is a constant', target);
          return;
        }
        if (target.object !== null && target.object.kind === 'MyBase') {
          extra = this.myBase(target, usage);
          if (!extra) return;
        } else {
          this.checkMember(target.object !== null ? this.staticType(target.object) : this.withType(), target, usage);
          this.memberObject(target);
        }
        this.memberStore(target, s, extra);
        return;
      }
      if (target.kind === 'Index') {
        this.expression(target.object);
        var count = this.plainArguments(target.args, target);
        this.value(s);
        this.emit(OP.STINDEX, count, this.storeFlag(s.isSet));
        return;
      }
      var symbol = this.lookup(target.name);
      if (symbol && (symbol.kind === 'member' || symbol.kind === 'hostmember')) {
        /* A property of this class, or a member of the host base object, by its bare name. */
        if (symbol.kind === 'member') this.checkUse(symbol.member, this.cls, target, usage, target.args !== null && target.args.length > 0);
        this.emit(OP.LDLOC, this.proc.meSlot);
        this.memberStore(target, s, null);
        return;
      }
      if (symbol === ERR_SYMBOL && target.args === null && !s.isSet) {
        this.emit(OP.LDERR, 0);
        this.expression(s.value);
        this.emit(OP.MEMSET, this.access('Number', null, { from: null }));
        return;
      }
      if (target.args !== null) {
        if (symbol && symbol.kind === 'var') {
          this.load(symbol);
        } else if (symbol && symbol.kind === 'global') {
          this.emit(OP.LDGLOBAL, symbol.name, 1);
        } else if (!symbol && !this.unit.options.explicit) {
          if (this.linker.lenient) this.emit(OP.LDGLOBAL, target.name, 1);
          else this.emit(OP.RAISE, 35, target.name);
        } else {
          if (!symbol) this.error('Sub or Function not defined: ' + target.name, target);
          else if (symbol.kind === 'builtin' && symbol.def.name === 'Mid') this.error('The Mid statement is not supported; build the string with Left, Mid and Right', target);
          else this.error('Cannot assign to \'' + target.name + '(...)\': it is not an array', target);
          return;
        }
        var argc = this.plainArguments(target.args, target);
        this.value(s);
        this.emit(OP.STINDEX, argc, this.storeFlag(s.isSet));
        return;
      }
      symbol = this.variable(target, 'assign to');
      if (!symbol) {
        this.expression(s.value);
        this.emit(OP.POP);
        return;
      }
      if (s.isSet) {
        if (symbol.isArray || (symbol.type !== T.VARIANT && symbol.type !== T.OBJECT)) {
          this.error('Set needs an Object or Variant variable; \'' + target.name + '\' is ' + (symbol.isArray ? 'an array' : B.typeNames[symbol.type]), target);
        }
        this.objectExpression(s.value);
        this.emit(OP.CHKSET);
        if (symbol.cls) this.emit(OP.CHKTYPE, symbol.cls);
        this.store(symbol);
        return;
      }
      if (symbol.isArray) {
        if (symbol.fixed) this.error('Cannot assign to the fixed-size array \'' + target.name + '\'', target);
        this.load(symbol);
        this.expression(s.value);
        this.emit(OP.ARRLET);
        return;
      }
      this.expression(s.value);
      this.letConversion(symbol.type, s.value);
      this.store(symbol);
    }

    /** The second operand of STINDEX: Let or Set, and inside a class also who is asking (for a Private Default member). */
    storeFlag(isSet) {
      if (this.cls === null) return isSet ? 1 : 0;
      return { isSet: isSet, from: this.cls };
    }

    /** The value of an assignment: for Set the bare name Err is the object. */
    value(s) {
      if (s.isSet) this.objectExpression(s.value);
      else this.expression(s.value);
    }

    /** The object is on the stack: target.name = value, or target.name(args) = value. */
    memberStore(target, s, extra) {
      var options = Object.assign({ isSet: s.isSet }, extra);
      if (target.args === null) {
        this.value(s);
        this.emit(OP.MEMSET, this.access(target.name, null, options));
      } else {
        var late = this.lateArguments(target.args);
        this.value(s);
        this.emit(OP.MEMLET, this.access(target.name, late.names, options), late.count);
      }
    }

    callStatement(s) {
      var call = s.call;
      if (call.kind === 'Name') this.name(call, true);
      else this.expression(call);
      this.emit(OP.POP);
    }

    ifStatement(s) {
      var end = this.label();
      for (var i = 0; i < s.branches.length; i++) {
        var branch = s.branches[i];
        var next = this.label();
        var body = this.label();
        this.at(branch);
        this.region(body);
        this.emit(OP.STMT);
        this.expression(branch.condition);
        this.jump(OP.JMPF, next);
        this.mark(body);
        this.statements(branch.body);
        if (i < s.branches.length - 1 || s.otherwise) this.jump(OP.JMP, end);
        this.mark(next);
      }
      if (s.otherwise) this.statements(s.otherwise);
      this.mark(end);
    }

    select(s) {
      var value = this.slot(undefined);
      var end = this.label();
      var self = this;
      var bodies = s.cases.map(function () { return self.label(); });
      var otherwise = this.label();
      /* A failed Select Case expression continues with the first statement of the first Case. */
      this.stmtNext = bodies.length ? bodies[0] : otherwise;
      this.expression(s.value);
      this.emit(OP.STLOC, value);
      s.cases.forEach(function (c, index) {
        var body = bodies[index];
        var next = self.label();
        self.at(c);
        self.region(body);
        c.tests.forEach(function (test) {
          self.emit(OP.LDLOC, value);
          if (test.kind === 'value') {
            self.expression(test.value);
            self.emit(OP.EQ, self.compareText);
          } else if (test.kind === 'is') {
            self.expression(test.value);
            self.emit(BINARY_OPS[test.op], self.compareText);
          } else {
            self.expression(test.lower);
            self.emit(OP.GE, self.compareText);
            self.emit(OP.LDLOC, value);
            self.expression(test.upper);
            self.emit(OP.LE, self.compareText);
            self.emit(OP.AND);
          }
          self.jump(OP.JMPT, body);
        });
        self.jump(OP.JMP, next);
        self.mark(body);
        self.statements(c.body);
        self.jump(OP.JMP, end);
        self.mark(next);
      });
      this.mark(otherwise);
      if (s.otherwise) this.statements(s.otherwise);
      this.mark(end);
    }

    forLoop(s) {
      var symbol = this.variable(s.variable, 'use as a loop variable');
      if (symbol && symbol.isArray) {
        this.error('The loop variable \'' + s.variable.name + '\' is an array', s.variable);
        symbol = null;
      }
      if (!symbol) symbol = { kind: 'var', storage: 'local', slot: this.slot(undefined), type: T.VARIANT };
      /*
       * The limit is NaN until the header has been evaluated completely. If the body is entered
       * without that (the header failed under Resume Next, or a GoTo jumped in), it runs once
       * and its Next, finding no limit, ends the loop.
       */
      var limit = this.slot(NaN);
      var top = this.label();
      var exit = this.label();
      var body = this.label();
      var constantStep = !s.step ? 1 : (s.step.kind === 'Literal' && typeof s.step.value === 'number' ? s.step.value : null);
      var step = constantStep === null ? this.slot(0) : -1;

      this.stmtNext = body;
      this.emit(OP.CONST, NaN);
      this.emit(OP.STLOC, limit);
      this.expression(s.from);
      this.letConversion(symbol.type, s.from);
      this.expression(s.to);
      this.emit(OP.TONUM);
      if (step >= 0) {
        this.expression(s.step);
        this.emit(OP.TONUM);
        this.emit(OP.STLOC, step);
      }
      this.emit(OP.STLOC, limit);
      this.store(symbol);

      this.mark(top);
      this.load(symbol);
      this.emit(OP.LDLOC, limit);
      if (constantStep !== null && constantStep >= 0) {
        this.jump(OP.FORUP, exit);
      } else {
        if (step >= 0) this.emit(OP.LDLOC, step);
        else this.emit(OP.CONST, constantStep);
        this.jump(OP.FORTEST, exit);
      }
      this.mark(body);
      var bodyStart = this.proc.ops.length;
      this.loops.push({ kind: 'for', exit: exit });
      this.statements(s.body);
      this.loops.pop();

      this.line = s.endLine || s.line;
      this.column = s.endColumn || s.column;
      this.region(exit);
      this.emit(OP.STMT);
      if (constantStep !== null && (symbol.storage === 'local' || symbol.storage === 'module' || symbol.storage === 'static') && !symbol.withEvents) {
        /* The usual case in one instruction: add the step, store, and go round again if still within the limit. */
        var isLocal = symbol.storage === 'local';
        this.emit(OP.FORNEXT, {
          arr: isLocal ? null : symbol.arr, idx: isLocal ? symbol.slot : symbol.idx,
          limit: limit, step: constantStep, type: symbol.type
        }, bodyStart);
      } else {
        this.load(symbol);
        if (step >= 0) this.emit(OP.LDLOC, step);
        else this.emit(OP.CONST, constantStep);
        this.emit(OP.ADD);
        if (symbol.type !== T.VARIANT) this.emit(OP.CONV, symbol.type);
        this.store(symbol);
        this.jump(OP.JMP, top);
      }
      this.mark(exit);
    }

    forEach(s) {
      var symbol = this.variable(s.variable, 'use as a loop variable');
      if (symbol && symbol.isArray) {
        this.error('The loop variable \'' + s.variable.name + '\' is an array', s.variable);
        symbol = null;
      }
      if (symbol && symbol.type !== T.VARIANT && symbol.type !== T.OBJECT) {
        this.error('The variable of For Each must be a Variant or an Object; \'' + s.variable.name + '\' is ' + B.typeNames[symbol.type], s.variable);
      }
      if (!symbol) symbol = { kind: 'var', storage: 'local', slot: this.slot(undefined), type: T.VARIANT };
      var state = this.slot(undefined);
      var top = this.label();
      var exit = this.label();
      var body = this.label();
      this.stmtNext = body;
      /* No state until the header has been evaluated: see FENEXT, and the note in forLoop. */
      this.emit(OP.CONST, undefined);
      this.emit(OP.STLOC, state);
      this.expression(s.collection);
      this.emit(OP.FEINIT);
      this.emit(OP.STLOC, state);
      this.mark(top);
      this.emit(OP.LDLOC, state);
      this.jump(OP.FENEXT, exit);
      if (symbol.type !== T.VARIANT) this.emit(OP.CONVARG, symbol.type);
      if (symbol.cls) this.emit(OP.CHKTYPE, symbol.cls);
      this.store(symbol);
      this.mark(body);
      this.loops.push({ kind: 'for', exit: exit });
      this.statements(s.body);
      this.loops.pop();
      this.line = s.endLine || s.line;
      this.column = s.endColumn || s.column;
      this.region(exit);
      this.emit(OP.STMT);
      this.jump(OP.JMP, top);
      this.mark(exit);
      this.emit(OP.CONST, undefined);
      this.emit(OP.STLOC, state);
    }

    doLoop(s) {
      var top = this.label();
      var exit = this.label();
      var body = this.label();
      this.mark(top);
      this.region(body);
      this.emit(OP.STMT);
      if (s.pre) {
        this.expression(s.pre.condition);
        this.jump(s.pre.until ? OP.JMPT : OP.JMPF, exit);
      }
      this.mark(body);
      this.loops.push({ kind: 'do', exit: exit });
      this.statements(s.body);
      this.loops.pop();
      this.line = s.endLine || s.line;
      this.column = s.endColumn || s.column;
      this.region(exit);
      this.emit(OP.STMT);
      if (s.post) {
        this.expression(s.post.condition);
        this.jump(s.post.until ? OP.JMPF : OP.JMPT, top);
      } else {
        this.jump(OP.JMP, top);
      }
      this.mark(exit);
    }

    whileLoop(s) {
      var top = this.label();
      var exit = this.label();
      var body = this.label();
      this.mark(top);
      this.region(body);
      this.emit(OP.STMT);
      this.expression(s.condition);
      this.jump(OP.JMPF, exit);
      this.mark(body);
      this.loops.push({ kind: 'while', exit: exit });
      this.statements(s.body);
      this.loops.pop();
      this.line = s.endLine || s.line;
      this.column = s.endColumn || s.column;
      this.region(exit);
      this.emit(OP.STMT);
      this.jump(OP.JMP, top);
      this.mark(exit);
    }

    withBlock(s) {
      var object = this.slot(undefined);
      var body = this.label();
      this.stmtNext = body;
      this.objectExpression(s.object);
      this.emit(OP.STLOC, object);
      this.mark(body);
      this.withs.push(object);
      this.withTypes.push(this.staticType(s.object));
      this.statements(s.body);
      this.withs.pop();
      this.withTypes.pop();
    }

    withType() {
      return this.withTypes.length ? this.withTypes[this.withTypes.length - 1] : null;
    }

    exitStatement(s) {
      if (s.what === 'sub' || s.what === 'function' || s.what === 'property') {
        var ok = !this.proc.isModule && this.proc.kind === s.what;
        var word = s.what === 'sub' ? 'Sub' : s.what === 'function' ? 'Function' : 'Property';
        if (!ok) this.error('Exit ' + word + ' is only allowed inside a ' + word, s);
        this.jump(OP.JMP, this.exit);
        return;
      }
      for (var i = this.loops.length - 1; i >= 0; i--) {
        if (this.loops[i].kind === s.what) {
          this.jump(OP.JMP, this.loops[i].exit);
          return;
        }
      }
      this.error(s.what === 'for' ? 'Exit For is only allowed inside For ... Next' : 'Exit Do is only allowed inside Do ... Loop', s);
    }

    print(s) {
      for (var i = 0; i < s.items.length; i++) {
        var item = s.items[i];
        if (item.tab) {
          this.emit(OP.PRINT, 1);
        } else {
          this.expression(item.value);
          this.emit(OP.PRINT, 0);
        }
      }
      if (!s.open) this.emit(OP.PRINT, 2);
    }

    redim(s) {
      var self = this;
      s.vars.forEach(function (v) {
        var symbol = self.lookup(v.name);
        if (!symbol || symbol.kind !== 'var' || (!symbol.isArray && symbol.type !== T.VARIANT)) {
          self.error('ReDim needs a dynamic array or a Variant; \'' + v.name + '\' is not one', v);
          return;
        }
        if (symbol.fixed) {
          self.error('\'' + v.name + '\' was declared with fixed bounds and cannot be resized; declare it as ' + v.name + '() to use ReDim', v);
          return;
        }
        self.load(symbol);
        v.dims.forEach(function (d) {
          if (d.lower) self.expression(d.lower);
          else self.emit(OP.CONST, self.unit.options.base);
          self.expression(d.upper);
        });
        var type = self.linker.typeOf(self.unit, v);
        self.emit(OP.REDIM, v.dims.length, { preserve: s.preserve, type: type.type, cls: type.cls });
        self.store(symbol);
      });
    }

    erase(s) {
      var self = this;
      s.targets.forEach(function (target) {
        var symbol = self.lookup(target.name);
        if (!symbol || symbol.kind !== 'var' || (!symbol.isArray && symbol.type !== T.VARIANT)) {
          self.error('Erase needs an array; \'' + target.name + '\' is not one', target);
          return;
        }
        self.load(symbol);
        self.emit(OP.ERASE);
      });
    }

    /* ---- Expressions ---- */

    expression(node) {
      switch (node.kind) {
        case 'Literal':
          this.emit(OP.CONST, node.value);
          return;
        case 'Paren':
          this.expression(node.value);
          return;
        case 'Unary':
          this.expression(node.operand);
          this.emit(node.op === '-' ? OP.NEG : node.op === 'not' ? OP.NOT : OP.TONUM);
          return;
        case 'Binary':
          this.expression(node.left);
          this.expression(node.right);
          this.emit(BINARY_OPS[node.op], TAKES_COMPARE[node.op] ? this.compareText : undefined);
          return;
        case 'Name':
          this.name(node, false);
          return;
        case 'Member':
          this.member(node);
          return;
        case 'Index':
          this.expression(node.object);
          this.emit(OP.INDEX, this.plainArguments(node.args, node), this.cls);
          return;
        case 'Me':
          if (this.cls === null) {
            this.error('Me can only be used inside a class', node);
            this.emit(OP.CONST, null);
          } else {
            this.emit(OP.LDLOC, this.proc.meSlot);
          }
          return;
        case 'MyBase':
          this.error('MyBase can only be used to reach a member of the base class: MyBase.Member', node);
          this.emit(OP.CONST, null);
          return;
        case 'New':
          this.newObject(node.typeRef, node.args, node);
          return;
        case 'TypeOf': {
          this.expression(node.value);
          var found = node.typeRef.name.toLowerCase() === 'object' ? { kind: 'object', def: ANY_OBJECT } : this.typeNamed(node.typeRef, 'type');
          if (found && found.kind === 'enum') {
            this.error('TypeOf ... Is needs a class, an interface or a host type; \'' + node.typeRef.name + '\' is an Enum', node.typeRef);
            found = null;
          }
          this.emit(OP.TYPEOF, found ? found.def : ANY_OBJECT);
          return;
        }
      }
      throw new Error('Unknown expression kind ' + node.kind);
    }

    /** object.name or object.name(args) as a value (or as a call whose result the caller drops). */
    member(node) {
      var object = node.object;
      if (object !== null && object.kind === 'MyBase') {
        var extra = this.myBase(node, 'get');
        if (!extra) {
          this.emit(OP.CONST, undefined);
          return;
        }
        this.memberLoad(node, extra);
        return;
      }
      if (object !== null && object.kind === 'Name' && object.args === null) {
        var symbol = this.enumNamed(object.name, node.name);
        if (symbol) {
          /* Colour.Red */
          var constant = symbol.def.members.get(node.name.toLowerCase());
          if (!constant || node.args !== null) {
            this.error(constant ? '\'' + symbol.def.name + '.' + node.name + '\' is a constant, not a procedure or an array' :
              'The Enum \'' + symbol.def.name + '\' has no member \'' + node.name + '\'', node);
            this.emit(OP.CONST, 0);
          } else {
            this.emit(OP.CONST, this.linker.constantValue(constant, this.constScope()));
          }
          return;
        }
      }
      this.checkMember(object !== null ? this.staticType(object) : this.withType(), node, 'get');
      this.memberObject(node);
      this.memberLoad(node, null);
    }

    /**
     * The Enum that "name.member" refers to, if any. A variable may be called what an Enum is
     * called (Dim colour As Colour); then Colour.Red still means the member of the Enum.
     */
    enumNamed(name, member) {
      var symbol = this.lookup(name);
      if (symbol && symbol.kind === 'enum') return symbol;
      var type = this.linker.findType(this.unit, name);
      if (type && type.kind === 'enum' && type.def.members.has(member.toLowerCase())) return type;
      return null;
    }

    /** The object is on the stack: pushes the arguments, if any, and reads the member. */
    memberLoad(node, extra) {
      if (node.args === null) {
        this.emit(OP.MEMGET, this.access(node.name, null, extra), -1);
      } else {
        var late = this.lateArguments(node.args);
        this.emit(OP.MEMGET, this.access(node.name, late.names, extra), late.count);
      }
    }

    /**
     * MyBase.name: pushes Me and says how the member is to be found, without looking at overrides:
     * the member as the base class has it, or the host base object when the script base classes
     * do not have it. Returns null after reporting when there is no such member.
     */
    myBase(node, usage) {
      var cls = this.cls;
      var key = node.name.toLowerCase();
      if (cls === null) {
        this.error('MyBase can only be used inside a class', node);
        return null;
      }
      if (key === 'new') {
        this.error('MyBase.New must be the first statement of Sub New', node);
        return null;
      }
      var member = cls.base !== null ? cls.base.members.get(key) : undefined;
      if (!member) {
        if (!cls.open) {
          this.error(cls.base !== null ? 'The base class \'' + cls.base.name + '\' has no member \'' + node.name + '\'' :
            'MyBase: the class \'' + cls.name + '\' has no base class', node);
          return null;
        }
        this.emit(OP.LDLOC, this.proc.meSlot);
        return { hostOnly: true };
      }
      this.checkUse(member, cls.base, node, usage, node.args !== null && node.args.length > 0);
      var accessor = member.kind === 'property' ? member[usage] : member;
      if (accessor && accessor.abstract) {
        this.error('\'' + cls.base.name + '.' + node.name + '\' is MustOverride: there is no implementation to call', node);
        return null;
      }
      this.emit(OP.LDLOC, this.proc.meSlot);
      return { direct: member };
    }

    /** Pushes the object a member is taken from: the expression before the dot, or the enclosing With object. */
    memberObject(node) {
      if (node.object) {
        this.objectExpression(node.object);
      } else if (this.withs.length) {
        this.emit(OP.LDLOC, this.withs[this.withs.length - 1]);
      } else {
        this.error('\'.' + node.name + '\' can only be used inside With ... End With', node);
        this.emit(OP.CONST, null);
      }
    }

    /** Arguments passed as plain values (to arrays, host globals and unknown procedures); returns how many. */
    plainArguments(args, node) {
      for (var i = 0; i < args.length; i++) {
        var arg = args[i];
        if (arg.name) this.error('Named arguments can only be used with procedures written in BASIC and with members of objects', arg);
        if (arg.value) this.expression(arg.value);
        else this.emit(OP.CONST, Missing);
      }
      return args.length;
    }

    /**
     * Arguments for a member of an object. Which procedure will receive them is only known at
     * run time, so a variable or array element is passed as a reference in case the parameter
     * turns out to be ByRef, and the names of named arguments travel with the instruction.
     * @returns {{ count, names }} names is null when no argument is named
     */
    lateArguments(args) {
      var names = null;
      for (var i = 0; i < args.length; i++) {
        var arg = args[i];
        if (arg.name) {
          if (names === null) {
            names = [];
            for (var k = 0; k < i; k++) names.push(null);
          }
          names.push(arg.name.toLowerCase());
        } else if (names !== null) {
          this.error('A positional argument cannot follow a named argument', arg);
          names.push(null);
        }
        if (arg.value) this.lateArgument(arg.value);
        else this.emit(OP.CONST, Missing);
      }
      return { count: args.length, names: names };
    }

    lateArgument(node) {
      var symbol;
      if (node.kind === 'Name' && node.args === null) {
        symbol = this.lookup(node.name);
        if (!symbol && !this.linker.lenient) symbol = this.implicit(node.name, node);
        if (symbol && (symbol.kind === 'var' || symbol.kind === 'retvar') && !symbol.withEvents) {
          if (symbol.isArray) this.load(symbol);
          else this.pushRef(symbol);
          return;
        }
      } else if (node.kind === 'Name') {
        symbol = this.lookup(node.name);
        if (symbol && symbol.kind === 'var') {
          this.load(symbol);
          this.emit(OP.REFELEM, this.plainArguments(node.args, node), T.VARIANT);
          return;
        }
      } else if (node.kind === 'Index') {
        this.expression(node.object);
        this.emit(OP.REFELEM, this.plainArguments(node.args, node), T.VARIANT);
        return;
      }
      this.expression(node);
      if (!isPlain(node)) this.emit(OP.COPYARR);
    }

    /** A name, alone or with an argument list: variable, array element, constant, call. */
    name(node, asStatement) {
      var symbol = this.lookup(node.name);
      var args = node.args;
      if (!symbol) {
        if (args === null && !asStatement) {
          if (this.linker.lenient) this.emit(OP.LDGLOBAL, node.name, 0);
          else this.load(this.implicit(node.name, node));
          return;
        }
        var fileProcedure = Object.prototype.hasOwnProperty.call(FILE_PROCEDURES, node.name.toLowerCase()) ? FILE_PROCEDURES[node.name.toLowerCase()] : undefined;
        if (!this.linker.lenient) {
          if (fileProcedure) this.error(fileProcedure + ' is not supported yet (file statements)', node);
          else if (this.unit.options.explicit) this.error('Sub or Function not defined: ' + node.name, node);
        }
        this.emit(OP.CALLDYN, node.name, this.plainArguments(args || [], node));
        return;
      }
      switch (symbol.kind) {
        case 'retvar':
          if (args === null && !asStatement) this.load(symbol);
          else if (this.cls !== null) {
            /* The function's own name with arguments: a call to itself, found like any other member so that overrides apply. */
            this.emit(OP.LDLOC, this.proc.meSlot);
            this.memberLoad(node, null);
          } else this.call(symbol.proc, args || [], node);
          return;
        case 'var':
          this.load(symbol);
          if (args !== null) this.emit(OP.INDEX, this.plainArguments(args, node), this.cls);
          return;
        case 'const':
          if (args !== null || asStatement) this.error('\'' + node.name + '\' is a constant, not a procedure or an array', node);
          this.emit(OP.CONST, this.linker.constantValue(symbol, this.constScope()));
          return;
        case 'bconst':
          if (args !== null || asStatement) this.error('\'' + node.name + '\' is a constant, not a procedure or an array', node);
          this.emit(OP.CONST, symbol.value);
          return;
        case 'proc':
          this.call(symbol.proc, args || [], node);
          return;
        case 'builtin':
          this.builtin(symbol.def, args || [], node);
          return;
        case 'global':
          if (args === null) this.emit(OP.LDGLOBAL, symbol.name, 0);
          else this.emit(OP.CALLGLOBAL, symbol.name, this.plainArguments(args, node));
          return;
        case 'member':
          /* A method, property or event of this class by its bare name: the same as Me.name. */
          this.checkUse(symbol.member, this.cls, node, 'get', args !== null && args.length > 0);
          this.emit(OP.LDLOC, this.proc.meSlot);
          this.memberLoad(node, null);
          return;
        case 'hostmember':
          this.emit(OP.LDLOC, this.proc.meSlot);
          this.memberLoad(node, null);
          return;
        case 'err':
          if (args !== null || asStatement) this.error('Err is an object: use Err.Number, Err.Raise and so on', node);
          this.emit(OP.LDERR, 1);
          return;
        case 'class': case 'interface': case 'enum':
          this.error('\'' + node.name + '\' is ' + this.describeSymbol(symbol) + ', not a value' +
            (symbol.kind === 'class' ? '; create an object with New ' + node.name : symbol.kind === 'enum' ? '; use one of its members' : ''), node);
          this.emit(OP.CONST, undefined);
          return;
      }
      throw new Error('Unknown symbol kind ' + symbol.kind);
    }

    /** A call to a BASIC procedure of a module: arguments are matched to parameters here, so the callee finds one value per parameter. */
    call(proc, args, node) {
      if (this.matchArguments(proc.params, args, node, proc.name)) this.emit(OP.CALL, proc);
    }

    /**
     * Pushes one value per parameter for a call whose parameters are known: positional and
     * named arguments, Missing for omitted optional ones, the ParamArray gathered into an array.
     * When the arguments do not fit, the error is raised at run time instead (448, 449, 450).
     * @returns false when that error instruction was emitted in place of the arguments
     */
    matchArguments(params, args, node, name) {
      var last = params.length ? params[params.length - 1] : null;
      var fixed = last && last.paramArray ? params.length - 1 : params.length;
      var positional = [];
      var named = new Map();
      var problem = 0;
      var seenNamed = false;
      var i;
      for (i = 0; i < args.length; i++) {
        var arg = args[i];
        if (arg.name) {
          seenNamed = true;
          var index = -1;
          for (var k = 0; k < fixed; k++) {
            if (params[k].name.toLowerCase() === arg.name.toLowerCase()) index = k;
          }
          if (index < 0) problem = problem || 448;
          else if (named.has(index) || (index < positional.length && positional[index].value)) problem = problem || 450;
          else named.set(index, arg);
        } else if (seenNamed) {
          this.error('A positional argument cannot follow a named argument', arg);
        } else {
          positional.push(arg);
        }
      }
      if (positional.length > fixed && !(last && last.paramArray)) problem = problem || 450;
      for (i = 0; i < fixed && !problem; i++) {
        var given = (i < positional.length && positional[i].value ? positional[i] : null) || named.get(i) || null;
        if (!given && !params[i].optional) problem = 449;
      }
      if (problem) {
        this.emit(OP.RAISE, problem, problem === 448 ? undefined : name);
        return false;
      }
      for (i = 0; i < fixed; i++) {
        var supplied = (i < positional.length && positional[i].value ? positional[i] : null) || named.get(i) || null;
        if (supplied) this.argument(supplied.value, params[i]);
        else this.emit(OP.CONST, Missing);
      }
      if (last && last.paramArray) {
        var extra = 0;
        for (i = fixed; i < positional.length; i++, extra++) {
          if (positional[i].value) this.expression(positional[i].value);
          else this.emit(OP.CONST, Missing);
        }
        this.emit(OP.MKARRAY, extra);
      }
      return true;
    }

    /**
     * One argument. For a ByRef parameter, a variable or array element is passed as a reference,
     * except when parameter and variable both have a declared type and the two differ: then the
     * argument is a converted copy. (For elements, and for references passed on, the type of the
     * storage is only known at run time; REFELEM and the callee's binding apply the same rule.)
     */
    argument(node, param) {
      if (param.byRef) {
        if (node.kind === 'Name' && node.args === null) {
          var symbol = this.lookup(node.name);
          if (!symbol && !this.linker.lenient) symbol = this.implicit(node.name, node);
          if (symbol && (symbol.kind === 'var' || symbol.kind === 'retvar') && !symbol.withEvents) {
            if (symbol.isArray || param.isArray) {
              this.load(symbol);
              return;
            }
            if (param.type === T.VARIANT || symbol.type === T.VARIANT || (symbol.type === param.type && (symbol.cls || null) === (param.cls || null))) {
              this.pushRef(symbol);
              return;
            }
          }
        } else if (node.kind === 'Name' && !param.isArray) {
          var array = this.lookup(node.name);
          if (array && array.kind === 'var') {
            this.load(array);
            this.emit(OP.REFELEM, this.plainArguments(node.args, node), param.type);
            return;
          }
        } else if (node.kind === 'Index' && !param.isArray) {
          this.expression(node.object);
          this.emit(OP.REFELEM, this.plainArguments(node.args, node), param.type);
          return;
        }
        this.expression(node);
        if (!isPlain(node)) this.emit(OP.COPYARR);
        return;
      }
      this.expression(node);
    }

    builtin(def, args, node) {
      var i;
      if (args.some(function (arg) { return arg.name; })) {
        if (!def.params) {
          this.error(def.name + ' does not take named arguments', node);
          return;
        }
        var ordered = [];
        for (i = 0; i < args.length; i++) {
          var arg = args[i];
          if (!arg.name) {
            ordered[i] = arg;
            continue;
          }
          var index = def.params.indexOf(arg.name.toLowerCase());
          if (index < 0 || ordered[index]) {
            this.emit(OP.RAISE, index < 0 ? 448 : 450, def.name);
            return;
          }
          ordered[index] = arg;
        }
        args = [];
        for (i = 0; i < ordered.length; i++) args.push(ordered[i] || { name: null, value: null });
      }
      if (args.length < def.min || args.length > def.max) {
        this.emit(OP.RAISE, args.length < def.min ? 449 : 450, def.name);
        return;
      }
      for (i = 0; i < def.min; i++) {
        if (!args[i].value) {
          this.emit(OP.RAISE, 449, def.name);
          return;
        }
      }
      if (def.name === 'DoEvents') {
        this.emit(OP.YIELD);
        this.emit(OP.CONST, 0);
        return;
      }
      for (i = 0; i < args.length; i++) {
        if (args[i].value) this.expression(args[i].value);
        else this.emit(OP.CONST, Missing);
      }
      this.emit(def.host ? OP.CALLH : OP.CALLB, def, args.length);
    }
  }

  /* ---- Public API ----------------------------------------------------- */

  /**
   * Parses and checks one module.
   * @param {string} source
   * @param {{ name?: string }} [options] name is the script name used in error positions
   * @returns {Program}
   * @throws {BasicScript.CompileError} listing every problem found
   */
  function compile(source, options) {
    var name = (options && options.name) || 'Script';
    var parsed = B.parse(source, name);
    if (parsed.errors.length) {
      throw new B.CompileError(parsed.errors.map(function (e) {
        return { message: e.message, script: name, line: e.line, column: e.column };
      }));
    }
    var program = new Program(name, parsed.module);
    new Linker(null).link([program]);
    return program;
  }

  B.OP = OP;
  B.opNames = OP_NAMES;
  B.eventStart = EVENT_START;
  B.anyObject = ANY_OBJECT;
  B.Program = Program;
  B.Procedure = Procedure;
  B.Linker = Linker;
  B.compile = compile;
})(typeof globalThis !== 'undefined' ? globalThis : this);
