/*
 * BasicScript: classes, interfaces and enums at link time.
 *
 * The linker (compiler.js) calls in here to turn the Class, Interface and Enum blocks of the
 * modules being linked into ClassDef, InterfaceDef and EnumDef objects: who inherits from
 * whom, which members each class has once inheritance and overriding are applied, and every
 * check the specification asks for before anything runs (overriding rules, MustOverride,
 * Implements, Default members, WithEvents handlers).
 *
 * A ClassDef is also what the virtual machine works with at run time: an Instance points to
 * its ClassDef, and member access by name goes through ClassDef.members, one Map for the
 * whole chain with the most derived override in place. That is what makes calls virtual.
 *
 * Everything that can stand after "As" for an object is a type descriptor with the same
 * small contract: kind, name and has(value), which says whether a (non-Nothing) object may
 * be stored in a variable of that type. ClassDef, InterfaceDef, NativeType (Collection,
 * Dictionary) and HostType (named by the host through the Runtime's types option) are such.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var T = B.T;
  var Instance = B.Instance;

  var PUBLIC = 0;
  var PROTECTED = 1;
  var PRIVATE = 2;
  var ACCESS = { 'public': PUBLIC, 'protected': PROTECTED, 'private': PRIVATE };
  var ACCESS_NAMES = ['Public', 'Protected', 'Private'];
  var ACCESSORS = ['get', 'let', 'set'];
  var ACCESSOR_NAMES = { get: 'Property Get', 'let': 'Property Let', set: 'Property Set' };

  var NO_CHILDREN = new Map();

  /* ---- Type descriptors ------------------------------------------------ */

  /**
   * A class written in BASIC.
   *   members     Map from lower-case name to member, inherited ones included:
   *               { kind: 'field', symbol }              symbol is the variable symbol the compiler uses (storage 'field', slot)
   *               { kind: 'const', symbol }
   *               { kind: 'method', proc, isFunction, overridable, abstract, isDefault, automatable }
   *               { kind: 'property', get, let, set, isDefault }   each accessor { proc, access, owner, overridable, abstract } or null
   *               { kind: 'event', params }
   *               each with name, key, owner (the ClassDef that declares it) and access
   *   template    the default value of every field slot, base classes first
   *   arrays      the fields that are arrays: each instance gets its own
   *   ctor        the Procedure of Sub New (one is made up for a class that has none)
   *   fieldInits  per class of the chain, base first, the hidden procedure that creates its "As New" fields
   *   classInits  the Class_Initialize procedures of the chain, base first
   *   hostClass   the host class at the root of the chain, if any: { name, def }
   *   open        members that the script chain does not have are left to run time (a host base,
   *               or a base class that a trial compile cannot see)
   */
  class ClassDef {
    constructor(name, unit, node) {
      this.kind = 'class';
      this.name = name;
      this.key = name.toLowerCase();
      this.unit = unit;
      this.node = node;
      this.isPrivate = node.isPrivate;
      this.mustInherit = node.mustInherit;
      /* For a Page or Control block: which of the two, its property lines and child blocks, and the names of its child blocks (those of its bases included). */
      this.designer = node.designer || null;
      this.design = node.design || null;
      this.children = NO_CHILDREN;
      this.designInit = null;
      this.baseName = null;
      this.base = null;
      this.hostClass = null;
      this.open = false;
      this.unresolved = false;
      this.state = 0;
      this.depth = 0;
      this.interfaces = [];
      this.allInterfaces = new Set();
      this.members = new Map();
      this.own = [];
      this.template = [];
      this.arrays = [];
      this.fieldCount = 0;
      this.ctor = null;
      this.ctorNode = null;
      this.ctorAccess = PUBLIC;
      this.fieldInit = null;
      this.fieldInits = [];
      this.classInit = null;
      this.classInitNode = null;
      this.classInits = [];
      this.designInits = [];
      this.defaultMember = null;
      this.selfHandlers = null;
      this.memberHandlers = null;
    }

    /** Is this class the given one, or derived from it? */
    isa(other) {
      for (var c = this; c !== null; c = c.base) {
        if (c === other) return true;
      }
      return false;
    }

    has(value) {
      return value instanceof Instance && value.cls.isa(this);
    }
  }

  /**
   * An interface. members maps lower-case names to what a class must have:
   *   { kind: 'method', isFunction, params, type, cls }
   *   { kind: 'property', get, let, set }     each accessor { params, type, cls } or null
   *   { kind: 'event', params }
   * all is the set of this interface and every interface it extends.
   */
  class InterfaceDef {
    constructor(name, unit, node) {
      this.kind = 'interface';
      this.name = name;
      this.key = name.toLowerCase();
      this.unit = unit;
      this.node = node;
      this.isPrivate = node.isPrivate;
      this.bases = [];
      this.all = new Set([this]);
      this.members = new Map();
      this.state = 0;
    }

    has(value) {
      return value instanceof Instance && value.cls.allInterfaces.has(this);
    }
  }

  /** An Enum: members maps lower-case member names to their constant symbols. */
  class EnumDef {
    constructor(name, unit, node) {
      this.kind = 'enum';
      this.name = name;
      this.unit = unit;
      this.node = node;
      this.members = new Map();
    }
  }

  /** A kind of host object that the host has given a name to (Runtime option types): test says whether a value is one. */
  class HostType {
    constructor(name, test) {
      this.kind = 'host';
      this.name = name;
      this.test = test;
    }

    has(value) {
      return !!B.host.callHost(this.test, undefined, [B.host.toHost(value)]);
    }
  }

  /** A class built into the engine (Collection, Dictionary): ctor is its JavaScript class. */
  class NativeType {
    constructor(name, ctor) {
      this.kind = 'native';
      this.name = name;
      this.ctor = ctor;
    }

    has(value) {
      return value instanceof this.ctor;
    }
  }

  /** May code of class from (null for code outside any class) use a member or accessor with this access and owner? */
  function accessible(access, owner, from) {
    if (access === PUBLIC) return true;
    if (from === null || from === undefined) return false;
    if (access === PRIVATE) return from === owner;
    return from.isa(owner);
  }

  function paramList(linker, unit, nodes) {
    return nodes.map(function (p) {
      var type = linker.typeOf(unit, p);
      return {
        name: p.name, byRef: p.byRef, optional: p.optional, paramArray: p.paramArray, isArray: p.isArray,
        type: type.type, cls: type.cls, hasDefault: false, defaultValue: undefined, node: p
      };
    });
  }

  function plural(n, word) {
    return n + ' ' + word + (n === 1 ? '' : 's');
  }

  function where(node) {
    return { line: node.nameLine || node.line, column: node.nameColumn || node.column };
  }

  /* ---- Pass 1: names ---------------------------------------------------- */

  /** Declares the classes, interfaces and enums of a module as module-level names, so that types can refer to each other in any order. */
  function declare(linker, unit) {
    unit.classes = [];
    unit.interfaces = [];
    unit.enums = [];
    unit.module.classes.forEach(function (node) {
      if (!node.name) return;
      var cls = new ClassDef(node.name, unit, node);
      if (linker.addType(unit, node.name, { kind: 'class', def: cls, isPublic: !node.isPrivate }, where(node))) unit.classes.push(cls);
    });
    unit.module.interfaces.forEach(function (node) {
      if (!node.name) return;
      var iface = new InterfaceDef(node.name, unit, node);
      if (linker.addType(unit, node.name, { kind: 'interface', def: iface, isPublic: !node.isPrivate }, where(node))) unit.interfaces.push(iface);
    });
    unit.module.enums.forEach(function (node) {
      if (!node.name) return;
      var def = new EnumDef(node.name, unit, node);
      if (!linker.addType(unit, node.name, { kind: 'enum', def: def, isPublic: !node.isPrivate }, where(node))) return;
      unit.enums.push(def);
      var previous = null;
      node.members.forEach(function (member) {
        var symbol = { kind: 'const', node: member, value: undefined, state: 0, isPublic: !node.isPrivate, enumOf: def, previous: previous };
        if (!linker.addSymbol(unit, member.name, symbol, member)) return;
        def.members.set(member.name.toLowerCase(), symbol);
        previous = symbol;
      });
    });
  }

  /* ---- Pass 2: hierarchy and members ------------------------------------ */

  function resolveInterface(linker, iface) {
    if (iface.state === 2) return;
    var unit = iface.unit;
    var node = iface.node;
    if (iface.state === 1) return;
    iface.state = 1;
    node.inherits.forEach(function (ref) {
      var found = linker.findType(unit, ref.name);
      if (!found) {
        if (!linker.lenient) linker.error(unit, 'Unknown interface \'' + ref.name + '\'', ref);
        return;
      }
      if (found.kind !== 'interface') {
        linker.error(unit, '\'' + ref.name + '\' is not an interface; an interface can only inherit from interfaces', ref);
        return;
      }
      var base = found.def;
      if (base === iface || base.state === 1) {
        linker.error(unit, 'Interface \'' + iface.name + '\' cannot inherit from itself, directly or indirectly', ref);
        return;
      }
      resolveInterface(linker, base);
      iface.bases.push(base);
      base.all.forEach(function (x) { iface.all.add(x); });
      base.members.forEach(function (member, key) {
        if (!iface.members.has(key)) iface.members.set(key, member);
      });
    });
    function add(name, member, at) {
      var key = name.toLowerCase();
      var existing = iface.members.get(key);
      if (existing && existing.owner === iface && !(existing.kind === 'property' && member.kind === 'property')) {
        linker.error(unit, '\'' + name + '\' is already declared in this interface', at);
        return null;
      }
      if (existing && existing.kind === 'property' && member.kind === 'property' && existing.owner === iface) return existing;
      member.name = name;
      member.key = key;
      member.owner = iface;
      iface.members.set(key, member);
      return member;
    }
    node.procs.forEach(function (p) {
      if (!p.name) return;
      var type = linker.typeOf(unit, { type: p.returnType, typeRef: p.returnRef });
      var signature = { params: paramList(linker, unit, p.params), type: type.type, cls: type.cls, node: p };
      if (p.propKind) {
        var property = add(p.name, { kind: 'property', get: null, 'let': null, set: null }, where(p));
        if (!property) return;
        if (property[p.propKind]) linker.error(unit, ACCESSOR_NAMES[p.propKind] + ' ' + p.name + ' is already declared in this interface', where(p));
        else property[p.propKind] = signature;
      } else {
        add(p.name, { kind: 'method', isFunction: p.isFunction, params: signature.params, type: signature.type, cls: signature.cls, node: p }, where(p));
      }
    });
    node.events.forEach(function (e) {
      add(e.name, { kind: 'event', params: paramList(linker, unit, e.params), node: e }, where(e));
    });
    iface.state = 2;
  }

  /** Finds the base of a class and makes sure the base is built first; reports inheritance from itself. */
  function resolveBase(linker, cls) {
    var unit = cls.unit;
    var ref = cls.node.inherits;
    if (!ref && cls.designer) {
      /* A Page or Control block without Inherits: the host class the Runtime names for that kind of block. */
      var named = linker.designerBase(cls.designer);
      if (!named) {
        if (linker.lenient) {
          cls.open = true;
          cls.unresolved = true;
        } else {
          linker.error(unit, 'A ' + cls.designer + ' block needs a base class, and this host names none for ' + cls.designer + ' blocks; add Inherits', where(cls.node));
        }
        return;
      }
      ref = { name: named, line: cls.node.nameLine, column: cls.node.nameColumn };
    }
    if (!ref) return;
    cls.baseName = ref.name;
    var found = linker.findType(unit, ref.name);
    if (found && found.kind === 'class') {
      var base = found.def;
      if (base === cls || base.state === 1) {
        linker.error(unit, 'Class \'' + cls.name + '\' cannot inherit from itself, directly or indirectly', ref);
        return;
      }
      buildClass(linker, base);
      cls.base = base;
      return;
    }
    /* A host class comes after the script's own names; the same name may also be a host type (for "As" and TypeOf). */
    var host = !found || found.kind === 'host' ? linker.hostClass(ref.name) : null;
    if (host) {
      cls.hostClass = host;
      cls.open = true;
      return;
    }
    if (found) {
      linker.error(unit, '\'' + ref.name + '\' is ' + (found.kind === 'interface' ? 'an interface and cannot be inherited from; use Implements' :
        (found.kind === 'enum' ? 'an Enum' : found.kind === 'native' ? 'a built-in class' : 'a host type, not a host class,') + ' and cannot be inherited from'), ref);
      return;
    }
    if (linker.lenient) {
      /* A trial compile cannot see the other modules or the host: the base may be there, so nothing about it is certain. */
      cls.open = true;
      cls.unresolved = true;
    } else {
      linker.error(unit, 'Unknown class \'' + ref.name + '\'', ref);
    }
  }

  function describeMember(member) {
    switch (member.kind) {
      case 'field': return 'a field';
      case 'const': return 'a constant';
      case 'event': return 'an event';
      case 'property': return 'a property';
      default: return member.isFunction ? 'a Function' : 'a Sub';
    }
  }

  /**
   * Builds the members of a class on top of those of its base, applying the rules for overriding.
   * Classes are built base first, whatever order they are written in.
   */
  function buildClass(linker, cls) {
    if (cls.state !== 0) return;
    cls.state = 1;
    var unit = cls.unit;
    var node = cls.node;
    var Procedure = B.Procedure;
    resolveBase(linker, cls);
    var base = cls.base;
    var members = cls.members;
    if (base) {
      base.members.forEach(function (member, key) { members.set(key, member); });
      cls.hostClass = base.hostClass;
      cls.open = base.open;
      cls.unresolved = base.unresolved;
      cls.depth = base.depth + 1;
      cls.template = base.template.slice();
      cls.arrays = base.arrays.slice();
      cls.fieldCount = base.fieldCount;
      cls.fieldInits = base.fieldInits.slice();
      cls.classInits = base.classInits.slice();
      cls.designInits = base.designInits.slice();
      cls.children = base.children;
      cls.defaultMember = base.defaultMember;
      base.allInterfaces.forEach(function (x) { cls.allInterfaces.add(x); });
    }

    node.implements.forEach(function (ref) {
      var found = linker.findType(unit, ref.name);
      if (!found) {
        if (!linker.lenient) linker.error(unit, 'Unknown interface \'' + ref.name + '\'', ref);
        return;
      }
      if (found.kind !== 'interface') {
        linker.error(unit, '\'' + ref.name + '\' is not an interface' + (found.kind === 'class' ? '; use Inherits for a class' : ''), ref);
        return;
      }
      resolveInterface(linker, found.def);
      cls.interfaces.push({ def: found.def, ref: ref });
      found.def.all.forEach(function (x) { cls.allInterfaces.add(x); });
    });

    /** Can a new member of this name be declared here? Reports the clash if not. */
    function free(name, at) {
      var existing = members.get(name.toLowerCase());
      if (!existing) return true;
      if (existing.owner === cls) linker.error(unit, '\'' + name + '\' is already declared in this class', at);
      else {
        linker.error(unit, '\'' + name + '\' is already ' + describeMember(existing) + ' of the base class \'' + existing.owner.name +
          '\' and cannot be declared again' + (existing.kind === 'method' || existing.kind === 'property' ? '; only a procedure marked Overrides can replace an Overridable one' : ''), at);
      }
      return false;
    }

    function add(member, name) {
      member.name = name;
      member.key = name.toLowerCase();
      member.owner = cls;
      members.set(member.key, member);
      cls.own.push(member);
      return member;
    }

    node.fields.forEach(function (dim) {
      dim.vars.forEach(function (v) {
        if (!free(v.name, v)) return;
        var type = linker.typeOf(unit, v);
        var isArray = v.dims !== null;
        var symbol = {
          kind: 'var', storage: 'field', slot: cls.fieldCount++, type: type.type, cls: type.cls, isArray: isArray,
          fixed: isArray && v.dims.length > 0, node: v, name: v.name, unit: unit, owner: cls,
          withEvents: v.withEvents, handlers: null, isNew: v.isNew
        };
        if (v.withEvents && type.type !== T.OBJECT) {
          linker.error(unit, 'A WithEvents variable must be declared As a class, an interface, a host type or Object', v);
          symbol.withEvents = false;
        }
        cls.template.push(isArray ? null : B.defaults[type.type]);
        if (isArray) cls.arrays.push(symbol);
        if (v.isNew && !cls.fieldInit) {
          /* The hidden procedure that creates the "As New" fields of this class when an instance is made. */
          var init = new Procedure('(fields)', unit);
          init.cls = cls;
          init.title = cls.name + '.(fields)';
          init.noResult = true;
          init.line = v.line;
          init.node = null;
          cls.fieldInit = init;
          cls.fieldInits.push(init);
        }
        if (symbol.withEvents) {
          /* The slot after a WithEvents field holds what it is attached to. */
          cls.fieldCount++;
          cls.template.push(null);
        }
        add({ kind: 'field', access: ACCESS[dim.scope] === undefined ? PRIVATE : ACCESS[dim.scope], symbol: symbol, node: v }, v.name);
      });
    });

    node.consts.forEach(function (statement) {
      statement.items.forEach(function (item) {
        if (!free(item.name, item)) return;
        var symbol = { kind: 'const', node: item, value: undefined, state: 0, name: item.name, unit: unit, owner: cls };
        add({ kind: 'const', access: ACCESS[statement.scope] === undefined ? PRIVATE : ACCESS[statement.scope], symbol: symbol, node: item }, item.name);
      });
    });

    node.events.forEach(function (e) {
      if (!free(e.name, where(e))) return;
      add({ kind: 'event', access: PUBLIC, params: paramList(linker, unit, e.params), node: e }, e.name);
    });

    node.procs.forEach(function (p) {
      if (!p.name) return;
      var at = where(p);
      var proc = new Procedure(p.name, unit);
      var type = linker.typeOf(unit, { type: p.returnType, typeRef: p.returnRef });
      proc.cls = cls;
      proc.title = cls.name + '.' + p.name;
      proc.isFunction = p.isFunction;
      proc.kind = p.propKind ? 'property' : p.isFunction ? 'function' : 'sub';
      proc.returnType = type.type;
      proc.returnCls = type.cls;
      proc.line = p.line;
      proc.node = p;
      proc.params = paramList(linker, unit, p.params);
      if (p.propKind === 'let' || p.propKind === 'set') proc.noResult = true;
      var access = ACCESS[p.access];
      if (p.mustOverride && !cls.mustInherit) {
        linker.error(unit, 'MustOverride is only allowed in a MustInherit class; \'' + cls.name + '\' is not one', at);
      }

      if (p.isConstructor) {
        if (cls.ctorNode) {
          linker.error(unit, 'Sub New is already declared in this class (one procedure per name)', at);
          return;
        }
        proc.noResult = true;
        cls.ctorNode = p;
        cls.ctor = proc;
        cls.ctorAccess = access;
        return;
      }

      var key = p.name.toLowerCase();
      if (key === 'class_initialize' && !p.propKind) {
        /* Like Sub New, Class_Initialize belongs to its class alone: it is not a member, and each class of a chain may have its own. */
        if (cls.classInit) {
          linker.error(unit, 'Class_Initialize is already declared in this class', at);
          return;
        }
        proc.noResult = true;
        cls.classInit = proc;
        cls.classInitNode = p;
        cls.classInits.push(proc);
        return;
      }
      var inherited = base ? base.members.get(key) : undefined;
      var existing = members.get(key);
      var accessorName = p.propKind ? ACCESSOR_NAMES[p.propKind] : (p.isFunction ? 'Function' : 'Sub');
      var slot = { proc: proc, access: access, owner: cls, origin: cls, overridable: p.overridable || p.overrides || p.mustOverride, abstract: p.mustOverride, node: p };

      /* What this declaration would replace in the base class, if anything. */
      var replaced = null;
      if (inherited) {
        if (p.propKind && inherited.kind === 'property') replaced = inherited[p.propKind];
        else if (!p.propKind && inherited.kind === 'method') replaced = inherited;
      }
      if (inherited && (!replaced || !p.overrides)) {
        if (p.overrides && !replaced) {
          linker.error(unit, '\'' + p.name + '\' cannot override: in the base class \'' + inherited.owner.name + '\' it is ' +
            (inherited.kind === 'property' && p.propKind ? 'a property without a ' + ACCESSOR_NAMES[p.propKind] : describeMember(inherited)), at);
        } else {
          linker.error(unit, '\'' + p.name + '\' is already ' + describeMember(inherited) + ' of the base class \'' + inherited.owner.name +
            '\'; ' + (replaced ? 'mark the ' + accessorName + ' Overrides to replace it' : 'a derived class cannot declare it again'), at);
        }
        return;
      }
      if (!inherited && p.overrides && !cls.unresolved) {
        linker.error(unit, '\'' + p.name + '\' is marked Overrides, but ' + (base ? 'no base class has a member of that name' : 'the class has no base class'), at);
      }
      if (replaced) {
        /* Protected is judged by the class that first declared the member, so that a base class can call an override. */
        slot.origin = replaced.origin || replaced.owner;
        var baseProc = replaced.proc;
        if (!replaced.overridable) {
          linker.error(unit, '\'' + replaced.owner.name + '.' + p.name + '\' is not Overridable and cannot be overridden', at);
        } else if (!p.propKind && baseProc.isFunction !== p.isFunction) {
          linker.error(unit, '\'' + p.name + '\' must be a ' + (baseProc.isFunction ? 'Function' : 'Sub') + ', like the member it overrides', at);
        } else if (baseProc.params.length !== proc.params.length) {
          linker.error(unit, '\'' + p.name + '\' must take ' + plural(baseProc.params.length, 'parameter') + ', like the member it overrides', at);
        }
      }

      if (p.propKind) {
        var property = existing && existing.owner === cls && existing.kind === 'property' ? existing : null;
        if (existing && existing.owner === cls && !property) {
          linker.error(unit, '\'' + p.name + '\' is already declared in this class', at);
          return;
        }
        if (property && property[p.propKind + 'Own']) {
          linker.error(unit, ACCESSOR_NAMES[p.propKind] + ' ' + p.name + ' is already declared in this class', at);
          return;
        }
        if (!property) {
          property = { kind: 'property', access: PRIVATE, get: null, 'let': null, set: null, isDefault: false, node: p };
          if (inherited && inherited.kind === 'property') {
            property.get = inherited.get;
            property['let'] = inherited['let'];
            property.set = inherited.set;
            property.isDefault = inherited.isDefault;
          }
          add(property, p.name);
        }
        property[p.propKind] = slot;
        property[p.propKind + 'Own'] = true;
        if (p.isDefault) property.isDefault = true;
        property.access = Math.min(property.get ? property.get.access : PRIVATE, property['let'] ? property['let'].access : PRIVATE,
          property.set ? property.set.access : PRIVATE);
      } else {
        if (existing && existing.owner === cls) {
          linker.error(unit, '\'' + p.name + '\' is already declared in this class (one procedure per name)', at);
          return;
        }
        add({
          kind: 'method', access: access, proc: proc, isFunction: p.isFunction, overridable: slot.overridable, abstract: p.mustOverride,
          isDefault: p.isDefault || (replaced ? !!replaced.isDefault : false),
          /* A Sub that overrides an Automatable one is the same step, and stays marked. */
          automatable: !!p.automatable || (replaced ? !!replaced.automatable : false), node: p
        }, p.name).origin = slot.origin;
      }
    });

    /* A Page or Control block: the names of its child blocks, and the hidden procedure that builds what it describes. */
    if (cls.design !== null) designerNames(linker, cls);

    /* Sub New: every class has one, so that construction always runs the same way. */
    if (!cls.ctor) {
      var made = new Procedure('New', unit);
      made.cls = cls;
      made.title = cls.name + '.New';
      made.kind = 'sub';
      made.noResult = true;
      /* Not the script's code: an error in it (the host failing to create the base object) is placed at the New that ran it. */
      made.hidden = true;
      made.line = node.line;
      made.node = null;
      cls.ctor = made;
    }

    /* The Default member: one for the whole chain. */
    cls.own.forEach(function (member) {
      if (!member.isDefault || member === cls.defaultMember) return;
      var at = where(member.node);
      var previous = cls.defaultMember;
      if (previous && previous.key !== member.key) {
        linker.error(unit, 'Only one member can be Default; \'' + previous.name + '\' ' +
          (previous.owner === cls ? 'is marked Default as well' : 'of the base class \'' + previous.owner.name + '\' already is'), at);
        return;
      }
      var first = member.kind === 'method' ? member.proc : (member.get || member['let'] || member.set).proc;
      var needed = member.kind === 'property' && !member.get ? 2 : 1;
      if (first.params.length < needed) {
        linker.error(unit, 'The Default member \'' + member.name + '\' must take at least one parameter', at);
      }
      cls.defaultMember = member;
    });

    /* MustOverride members must be gone by the time a class can be created. */
    if (!cls.mustInherit && !cls.unresolved) {
      members.forEach(function (member) {
        var pending = [];
        /* (A MustOverride member of the class's own is reported where it stands.) */
        if (member.kind === 'method' && member.abstract && member.owner !== cls) pending.push(member.owner.name + '.' + member.name);
        if (member.kind === 'property') {
          ACCESSORS.forEach(function (a) {
            if (member[a] && member[a].abstract && member[a].owner !== cls) pending.push(ACCESSOR_NAMES[a] + ' ' + member[a].owner.name + '.' + member.name);
          });
        }
        pending.forEach(function (text) {
          linker.error(unit, 'Class \'' + cls.name + '\' must override ' + text + ' (it is MustOverride), or be declared MustInherit', where(node));
        });
      });
    }
    cls.state = 2;
  }

  /**
   * The child blocks of a designer class: each name once (ignoring case) and not the name of a
   * member the class declares itself. The names join those of the base classes in cls.children,
   * which is where code in the class finds them by bare name.
   */
  function designerNames(linker, cls) {
    var unit = cls.unit;
    var own = new Map();
    var first = null;
    function visit(items) {
      items.forEach(function (item) {
        if (item.kind !== 'Child') return;
        var key = item.name.toLowerCase();
        var at = { line: item.nameLine, column: item.nameColumn };
        var member = cls.members.get(key);
        if (first === null) first = item;
        if (own.has(key)) {
          linker.error(unit, '\'' + item.name + '\' is already the name of a child block in this ' + cls.designer + ' block', at);
        } else if (member && member.owner === cls) {
          linker.error(unit, '\'' + item.name + '\' is already declared in this ' + cls.designer + ' block as ' + describeMember(member), at);
        } else {
          own.set(key, item.name);
        }
        visit(item.items);
      });
    }
    visit(cls.design);
    if (own.size) {
      cls.children = new Map(cls.children);
      own.forEach(function (name, key) { cls.children.set(key, name); });
    }
    if (first !== null && !linker.lenient && !cls.unresolved) {
      if (!cls.hostClass) {
        linker.error(unit, 'Child blocks need a host base class; \'' + cls.name + '\' has none', first);
      } else if (typeof cls.hostClass.def.addChild !== 'function') {
        linker.error(unit, 'The host class \'' + cls.hostClass.name + '\' cannot take child blocks', first);
      }
    }
    if (cls.design.length) {
      var init = new B.Procedure('(designer)', unit);
      init.cls = cls;
      init.title = cls.name + '.(designer)';
      init.noResult = true;
      init.line = cls.node.line;
      init.node = null;
      cls.designInit = init;
      cls.designInits.push(init);
    }
  }

  /** Checks that a class has a matching public member for every member of each interface it says it implements. */
  function checkImplements(linker, cls) {
    var unit = cls.unit;
    /* With a base class that a trial compile cannot see, inherited members cannot be counted. */
    if (cls.unresolved) return;
    cls.interfaces.forEach(function (entry) {
      var iface = entry.def;
      iface.members.forEach(function (wanted) {
        var label = '\'' + iface.name + '.' + wanted.name + '\'';
        var intro = 'Class \'' + cls.name + '\' does not implement ' + label + ': ';
        var member = cls.members.get(wanted.key);
        function fail(text) {
          linker.error(unit, intro + text, entry.ref);
        }
        if (wanted.kind === 'event') {
          if (!member || member.kind !== 'event') fail('it needs an Event ' + wanted.name + ' with ' + plural(wanted.params.length, 'parameter'));
          else if (member.params.length !== wanted.params.length) fail('its event takes ' + plural(member.params.length, 'parameter') + ' instead of ' + wanted.params.length);
          return;
        }
        if (wanted.kind === 'method') {
          var kind = wanted.isFunction ? 'Function' : 'Sub';
          if (!member) fail('it needs a public ' + kind + ' ' + wanted.name + ' with ' + plural(wanted.params.length, 'parameter'));
          else if (member.kind !== 'method' || member.isFunction !== wanted.isFunction) fail('its member ' + wanted.name + ' is ' + describeMember(member) + ', not a ' + kind);
          else if (member.access !== PUBLIC) fail('its ' + kind + ' ' + wanted.name + ' is ' + ACCESS_NAMES[member.access] + ', not Public');
          else if (member.proc.params.length !== wanted.params.length) fail('its ' + kind + ' takes ' + plural(member.proc.params.length, 'parameter') + ' instead of ' + wanted.params.length);
          return;
        }
        ACCESSORS.forEach(function (a) {
          var signature = wanted[a];
          if (!signature) return;
          var name = ACCESSOR_NAMES[a] + ' ' + wanted.name;
          if (!member) fail('it needs a public ' + name + ' with ' + plural(signature.params.length, 'parameter'));
          else if (member.kind !== 'property') fail('its member ' + wanted.name + ' is ' + describeMember(member) + ', not a property');
          else if (!member[a]) fail('its property has no ' + name);
          else if (member[a].access !== PUBLIC) fail('its ' + name + ' is ' + ACCESS_NAMES[member[a].access] + ', not Public');
          else if (member[a].proc.params.length !== signature.params.length) {
            fail('its ' + name + ' takes ' + plural(member[a].proc.params.length, 'parameter') + ' instead of ' + signature.params.length);
          }
        });
      });
    });
  }

  /* ---- WithEvents ------------------------------------------------------- */

  /**
   * The procedures named variable_Something for one WithEvents variable, out of the candidates
   * (the procedures of its module, or the methods of its class). When the type of the variable is
   * a script class or an interface the events are known: a handler with the wrong number of
   * parameters is an error, and a name that is no event is left as an ordinary procedure, with a warning.
   */
  function findHandlers(linker, unit, symbol, candidates) {
    var prefix = symbol.name.toLowerCase() + '_';
    var type = symbol.cls;
    var handlers = [];
    candidates.forEach(function (proc) {
      var key = proc.name.toLowerCase();
      if (key.length <= prefix.length || key.slice(0, prefix.length) !== prefix) return;
      var eventName = proc.name.slice(prefix.length);
      var eventKey = eventName.toLowerCase();
      var at = proc.node ? where(proc.node) : { line: proc.line, column: 1 };
      if (type && (type.kind === 'class' || type.kind === 'interface')) {
        var event = type.members.get(eventKey);
        if (event && event.kind === 'event') {
          if (event.params.length !== proc.params.length) {
            linker.error(unit, 'The handler \'' + proc.name + '\' must take ' + plural(event.params.length, 'parameter') +
              ', as the event \'' + event.name + '\' of \'' + type.name + '\' does', at);
            return;
          }
        } else if (!(type.kind === 'class' && type.open)) {
          linker.warn(unit, '\'' + proc.name + '\' looks like an event handler, but \'' + type.name + '\' has no event \'' + eventName +
            '\'; it is an ordinary procedure', at);
          return;
        }
      } else if (type && type.kind === 'native') {
        linker.warn(unit, '\'' + proc.name + '\' looks like an event handler, but a ' + type.name + ' has no events; it is an ordinary procedure', at);
        return;
      }
      handlers.push({ key: eventKey, name: eventName, procKey: key, proc: proc });
    });
    return handlers;
  }

  function bindHandlers(linker, unit) {
    unit.symbols.forEach(function (symbol) {
      if (symbol.kind === 'var' && symbol.withEvents && symbol.unit === unit) symbol.handlers = findHandlers(linker, unit, symbol, unit.procs);
    });
    unit.classes.forEach(function (cls) {
      var methods = cls.own.filter(function (m) { return m.kind === 'method'; }).map(function (m) { return m.proc; });
      cls.own.forEach(function (member) {
        if (member.kind === 'field' && member.symbol.withEvents) member.symbol.handlers = findHandlers(linker, unit, member.symbol, methods);
      });
    });
  }

  /**
   * For a class on top of a host class: which of its procedures are handlers for the events of the
   * host base object itself (selfName_Event), and which may be handlers for members of that
   * object (member_Event, decided when an instance is created). Checked against the host
   * class's list of events when it gives one.
   */
  function hostHandlers(linker, cls) {
    if (!cls.hostClass) return;
    var def = cls.hostClass.def;
    var selfName = String(def.selfName || 'Me').toLowerCase();
    var events = Array.isArray(def.events) ? def.events.map(function (e) { return String(e).toLowerCase(); }) : null;
    var self = [];
    var member = [];
    var fields = new Set();
    cls.members.forEach(function (m) {
      if (m.kind === 'field' && m.symbol.withEvents) fields.add(m.key);
    });
    cls.members.forEach(function (m) {
      if (m.kind !== 'method') return;
      var split = m.key.lastIndexOf('_');
      if (split <= 0 || split === m.key.length - 1) return;
      var owner = m.key.slice(0, split);
      var eventName = m.name.slice(split + 1);
      if (fields.has(owner) || m.key === 'class_initialize') return;
      if (owner === selfName) {
        if (events && events.indexOf(eventName.toLowerCase()) < 0) {
          if (m.owner === cls) {
            linker.warn(cls.unit, '\'' + m.name + '\' looks like an event handler, but \'' + cls.hostClass.name + '\' has no event \'' + eventName +
              '\'; it is an ordinary procedure', where(m.node));
          }
          return;
        }
        self.push({ key: eventName.toLowerCase(), name: eventName, procKey: m.key });
      } else {
        member.push({ owner: m.name.slice(0, split), key: eventName.toLowerCase(), name: eventName, procKey: m.key });
      }
    });
    cls.selfHandlers = self;
    cls.memberHandlers = member;
  }

  /** Pass 2 for everything being linked: interfaces, then classes base first, then the checks that need both. */
  function resolve(linker, units) {
    units.forEach(function (unit) {
      unit.interfaces.forEach(function (iface) { resolveInterface(linker, iface); });
    });
    units.forEach(function (unit) {
      unit.classes.forEach(function (cls) { buildClass(linker, cls); });
    });
    units.forEach(function (unit) {
      unit.classes.forEach(function (cls) {
        checkImplements(linker, cls);
        hostHandlers(linker, cls);
      });
    });
  }

  B.classes = {
    PUBLIC: PUBLIC, PROTECTED: PROTECTED, PRIVATE: PRIVATE, accessNames: ACCESS_NAMES, accessorNames: ACCESSOR_NAMES,
    ClassDef: ClassDef, InterfaceDef: InterfaceDef, EnumDef: EnumDef, HostType: HostType, NativeType: NativeType,
    accessible: accessible, declare: declare, resolve: resolve, bindHandlers: bindHandlers, paramList: paramList
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
