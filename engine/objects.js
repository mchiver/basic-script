/*
 * BasicScript: objects at run time.
 *
 * What the virtual machine needs to work with objects, kept out of its instruction loop:
 *   - Frame, and the binding of arguments to parameters (also for calls whose target is only
 *     known at run time: members of objects, runtime.call, event handlers);
 *   - instances of classes written in BASIC: creating them, finding members by name (which is
 *     what makes calls virtual), Private and Protected, the Default member, the host base object;
 *   - the built-in classes Collection and Dictionary, and the Err object;
 *   - events: WithEvents variables, RaiseEvent, and events that host objects raise.
 *
 * Nothing here recurses into BASIC code. A function that has to run a procedure pushes a Frame
 * on the thread and returns; the virtual machine carries on with that frame. The functions the
 * instruction loop calls (memberGet, memberSet, ...) work on thread.stack and thread.sp, which
 * the loop has brought up to date, and return undefined, or a promise the thread must wait for.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var H = B.host;
  var K = B.classes;
  var T = B.T;
  var BArray = B.BArray;
  var Ref = B.Ref;
  var Instance = B.Instance;
  var Missing = B.Missing;
  var Null = B.Null;
  var err = B.err;
  var coerce = B.coerce;
  var coerceArg = B.coerceArg;
  var isObjectRef = B.isObjectRef;
  var fromHost = H.fromHost;
  var toHost = H.toHost;
  var isThenable = H.isThenable;
  var OP = B.OP;
  var EVENT_START = B.eventStart;

  /* ---- Frames and arguments -------------------------------------------- */

  /**
   * One call of a procedure. base is where the operand stack stood when the frame was entered
   * (what an error handler unwinds to). handler is what On Error has set: -1 nothing, -2 Resume
   * Next, otherwise the instruction the handler starts at. While handling is true the procedure is
   * inside its handler, and errPc is the instruction of this frame that failed.
   */
  class Frame {
    constructor(proc, locals, base) {
      this.proc = proc;
      this.locals = locals;
      this.base = base;
      this.pc = 0;
      this.handler = -1;
      this.handling = false;
      this.errPc = 0;
    }
  }

  function deref(v) {
    return v instanceof Ref ? v.a[v.i] : v;
  }

  function values(args) {
    var out = new Array(args.length);
    for (var i = 0; i < args.length; i++) {
      var v = args[i];
      out[i] = v instanceof Ref ? v.a[v.i] : v;
    }
    return out;
  }

  /** An object handed to a parameter declared As a class, an interface or a host type must be one (or Nothing). */
  function checkClass(cls, v) {
    if (cls !== null && v !== null && !cls.has(v)) throw err(13);
    return v;
  }

  /** The value a parameter starts with, given what the caller supplied (Missing when omitted). */
  function bindParam(p, arg) {
    if (arg === Missing) {
      if (!p.optional) throw err(449, p.name);
      var value = p.hasDefault ? p.defaultValue : (p.type === 0 ? Missing : B.defaults[p.type]);
      return p.byRef ? new Ref([value], 0, p.type, p.cls) : value;
    }
    if (p.byRef) {
      if (arg instanceof Ref) {
        /* Same type, or an untyped parameter: alias. Untyped storage behind a typed parameter: alias
           too, after converting what it holds. Two different declared types: a converted copy. */
        if (p.type === 0 || p.isArray) return arg;
        if (arg.t === p.type && (p.type !== 10 || arg.c === p.cls)) return arg;
        if (arg.t !== 0) return new Ref([checkClass(p.cls, coerceArg(p.type, arg.a[arg.i]))], 0, p.type, p.cls);
        arg.a[arg.i] = checkClass(p.cls, coerceArg(p.type, arg.a[arg.i]));
        return arg;
      }
      if (p.isArray) {
        if (!(arg instanceof BArray)) throw err(13);
        return new Ref([arg], 0, 0);
      }
      return new Ref([checkClass(p.cls, coerceArg(p.type, arg))], 0, p.type, p.cls);
    }
    if (p.paramArray) return arg;
    var v = coerceArg(p.type, arg instanceof Ref ? arg.a[arg.i] : arg);
    if (p.cls !== null) checkClass(p.cls, v);
    return v instanceof BArray ? v.clone() : v;
  }

  /**
   * A value stored through an untyped ByRef parameter into storage with a declared type:
   * the rule of that type applies, and only Object storage takes an object reference.
   */
  function storeThrough(ref, value) {
    if (isObjectRef(value)) {
      if (ref.t !== 10) throw err(13);
      return checkClass(ref.c, value);
    }
    return coerce(ref.t, value);
  }

  /**
   * Puts named arguments in the order of the parameters. names has one entry per argument,
   * null for a positional one. @returns the arguments by position, Missing where none was given
   */
  function arrange(paramNames, fixed, args, names, procName) {
    var out = [];
    for (var i = 0; i < args.length; i++) {
      if (names[i] === null) {
        out.push(args[i]);
        continue;
      }
      var index = -1;
      for (var k = 0; k < fixed; k++) {
        if (paramNames[k] === names[i]) index = k;
      }
      if (index < 0) throw err(448, names[i]);
      while (out.length <= index) out.push(Missing);
      if (out[index] !== Missing) throw err(450, procName);
      out[index] = args[i];
    }
    return out;
  }

  function paramNames(proc) {
    if (!proc.paramKeys) proc.paramKeys = proc.params.map(function (p) { return p.name.toLowerCase(); });
    return proc.paramKeys;
  }

  /**
   * Locals for a call whose arguments were not matched to parameters at compile time
   * (members of objects, runtime.call, event handlers). An argument may be a Ref, so that a
   * ByRef parameter can alias the caller's variable. names, if given, are those of named arguments.
   */
  function bindDynamic(proc, args, names) {
    var params = proc.params;
    var locals = proc.localInit.slice();
    var last = params.length ? params[params.length - 1] : null;
    var fixed = last && last.paramArray ? params.length - 1 : params.length;
    if (names) args = arrange(paramNames(proc), fixed, args, names, proc.name);
    if (args.length > fixed && !(last && last.paramArray)) throw err(450, proc.name);
    for (var i = 0; i < fixed; i++) {
      locals[i] = bindParam(params[i], i < args.length ? args[i] : Missing);
    }
    if (last && last.paramArray) {
      locals[fixed] = BArray.from(values(args.slice(fixed)).map(function (v) { return v instanceof BArray ? v.clone() : v; }), 0);
    }
    return locals;
  }

  /** Pushes a frame for proc with Me being me; the virtual machine runs it next. */
  function pushCall(rt, thread, proc, me, args, names) {
    if (thread.frames.length >= rt.maxCallDepth) throw err(28);
    var locals = bindDynamic(proc, args, names);
    if (proc.meSlot >= 0) locals[proc.meSlot] = me;
    thread.frames.push(new Frame(proc, locals, thread.sp));
  }

  /* ---- Small procedures the engine makes up ---------------------------- */

  var STUB_UNIT = { name: '', options: { explicit: false, base: 0, compareText: false } };

  /** A hidden procedure from a list of [opcode, a, b]: it never shows in call stacks or error positions. */
  function stub(instructions, slots) {
    var proc = new B.Procedure('(engine)', STUB_UNIT);
    proc.hidden = true;
    proc.localInit = new Array(slots || 0).fill(undefined);
    instructions.forEach(function (ins) {
      proc.ops.push(ins[0]);
      proc.a.push(ins[1]);
      proc.b.push(ins[2]);
      proc.lines.push(0);
      proc.cols.push(0);
    });
    return proc;
  }

  var indexStubs = [];
  var storeStubs = [[], []];

  /** What runs after a call whose result is then indexed: obj.Items(1) where Items takes no parameters. */
  function indexStub(n) {
    if (!indexStubs[n]) indexStubs[n] = stub([[OP.SPREAD, 0], [OP.INDEX, n, null], [OP.RETV]], 2);
    return indexStubs[n];
  }

  /** The same for obj.Items(1) = value. */
  function storeStub(n, isSet) {
    var list = storeStubs[isSet ? 1 : 0];
    if (!list[n]) list[n] = stub([[OP.SPREAD, 0], [OP.LDLOC, 1], [OP.STINDEX, n, isSet ? 1 : 0], [OP.RETN]], 2);
    return list[n];
  }

  /** Calls proc (a Function or Property Get without parameters) and then applies args to what it returns. */
  function pushCallThenIndex(rt, thread, proc, me, args) {
    var frame = new Frame(indexStub(args.length), [args, undefined], thread.sp);
    thread.frames.push(frame);
    try {
      pushCall(rt, thread, proc, me, [], null);
    } catch (e) {
      thread.frames.pop();
      throw e;
    }
  }

  function pushCallThenStore(rt, thread, proc, me, args, value, isSet) {
    var frame = new Frame(storeStub(args.length, isSet), [args, value], thread.sp);
    thread.frames.push(frame);
    try {
      pushCall(rt, thread, proc, me, [], null);
    } catch (e) {
      thread.frames.pop();
      throw e;
    }
  }

  /* ---- Built-in classes ------------------------------------------------ */

  function given(a, i) {
    return i < a.length && a[i] !== Missing;
  }

  function stored(v) {
    return v instanceof BArray ? v.clone() : v;
  }

  /** VB's Collection: items in order, 1-based, each with an optional text key that ignores case. */
  class Collection {
    constructor() {
      this.items = [];
      this.keys = [];
      this.byKey = null;
    }

    find(key) {
      if (this.byKey === null) {
        this.byKey = new Map();
        for (var i = 0; i < this.keys.length; i++) {
          if (this.keys[i] !== undefined) this.byKey.set(this.keys[i], i);
        }
      }
      var at = this.byKey.get(key.toLowerCase());
      return at === undefined ? -1 : at;
    }

    /** The position (from 0) of the item given by index or key. */
    locate(which) {
      if (which === Missing) throw err(449);
      if (typeof which === 'string') {
        var at = this.find(which);
        if (at < 0) throw err(5);
        return at;
      }
      if (which === null || (typeof which === 'object' && isObjectRef(which)) || which instanceof BArray || which === Null) throw err(13);
      var n = B.roundEven(B.toNumber(which));
      if (!(n >= 1 && n <= this.items.length)) throw err(9);
      return n - 1;
    }

    add(item, key, before, after) {
      if (item === Missing) throw err(449);
      var k;
      if (key !== undefined && key !== Missing) {
        if (typeof key !== 'string') throw err(13);
        k = key.toLowerCase();
        if (this.find(key) >= 0) throw err(457);
      }
      var hasBefore = before !== undefined && before !== Missing;
      var hasAfter = after !== undefined && after !== Missing;
      if (hasBefore && hasAfter) throw err(5);
      var at = this.items.length;
      if (hasBefore) at = this.locate(before);
      else if (hasAfter) at = this.locate(after) + 1;
      if (at === this.items.length) {
        this.items.push(stored(item));
        this.keys.push(k);
        if (k !== undefined && this.byKey !== null) this.byKey.set(k, at);
      } else {
        this.items.splice(at, 0, stored(item));
        this.keys.splice(at, 0, k);
        this.byKey = null;
      }
    }

    item(which) {
      return this.items[this.locate(which)];
    }

    remove(which) {
      var at = this.locate(which);
      this.items.splice(at, 1);
      this.keys.splice(at, 1);
      this.byKey = null;
    }
  }

  /** What a Dictionary files a key under: text and numbers are different keys; text may ignore case. */
  function dictionaryKey(key, text) {
    switch (typeof key) {
      case 'string': return 's' + (text ? key.toLowerCase() : key);
      case 'number': return key;
      case 'boolean': return key ? -1 : 0;
      case 'undefined': return 'e';
    }
    if (key instanceof B.DateValue) return 'd' + key.v;
    if (key === Null || key === Missing || key instanceof BArray) throw err(13);
    return key;
  }

  /** A Dictionary, modelled on the Scripting Dictionary: keys in insertion order. */
  class Dictionary {
    constructor() {
      this.map = new Map();
      this.text = false;
    }

    add(key, item) {
      if (key === Missing || item === Missing) throw err(449);
      var k = dictionaryKey(key, this.text);
      if (this.map.has(k)) throw err(457);
      this.map.set(k, { key: key, value: stored(item) });
    }

    get(key) {
      var k = dictionaryKey(key, this.text);
      var entry = this.map.get(k);
      if (!entry) {
        entry = { key: key, value: undefined };
        this.map.set(k, entry);
      }
      return entry.value;
    }

    set(key, value) {
      var k = dictionaryKey(key, this.text);
      var entry = this.map.get(k);
      if (entry) entry.value = stored(value);
      else this.map.set(k, { key: key, value: stored(value) });
    }

    keyList() {
      return Array.from(this.map.values(), function (entry) { return entry.key; });
    }

    itemList() {
      return Array.from(this.map.values(), function (entry) { return entry.value; });
    }
  }

  /** The Err object. There is one for all scripts; what it shows is the error state of the thread that asks. */
  class ErrObject {}

  var errObject = Object.freeze(new ErrObject());

  /** The error state of one thread. */
  class ErrState {
    constructor() {
      this.number = 0;
      this.description = '';
      this.source = '';
      this.line = 0;
    }

    clear() {
      this.number = 0;
      this.description = '';
      this.source = '';
      this.line = 0;
    }

    /** Filled in from a RuntimeError that has been given its position. */
    set(error) {
      this.number = error.number;
      this.description = error.message;
      this.source = error.source !== undefined ? error.source : (error.script || '');
      this.line = error.line || 0;
    }
  }

  function raise(a) {
    var number;
    try {
      number = B.toLong(a[0]);
    } catch (e) {
      if (e instanceof B.RuntimeError && e.number === 6) throw err(5);
      throw e;
    }
    if (number === 0) throw err(5);
    var description = given(a, 2) ? B.toStr(a[2]) : (B.errorMessages[number] || 'Application-defined or object-defined error');
    var error = new B.RuntimeError(number, null, description);
    if (given(a, 1)) error.source = B.toStr(a[1]);
    throw error;
  }

  function assignable(value, isSet) {
    if (isSet) {
      if (!isObjectRef(value)) throw err(424);
    } else if (isObjectRef(value)) {
      throw err(13);
    }
    return value;
  }

  /*
   * The members of the built-in classes: name -> { params, min, fn, set, let }.
   *   fn(self, args, thread)         reading or calling; args by position, Missing where omitted
   *   set(self, value, thread)       self.name = value
   *   let(self, args, value, isSet)  self.name(args) = value
   */
  var COLLECTION = {
    add: { params: ['item', 'key', 'before', 'after'], min: 1, fn: function (c, a) { c.add(a[0], a[1], a[2], a[3]); return undefined; } },
    item: { params: ['index'], min: 1, fn: function (c, a) { return c.item(a[0]); } },
    count: { params: [], min: 0, fn: function (c) { return c.items.length; } },
    remove: { params: ['index'], min: 1, fn: function (c, a) { c.remove(a[0]); return undefined; } }
  };

  var DICTIONARY = {
    add: { params: ['key', 'item'], min: 2, fn: function (d, a) { d.add(a[0], a[1]); return undefined; } },
    item: {
      params: ['key'], min: 1,
      fn: function (d, a) { return d.get(a[0]); },
      'let': function (d, a, value, isSet) { d.set(a[0], assignable(value, isSet)); }
    },
    exists: { params: ['key'], min: 1, fn: function (d, a) { return d.map.has(dictionaryKey(a[0], d.text)); } },
    remove: {
      params: ['key'], min: 1,
      fn: function (d, a) {
        if (!d.map.delete(dictionaryKey(a[0], d.text))) throw err(32811);
        return undefined;
      }
    },
    removeall: { params: [], min: 0, fn: function (d) { d.map.clear(); return undefined; } },
    count: { params: [], min: 0, fn: function (d) { return d.map.size; } },
    keys: { params: [], min: 0, fn: function (d) { return BArray.from(d.keyList(), 0); } },
    items: { params: [], min: 0, fn: function (d) { return BArray.from(d.itemList().map(stored), 0); } },
    comparemode: {
      params: [], min: 0,
      fn: function (d) { return d.text ? 1 : 0; },
      set: function (d, value) {
        var mode = B.toLong(value);
        if ((mode !== 0 && mode !== 1) || d.map.size > 0) throw err(5);
        d.text = mode === 1;
      }
    }
  };

  var ERR = {
    number: {
      params: [], min: 0,
      fn: function (e, a, thread) { return thread.err.number; },
      set: function (e, value, thread) { thread.err.number = B.toLong(value); }
    },
    description: {
      params: [], min: 0,
      fn: function (e, a, thread) { return thread.err.description; },
      set: function (e, value, thread) { thread.err.description = B.toStr(value); }
    },
    source: {
      params: [], min: 0,
      fn: function (e, a, thread) { return thread.err.source; },
      set: function (e, value, thread) { thread.err.source = B.toStr(value); }
    },
    line: { params: [], min: 0, fn: function (e, a, thread) { return thread.err.line; } },
    clear: { params: [], min: 0, fn: function (e, a, thread) { thread.err.clear(); return undefined; } },
    raise: { params: ['number', 'source', 'description', 'helpfile', 'helpcontext'], min: 1, fn: function (e, a) { return raise(a); } }
  };

  /** The entry of a member table under a key, and never what every JavaScript object inherits (constructor). */
  function ownEntry(table, key) {
    return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
  }

  function tableOf(object) {
    if (object instanceof Collection) return COLLECTION;
    if (object instanceof Dictionary) return DICTIONARY;
    if (object instanceof ErrObject) return ERR;
    return null;
  }

  function wholeSubscripts(args) {
    var out = new Array(args.length);
    for (var i = 0; i < args.length; i++) {
      var v = args[i];
      out[i] = typeof v === 'number' && (v | 0) === v ? v : B.toLong(v);
    }
    return out;
  }

  /** object.name or object.name(args) for a built-in object. */
  function nativeGet(table, object, acc, args, thread) {
    var m = ownEntry(table, acc.key);
    if (!m) throw err(438, acc.name);
    var a = args === null ? [] : values(args);
    if (acc.names) a = arrange(m.params, m.params.length, a, acc.names, acc.name);
    if (a.length > m.params.length) {
      /* d.Keys(0): the arguments index what a member without parameters returns. */
      if (m.params.length === 0 && !acc.names) {
        var result = m.fn(object, [], thread);
        if (result instanceof BArray) return result.data[result.offset(wholeSubscripts(a))];
      }
      throw err(450, acc.name);
    }
    for (var i = 0; i < m.min; i++) {
      if (!given(a, i)) throw err(449, acc.name);
    }
    return m.fn(object, a, thread);
  }

  function nativeSet(table, object, acc, value, isSet, thread) {
    var m = ownEntry(table, acc.key);
    if (!m) throw err(438, acc.name);
    if (m.set && !isSet) {
      m.set(object, value, thread);
      return;
    }
    if (m['let'] && m.params.length === 0) {
      m['let'](object, [], value, isSet);
      return;
    }
    throw err(438, acc.name);
  }

  function nativeLet(table, object, acc, args, value, isSet) {
    var m = ownEntry(table, acc.key);
    if (!m || !m['let']) throw err(438, acc.name);
    var a = values(args);
    if (acc.names) a = arrange(m.params, m.params.length, a, acc.names, acc.name);
    if (a.length > m.params.length) throw err(450, acc.name);
    for (var i = 0; i < m.min; i++) {
      if (!given(a, i)) throw err(449, acc.name);
    }
    m['let'](object, a, value, isSet);
  }

  var natives = new Map();
  natives.set('collection', new K.NativeType('Collection', Collection));
  natives.set('dictionary', new K.NativeType('Dictionary', Dictionary));

  /* ---- Instances ------------------------------------------------------- */

  /** A new object of a class: every field of the chain at its default, arrays allocated. */
  function newInstance(cls) {
    var instance = new Instance(cls, cls.template.slice());
    var arrays = cls.arrays;
    for (var i = 0; i < arrays.length; i++) {
      var symbol = arrays[i];
      var bounds = symbol.bounds;
      var array = bounds ? new BArray(symbol.type, bounds.lb, bounds.ub, true) : new BArray(symbol.type);
      array.cls = symbol.cls || null;
      instance.f[symbol.slot] = array;
    }
    return instance;
  }

  /** NEWOBJ: a new instance of a class or of a built-in class, not yet constructed. */
  function create(def) {
    if (def.kind === 'native') return new def.ctor();
    return newInstance(def);
  }

  /** Ties a host base object and its script instance together: each can be found from the other. */
  function link(instance, hostObject) {
    var name = instance.cls.hostClass ? instance.cls.hostClass.name : instance.cls.name;
    if (hostObject === null || (typeof hostObject !== 'object' && typeof hostObject !== 'function') || hostObject instanceof Instance) {
      throw err(429, 'the host class \'' + name + '\' did not provide an object for \'' + instance.cls.name + '\'');
    }
    var other = hostObject[B.scriptSelf];
    if (other !== undefined && other !== instance) {
      throw err(429, 'the host object for \'' + instance.cls.name + '\' already belongs to another script object');
    }
    try {
      Object.defineProperty(hostObject, B.scriptSelf, { value: instance, configurable: true, enumerable: false, writable: false });
    } catch (e) {
      throw err(429, 'the host object for \'' + instance.cls.name + '\' cannot be linked to a script object');
    }
    instance.host = hostObject;
  }

  function canUse(member, from) {
    return member.access === K.PUBLIC || K.accessible(member.access, member.origin || member.owner, from);
  }

  /** value(args): an array element, the Default member of an object, or what the host makes of it. */
  function indexInto(rt, thread, target, args, from, name) {
    if (target instanceof BArray) {
      thread.stack[thread.sp++] = target.data[target.offset(wholeSubscripts(args))];
      return undefined;
    }
    if (target instanceof Instance) {
      var member = target.cls.defaultMember;
      if (member) return readMember(rt, thread, target, member, args, null, from, member.name);
      if (target.host === null) throw err(438, name);
      target = target.host;
    } else {
      var table = tableOf(target);
      if (table !== null) {
        if (!table.item) throw err(438, name);
        thread.stack[thread.sp++] = nativeGet(table, target, ITEM, args, thread);
        return undefined;
      }
    }
    var r = H.callValue(target, args, name);
    if (isThenable(r)) return r;
    thread.stack[thread.sp++] = fromHost(r);
    return undefined;
  }

  var ITEM = { name: 'Item', key: 'item', names: null };

  /** target(args) = value: an array element, the Default property of an object, or the host's let hook. */
  function storeInto(rt, thread, target, args, value, isSet, from, name) {
    if (target instanceof BArray) {
      var k = target.offset(wholeSubscripts(args));
      if (isSet) {
        if (!isObjectRef(value)) throw err(424);
        if (target.type !== 0 && target.type !== 10) throw err(13);
        target.data[k] = checkClass(target.cls, value);
      } else {
        target.data[k] = coerce(target.type, value);
      }
      return undefined;
    }
    if (target instanceof Instance) {
      var member = target.cls.defaultMember;
      if (member) return writeMember(rt, thread, target, member, args, null, value, isSet, from, member.name);
      if (target.host === null) throw err(438, name);
      target = target.host;
    } else {
      var table = tableOf(target);
      if (table !== null) {
        nativeLet(table, target, ITEM, args, value, isSet);
        return undefined;
      }
    }
    return H.letIndexed(target, args, value, isSet);
  }

  /**
   * Reads a member of an instance: a field, a constant, or a call of a method or Property Get.
   * args is null when there is no argument list.
   */
  function readMember(rt, thread, object, member, args, names, from, name) {
    var proc;
    switch (member.kind) {
      case 'field':
        if (!canUse(member, from)) throw err(438, name);
        if (args !== null && args.length) {
          if (names) throw err(448, name);
          return indexInto(rt, thread, object.f[member.symbol.slot], values(args), from, name);
        }
        thread.stack[thread.sp++] = object.f[member.symbol.slot];
        return undefined;
      case 'const':
        if (!canUse(member, from) || (args !== null && args.length)) throw err(438, name);
        thread.stack[thread.sp++] = member.symbol.value;
        return undefined;
      case 'method':
        if (!canUse(member, from)) throw err(438, name);
        proc = member.proc;
        if (member.isFunction && proc.params.length === 0 && args !== null && args.length && !names) {
          pushCallThenIndex(rt, thread, proc, object, values(args));
        } else {
          pushCall(rt, thread, proc, object, args || [], names);
        }
        return undefined;
      case 'property': {
        var get = member.get;
        if (!get || !(get.access === K.PUBLIC || K.accessible(get.access, get.origin || get.owner, from))) throw err(438, name);
        proc = get.proc;
        if (proc.params.length === 0 && args !== null && args.length && !names) {
          pushCallThenIndex(rt, thread, proc, object, values(args));
        } else {
          pushCall(rt, thread, proc, object, args || [], names);
        }
        return undefined;
      }
    }
    throw err(438, name);
  }

  /** Stores into a field, converting as its declared type demands. */
  function storeField(rt, object, symbol, value, isSet) {
    var f = object.f;
    if (symbol.isArray) {
      if (isSet || !(value instanceof BArray)) throw err(13);
      f[symbol.slot].assign(value);
      return;
    }
    if (isSet) {
      if (!isObjectRef(value)) throw err(424);
      if (symbol.type !== T.VARIANT && symbol.type !== T.OBJECT) throw err(13);
      checkClass(symbol.cls || null, value);
      if (symbol.withEvents) storeWithEvents(rt, { arr: null, idx: symbol.slot, name: symbol.name, handlers: symbol.handlers || [] }, object, value);
      else f[symbol.slot] = value;
      return;
    }
    f[symbol.slot] = coerce(symbol.type, value);
  }

  /** object.name = value or object.name(args) = value for a member of an instance; args is null without an argument list. */
  function writeMember(rt, thread, object, member, args, names, value, isSet, from, name) {
    var hasArgs = args !== null && args.length > 0;
    switch (member.kind) {
      case 'field':
        if (!canUse(member, from)) throw err(438, name);
        if (hasArgs) {
          if (names) throw err(448, name);
          return storeInto(rt, thread, object.f[member.symbol.slot], values(args), value, isSet, from, name);
        }
        storeField(rt, object, member.symbol, value, isSet);
        return undefined;
      case 'property': {
        var accessor = isSet ? member.set : member['let'];
        var usable = accessor && (accessor.access === K.PUBLIC || K.accessible(accessor.access, accessor.origin || accessor.owner, from));
        if (hasArgs && !names && (!usable || accessor.proc.params.length === 1)) {
          /* name(args) = value where the property takes no arguments: read it, then assign to an element of what it returned. */
          var get = member.get;
          if (get && get.proc.params.length === 0 && (get.access === K.PUBLIC || K.accessible(get.access, get.origin || get.owner, from))) {
            pushCallThenStore(rt, thread, get.proc, object, values(args), value, isSet);
            return undefined;
          }
        }
        if (!usable) throw err(438, name);
        var all = args === null ? [value] : args.concat([value]);
        pushCall(rt, thread, accessor.proc, object, all, names ? names.concat([null]) : null);
        return undefined;
      }
    }
    throw err(438, name);
  }

  /* ---- The instructions ------------------------------------------------ */

  /** MEMGET: stack holds the object and n arguments (n is -1 without an argument list). */
  function memberGet(rt, thread, acc, n) {
    var stack = thread.stack;
    var sp = thread.sp;
    var args = null;
    if (n >= 0) {
      args = stack.slice(sp - n, sp);
      sp -= n;
    }
    var object = stack[--sp];
    thread.sp = sp;
    var r;
    if (object instanceof Instance) {
      var member = acc.direct !== null ? acc.direct : (acc.hostOnly ? undefined : object.cls.members.get(acc.key));
      if (member) return readMember(rt, thread, object, member, args, acc.names, acc.from, acc.name);
      if (object.host === null) throw err(438, acc.name);
      object = object.host;
    } else {
      var table = tableOf(object);
      if (table !== null) {
        stack[thread.sp++] = nativeGet(table, object, acc, args, thread);
        return undefined;
      }
    }
    if (acc.names) throw err(446, acc.name);
    r = H.getMember(object, acc.name, args === null ? null : values(args));
    if (isThenable(r)) return r;
    stack[thread.sp++] = fromHost(r);
    return undefined;
  }

  /** MEMSET: stack holds the object and the value. */
  function memberSet(rt, thread, acc) {
    var stack = thread.stack;
    var value = stack[--thread.sp];
    var object = stack[--thread.sp];
    if (object instanceof Instance) {
      var member = acc.direct !== null ? acc.direct : (acc.hostOnly ? undefined : object.cls.members.get(acc.key));
      if (member) return writeMember(rt, thread, object, member, null, null, value, acc.isSet, acc.from, acc.name);
      if (object.host === null) throw err(438, acc.name);
      object = object.host;
    } else {
      var table = tableOf(object);
      if (table !== null) {
        nativeSet(table, object, acc, value, acc.isSet, thread);
        return undefined;
      }
    }
    return H.setMember(object, acc.name, value, acc.isSet);
  }

  /** MEMLET: stack holds the object, n arguments and the value. */
  function memberLet(rt, thread, acc, n) {
    var stack = thread.stack;
    var sp = thread.sp;
    var value = stack[--sp];
    var args = stack.slice(sp - n, sp);
    sp -= n;
    var object = stack[--sp];
    thread.sp = sp;
    if (object instanceof Instance) {
      var member = acc.direct !== null ? acc.direct : (acc.hostOnly ? undefined : object.cls.members.get(acc.key));
      if (member) return writeMember(rt, thread, object, member, args, acc.names, value, acc.isSet, acc.from, acc.name);
      if (object.host === null) throw err(438, acc.name);
      object = object.host;
    } else {
      var table = tableOf(object);
      if (table !== null) {
        nativeLet(table, object, acc, args, value, acc.isSet);
        return undefined;
      }
    }
    if (acc.names) throw err(446, acc.name);
    return H.letMember(object, acc.name, values(args), value, acc.isSet);
  }

  /** INDEX on something that is not an array: stack holds the value and n arguments. */
  function index(rt, thread, n, from) {
    var stack = thread.stack;
    var args = stack.slice(thread.sp - n, thread.sp);
    thread.sp -= n + 1;
    var target = stack[thread.sp];
    if (target === null) throw err(91);
    if (!isObjectRef(target)) throw err(13);
    return indexInto(rt, thread, target, args, from !== null && typeof from === 'object' ? from : null, undefined);
  }

  /** STINDEX on something that is not an array: stack holds the target, n arguments and the value. */
  function storeIndex(rt, thread, n, isSet, from) {
    var stack = thread.stack;
    var value = stack[thread.sp - 1];
    var args = stack.slice(thread.sp - n - 1, thread.sp - 1);
    thread.sp -= n + 2;
    var target = stack[thread.sp];
    if (target === null) throw err(91);
    if (!isObjectRef(target)) throw err(13);
    return storeInto(rt, thread, target, args, value, isSet, from || null, undefined);
  }

  /** CALLM: a constructor (or other procedure that needs Me); the object is below its n arguments and stays there. */
  function callMe(rt, thread, proc, n) {
    var stack = thread.stack;
    var params = proc.params;
    var count = n < 0 ? params.length : n;
    var sp = thread.sp - count;
    var me = stack[sp - 1];
    if (thread.frames.length >= rt.maxCallDepth) throw err(28);
    var locals;
    if (n < 0) {
      locals = proc.localInit.slice();
      for (var i = 0; i < count; i++) locals[i] = bindParam(params[i], stack[sp + i]);
    } else {
      locals = bindDynamic(proc, stack.slice(sp, sp + count), null);
    }
    locals[proc.meSlot] = me;
    thread.sp = sp;
    thread.frames.push(new Frame(proc, locals, sp));
  }

  function pushInits(thread, procs, me) {
    for (var i = procs.length - 1; i >= 0; i--) {
      var p = procs[i];
      var locals = p.localInit.slice();
      locals[p.meSlot] = me;
      thread.frames.push(new Frame(p, locals, thread.sp));
    }
  }

  /** CTORPRE, at the start of every Sub New: in the first one to run for an object, the "As New" fields of the whole chain, base class first. */
  function constructStart(rt, thread, me) {
    if (me.state !== 0) return;
    me.state = 1;
    pushInits(thread, me.cls.fieldInits, me);
  }

  /**
   * CTORROOT, in Sub New of the class at the root of the chain, once every MyBase.New argument
   * list has been evaluated: the host base object, made by the host class from the n arguments on the stack.
   * @returns a promise when the host's create returned one
   */
  function constructHost(rt, thread, me, n) {
    var stack = thread.stack;
    var args = stack.slice(thread.sp - n, thread.sp);
    thread.sp -= n;
    var hostClass = me.cls.hostClass;
    if (!hostClass || me.host !== null) return undefined;
    var def = hostClass.def;
    if (typeof def.create !== 'function') throw err(429, 'the host class \'' + hostClass.name + '\' cannot create objects');
    var made = H.callHost(def.create, def, [me.cls.name, H.toHostArgs(args)]);
    return H.then(made, function (hostObject) {
      link(me, hostObject);
      return undefined;
    });
  }

  /** CTORINIT, after CTORROOT: the designer content and then Class_Initialize of every class of the chain, base class first. */
  function constructInit(rt, thread, me) {
    pushInits(thread, me.cls.classInits, me);
    pushInits(thread, me.cls.designInits, me);
  }

  /**
   * ADDCHILD, for a child block of a Page or Control block: asks the host class at the root of
   * me's chain to make a child of the given type and name inside parent (me itself, or a child
   * made earlier). @returns the child as the host gave it, or a promise of it
   */
  function addChild(me, parent, d) {
    var hostClass = me.cls.hostClass;
    if (!hostClass || typeof hostClass.def.addChild !== 'function') {
      throw err(438, (hostClass ? 'the host class \'' + hostClass.name + '\'' : '\'' + me.cls.name + '\'') + ' cannot take child blocks');
    }
    var made = H.callHost(hostClass.def.addChild, hostClass.def, [toHost(parent), d.type, d.name]);
    return H.then(made, function (child) {
      if (child === null || (typeof child !== 'object' && typeof child !== 'function')) {
        throw err(429, 'the host made no ' + d.type + ' \'' + d.name + '\'');
      }
      return child;
    });
  }

  /** ENDNEW, after the outermost Sub New has returned: the object (on top of the stack) starts listening to its host base object. */
  function constructEnd(rt, thread) {
    var me = thread.stack[thread.sp - 1];
    me.state = 2;
    if (me.host !== null) bindHost(rt, me);
  }

  /* ---- Events ---------------------------------------------------------- */

  function handlerProc(me, handler) {
    if (me !== null) {
      var member = me.cls.members.get(handler.procKey);
      if (member && member.kind === 'method') return member.proc;
    }
    return handler.proc;
  }

  function warnHandler(rt, proc, text) {
    rt._warn({ message: text, script: proc.script, line: proc.line, column: 1 });
  }

  /** Subscribes a handler procedure to an event of a host object. @returns the function that unsubscribes, or null when the object has no such event */
  function listen(rt, target, handler, me, what) {
    var callback = function () {
      return rt._handle(me, handler, Array.prototype.slice.call(arguments));
    };
    var r = H.callHost(target[B.hostListen], target, [handler.name, callback]);
    if (typeof r === 'function') return r;
    var proc = handlerProc(me, handler);
    if (r === B.noSuchMember) {
      warnHandler(rt, proc, '\'' + proc.name + '\' looks like an event handler, but ' + what + ' has no event \'' + handler.name + '\'; it is an ordinary procedure');
    }
    return null;
  }

  function detach(attachment) {
    var i;
    if (attachment.sink !== null) {
      var sinks = attachment.target.sinks;
      i = sinks ? sinks.indexOf(attachment.sink) : -1;
      if (i >= 0) sinks.splice(i, 1);
    }
    for (i = 0; i < attachment.unsubs.length; i++) H.callHost(attachment.unsubs[i], undefined, []);
  }

  /**
   * Stores an object in a WithEvents variable: the handlers leave the object the variable held
   * and attach to the new one. d is { arr, idx, name, handlers }: the storage (arr is null for a
   * field of me) and the procedures named variable_Event.
   */
  function storeWithEvents(rt, d, me, value) {
    var store = d.arr === null ? me.f : d.arr;
    var handlers = d.handlers;
    var target = null;
    var hostTarget = null;
    if (value !== null && handlers.length) {
      if (value instanceof Instance) {
        target = value;
        hostTarget = value.host;
      } else {
        hostTarget = value;
        if (tableOf(value) !== null || typeof value[B.hostListen] !== 'function') throw err(459);
      }
    }
    var old = store[d.idx + 1];
    if (old) {
      store[d.idx + 1] = null;
      detach(old);
    }
    store[d.idx] = value;
    if (value === null || !handlers.length) return;
    var listener = d.arr === null ? me : null;
    var attachment = { target: target, sink: null, unsubs: [] };
    store[d.idx + 1] = attachment;
    var map = null;
    for (var i = 0; i < handlers.length; i++) {
      var h = handlers[i];
      var event = target !== null ? target.cls.members.get(h.key) : undefined;
      if (event && event.kind === 'event') {
        if (map === null) map = new Map();
        map.set(h.key, h);
      } else if (hostTarget !== null && typeof hostTarget[B.hostListen] === 'function') {
        var off = listen(rt, hostTarget, h, listener, 'the object in \'' + d.name + '\'');
        if (off !== null) attachment.unsubs.push(off);
      } else {
        var proc = handlerProc(listener, h);
        warnHandler(rt, proc, '\'' + proc.name + '\' looks like an event handler, but \'' + B.typeName(value) + '\' has no event \'' + h.name + '\'; it is an ordinary procedure');
      }
    }
    if (map !== null) {
      attachment.sink = { me: listener, handlers: map };
      if (target.sinks === null) target.sinks = [];
      target.sinks.push(attachment.sink);
    }
  }

  /**
   * RAISEEV: runs the handlers one after the other, each as a frame. The stack holds a marker and
   * the n arguments, which stay there for every handler (so a ByRef argument carries a result
   * from one handler to the next and back to the code that raised the event). The instruction
   * runs again each time a handler returns, until none is left.
   * @returns true when a handler was pushed
   */
  function raiseEvent(rt, thread, frame, d) {
    var stack = thread.stack;
    var n = d.n;
    var state;
    var at;
    if (stack[thread.sp - n - 1] === EVENT_START) {
      at = thread.sp - n - 1;
      var sinks = frame.locals[d.meSlot].sinks;
      var calls = null;
      if (sinks !== null) {
        for (var s = 0; s < sinks.length; s++) {
          var handler = sinks[s].handlers.get(d.key);
          if (handler) {
            if (calls === null) calls = [];
            calls.push({ handler: handler, me: sinks[s].me });
          }
        }
      }
      if (calls === null) {
        thread.sp = at;
        return false;
      }
      state = stack[at] = { calls: calls, next: 0 };
    } else {
      /* A handler has returned: drop what it left. */
      thread.sp--;
      at = thread.sp - n - 1;
      state = stack[at];
    }
    if (state.next >= state.calls.length) {
      thread.sp = at;
      return false;
    }
    var call = state.calls[state.next++];
    var proc = handlerProc(call.me, call.handler);
    var params = proc.params;
    if (params.length !== n) throw err(450, proc.name);
    if (thread.frames.length >= rt.maxCallDepth) throw err(28);
    var locals = proc.localInit.slice();
    for (var i = 0; i < n; i++) locals[i] = bindParam(params[i], stack[at + 1 + i]);
    if (proc.meSlot >= 0) locals[proc.meSlot] = call.me;
    frame.pc--;
    thread.frames.push(new Frame(proc, locals, thread.sp));
    return true;
  }

  /** The value of a member of a host object, without calling it if it is a function; undefined when there is none. */
  function peekMember(object, name) {
    var hook = object[B.hostGet];
    var value;
    try {
      if (typeof hook === 'function') {
        value = hook.call(object, name, undefined);
        if (value !== B.noSuchMember) return value;
      }
      var key = H.findMember(object, name);
      return key === undefined ? undefined : object[key];
    } catch (e) {
      return undefined;
    }
  }

  function canRaise(value) {
    return value !== null && value !== undefined && typeof value === 'object' && typeof value[B.hostListen] === 'function';
  }

  /** Makes a listener of its own for one script instance; @returns the function that removes it again. */
  function attachSink(instance, sink) {
    if (instance.sinks === null) instance.sinks = [];
    instance.sinks.push(sink);
    return function () {
      var at = instance.sinks.indexOf(sink);
      if (at >= 0) instance.sinks.splice(at, 1);
    };
  }

  /**
   * Subscribes the procedures named member_Event to the events of the members of the host base
   * object. A member that is linked to a script instance (a control backed by a Control block)
   * is matched against the events its class chain declares first, and the procedure is then
   * attached as a WithEvents variable would attach it; only for an event the class does not
   * declare is the host object behind it asked.
   */
  function bindMembers(rt, me) {
    var handlers = me.cls.memberHandlers || [];
    var host = me.host;
    var unsubs = [];
    var sinks = null;
    me.subs.members = unsubs;
    for (var i = 0; i < handlers.length; i++) {
      var h = handlers[i];
      var target = peekMember(host, h.owner);
      var instance = null;
      if (target !== null && target !== undefined && (typeof target === 'object' || typeof target === 'function')) {
        var linked = fromHost(target);
        if (linked instanceof Instance) instance = linked;
      }
      if (instance !== null) {
        var event = instance.cls.members.get(h.key);
        if (event && event.kind === 'event') {
          if (sinks === null) sinks = new Map();
          var sink = sinks.get(instance);
          if (!sink) {
            sink = { me: me, handlers: new Map() };
            sinks.set(instance, sink);
            unsubs.push(attachSink(instance, sink));
          }
          sink.handlers.set(h.key, h);
          continue;
        }
        target = instance.host;
      }
      if (!canRaise(target)) continue;
      var off = listen(rt, target, h, me, '\'' + h.owner + '\'');
      if (off !== null) unsubs.push(off);
    }
  }

  /** Subscribes the handlers of an instance to its host base object (selfName_Event) and to that object's members. */
  function bindHost(rt, me) {
    var handlers = me.cls.selfHandlers || [];
    var host = me.host;
    me.subs = { self: [], members: [] };
    if (handlers.length) {
      if (typeof host[B.hostListen] !== 'function') throw err(459, 'the host object of \'' + me.cls.name + '\' raises no events');
      for (var i = 0; i < handlers.length; i++) {
        var off = listen(rt, host, handlers[i], me, '\'' + me.cls.hostClass.name + '\'');
        if (off !== null) me.subs.self.push(off);
      }
    }
    bindMembers(rt, me);
  }

  /** Runtime.rebind: the members of the host base object have changed, so the member_Event handlers are subscribed afresh. */
  function rebind(rt, me) {
    if (me.host === null || me.subs === null) return;
    var old = me.subs.members;
    me.subs.members = [];
    for (var i = 0; i < old.length; i++) H.callHost(old[i], undefined, []);
    bindMembers(rt, me);
  }

  /* ---- For Each -------------------------------------------------------- */

  /** @returns an Enumerator, or a promise of one */
  function enumerate(value) {
    if (value instanceof Collection) return new H.Enumerator({ data: value.items }, null);
    if (value instanceof Dictionary) return new H.Enumerator({ data: value.keyList() }, null);
    if (value instanceof Instance) {
      if (value.host === null) throw err(438);
      value = value.host;
    } else if (value instanceof ErrObject) {
      throw err(438);
    }
    return H.enumerate(value);
  }

  B.Collection = Collection;
  B.Dictionary = Dictionary;
  B.natives = natives;
  B.errObject = errObject;
  B.objects = {
    Frame: Frame, ErrState: ErrState, deref: deref, values: values, checkClass: checkClass,
    bindParam: bindParam, bindDynamic: bindDynamic, storeThrough: storeThrough, pushCall: pushCall, stub: stub,
    newInstance: newInstance, create: create, link: link, storeField: storeField,
    memberGet: memberGet, memberSet: memberSet, memberLet: memberLet, index: index, storeIndex: storeIndex,
    callMe: callMe, constructStart: constructStart, constructHost: constructHost, constructInit: constructInit, constructEnd: constructEnd,
    addChild: addChild, storeWithEvents: storeWithEvents, raiseEvent: raiseEvent, rebind: rebind, enumerate: enumerate, handlerProc: handlerProc
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
