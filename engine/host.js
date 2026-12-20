/*
 * BasicScript: the boundary between scripts and the host.
 *
 * Everything that touches a JavaScript value the host supplied lives here: converting
 * values in both directions, finding members without regard to case, the symbol-keyed
 * hooks a host object may define, and turning host exceptions into error 440.
 *
 * Functions that call into the host return either the JavaScript result or a promise of
 * it; the virtual machine suspends on the promise. then() keeps that uniform.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var BArray = B.BArray;
  var DateValue = B.DateValue;
  var Null = B.Null;
  var Missing = B.Missing;
  var err = B.err;

  B.hostGet = Symbol('BasicScript.hostGet');
  B.hostSet = Symbol('BasicScript.hostSet');
  B.hostCall = Symbol('BasicScript.hostCall');
  B.hostLet = Symbol('BasicScript.hostLet');
  B.hostEnumerate = Symbol('BasicScript.hostEnumerate');
  /** (eventName, callback): subscribes a script's handler procedure to an event of the host object. */
  B.hostListen = Symbol('BasicScript.hostListen');
  /** On a host base object: the instance of the script class built on top of it. */
  B.scriptSelf = Symbol('BasicScript.scriptSelf');
  var SCRIPT_SELF = B.scriptSelf;
  var Instance = B.Instance;
  /** Returned by hostGet and resolveGlobal to say "not mine". */
  B.noSuchMember = Object.freeze({ toString: function () { return 'BasicScript.noSuchMember'; } });

  /* Made without a prototype, key by key: in an object literal, __proto__ names the prototype and adds no key. */
  var HIDDEN = Object.create(null);
  HIDDEN.constructor = true;
  HIDDEN.prototype = true;
  HIDDEN['__proto__'] = true;
  var FUNCTION_HIDDEN = Object.create(null);
  FUNCTION_HIDDEN.caller = true;
  FUNCTION_HIDDEN.arguments = true;

  function isThenable(v) {
    return v !== null && (typeof v === 'object' || typeof v === 'function') && typeof v.then === 'function';
  }

  /** fn(value) now, or when the promise resolves. */
  function then(value, fn) {
    return isThenable(value) ? value.then(fn) : fn(value);
  }

  /**
   * The error a script sees for something thrown or rejected by the host: number 440 with
   * the host's message and the original as cause. Errors the engine itself raised while
   * serving the call (not yet given a position) pass through unchanged.
   */
  function hostError(e) {
    if (e instanceof B.RuntimeError && e.script === undefined) return e;
    var message = e && typeof e.message === 'string' && e.message !== '' ? e.message : String(e);
    var error = new B.RuntimeError(440, null, message);
    error.cause = e;
    return error;
  }

  function callHost(fn, self, args) {
    try {
      return fn.apply(self, args);
    } catch (e) {
      throw hostError(e);
    }
  }

  /* ---- Values --------------------------------------------------------- */

  function isDate(v) {
    return Object.prototype.toString.call(v) === '[object Date]';
  }

  /**
   * JavaScript value to BASIC value. Promises are not handled here; callers await them first.
   * A host object that is the host base object of a script instance comes in as that instance.
   */
  function fromHost(v) {
    switch (typeof v) {
      case 'number': case 'string': case 'boolean': case 'undefined': return v;
      case 'bigint': return Number(v);
      case 'function': return v;
    }
    if (v === null) return null;
    if (Array.isArray(v)) return BArray.from(v.map(fromHost), 0);
    if (isDate(v)) {
      var time = v.getTime();
      return time !== time ? Null : new DateValue(B.fromJsDate(v));
    }
    if (v instanceof Instance) return v;
    var self;
    try {
      self = v[SCRIPT_SELF];
    } catch (e) {
      self = undefined;
    }
    return self instanceof Instance ? self : v;
  }

  function nested(array, dimension, offset, stride) {
    var count = array.ub[dimension] - array.lb[dimension] + 1;
    var out = new Array(count);
    for (var i = 0; i < count; i++) {
      var at = offset + i * stride[dimension];
      out[i] = dimension === array.lb.length - 1 ? toHost(array.data[at]) : nested(array, dimension + 1, at, stride);
    }
    return out;
  }

  /**
   * BASIC value to JavaScript value. An instance of a script class crosses as itself (opaque to
   * the host), unless it has a host base object: then the host gets that object.
   */
  function toHost(v) {
    if (typeof v !== 'object' || v === null) return v;
    if (v instanceof Instance) return v.host !== null ? v.host : v;
    if (v instanceof DateValue) return B.toJsDate(v.v);
    if (v === Null) return null;
    if (v === Missing) return undefined;
    if (v instanceof BArray) {
      if (!v.allocated) return [];
      var stride = [];
      var size = 1;
      for (var d = 0; d < v.lb.length; d++) {
        stride.push(size);
        size *= v.ub[d] - v.lb[d] + 1;
      }
      return nested(v, 0, 0, stride);
    }
    return v;
  }

  function toHostArgs(args) {
    var out = new Array(args.length);
    for (var i = 0; i < args.length; i++) out[i] = toHost(args[i]);
    return out;
  }

  /* ---- Members -------------------------------------------------------- */

  function hidden(name) {
    return name === '' || name.charAt(0) === '_' || HIDDEN[name.toLowerCase()] === true;
  }

  var hasOwn = Object.prototype.hasOwnProperty;

  /**
   * Is this where the members of a host object end: Object.prototype or Function.prototype,
   * of this JavaScript realm or of another (a frame, a context of Node's vm)? Those of another
   * realm are other objects than ours, so they are known by what they hold.
   */
  function isRoot(o) {
    if (o === Object.prototype || o === Function.prototype) return true;
    var parent = Object.getPrototypeOf(o);
    if (parent === null) return hasOwn.call(o, 'hasOwnProperty') && hasOwn.call(o, 'isPrototypeOf');
    return typeof o === 'function' && hasOwn.call(o, 'call') && hasOwn.call(o, 'apply') && hasOwn.call(o, 'bind');
  }

  /**
   * The property key a BASIC member name stands for: an exact match first, then one that
   * differs only in case, along the prototype chain up to (not including) Object.prototype
   * and Function.prototype, of any realm. Names starting with '_' and constructor, prototype,
   * __proto__ are never found. Returns undefined when there is no such member.
   */
  function findMember(object, name) {
    if (hidden(name)) return undefined;
    /* While a function runs, its caller and arguments lead to whoever called it. */
    if (typeof object === 'function' && FUNCTION_HIDDEN[name.toLowerCase()] === true) return undefined;
    var o;
    for (o = object; o && !isRoot(o); o = Object.getPrototypeOf(o)) {
      if (hasOwn.call(o, name)) return name;
    }
    var lower = name.toLowerCase();
    for (o = object; o && !isRoot(o); o = Object.getPrototypeOf(o)) {
      var keys = Object.getOwnPropertyNames(o);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === lower && !hidden(keys[i])) return keys[i];      // lower is neither hidden nor, for a function, caller or arguments
      }
    }
    return undefined;
  }

  function requireObject(object) {
    if (object === null) throw err(91);
    if (!B.isObjectRef(object)) throw err(424);
  }

  function subscript(v, length) {
    var i = typeof v === 'number' ? B.roundEven(v) : B.roundEven(B.toNumber(fromHost(v)));
    if (i < 0 || i >= length) throw err(9);
    return i;
  }

  /** value(args) for a value that came from the host: an array element, or the call hook. */
  function indexValue(value, args, name) {
    var i;
    if (Array.isArray(value)) {
      for (i = 0; i < args.length; i++) {
        if (!Array.isArray(value)) throw err(9);
        value = value[subscript(args[i], value.length)];
      }
      return value;
    }
    if (value instanceof BArray) {
      var subscripts = args.map(function (a) { return B.roundEven(B.toNumber(a)); });
      return value.data[value.offset(subscripts)];
    }
    if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
      if (typeof value[B.hostCall] === 'function') return callHost(value[B.hostCall], value, [args]);
      if (typeof value === 'function') return callHost(value, undefined, args);
    }
    throw err(438, name);
  }

  function plainGet(object, name, args) {
    var key = findMember(object, name);
    if (key === undefined) throw err(438, name);
    var value;
    try {
      value = object[key];
    } catch (e) {
      throw hostError(e);
    }
    if (typeof value === 'function') return callHost(value, object, args || []);
    if (!args || !args.length) return value;
    return then(value, function (v) { return indexValue(v, args, name); });
  }

  /**
   * object.name, or object.name(args) when args is an array (of BASIC values).
   * @returns the JavaScript result, or a promise of it
   */
  function getMember(object, name, args) {
    requireObject(object);
    var hostArgs = args ? toHostArgs(args) : undefined;
    var hook = object[B.hostGet];
    if (typeof hook === 'function') {
      return then(callHost(hook, object, [name, hostArgs]), function (v) {
        return v === B.noSuchMember ? plainGet(object, name, hostArgs) : v;
      });
    }
    return plainGet(object, name, hostArgs);
  }

  function assignable(value, isSet) {
    if (isSet) {
      if (!B.isObjectRef(value)) throw err(424);
    } else if (B.isObjectRef(value)) {
      throw err(13);
    }
    return toHost(value);
  }

  function plainSet(object, name, value) {
    var key = findMember(object, name);
    if (key === undefined) throw err(438, name);
    try {
      object[key] = value;
    } catch (e) {
      throw hostError(e);
    }
    return undefined;
  }

  /** object.name = value, or Set object.name = value. */
  function setMember(object, name, value, isSet) {
    requireObject(object);
    var hostValue = assignable(value, isSet);
    var hook = object[B.hostSet];
    if (typeof hook === 'function') {
      return then(callHost(hook, object, [name, hostValue]), function (handled) {
        return handled === true ? undefined : plainSet(object, name, hostValue);
      });
    }
    return plainSet(object, name, hostValue);
  }

  /** target(args) = value for a value that came from the host: an element of a JavaScript array, or the let hook. */
  function letValue(target, args, hostValue, name) {
    if (Array.isArray(target)) {
      for (var i = 0; i < args.length - 1; i++) {
        target = target[subscript(args[i], target.length)];
        if (!Array.isArray(target)) throw err(9);
      }
      if (!args.length) throw err(9);
      var last = subscript(args[args.length - 1], target.length);
      // A list the host has frozen (a control's List, say) is the host's to change, not the script's.
      if (Object.isFrozen(target)) {
        throw hostError(new Error((name ? name : 'This list') + ' cannot be changed one item at a time: assign the whole list, or use the methods the object offers for it'));
      }
      target[last] = hostValue;
      return undefined;
    }
    if (target !== null && (typeof target === 'object' || typeof target === 'function') && typeof target[B.hostLet] === 'function') {
      return then(callHost(target[B.hostLet], target, [args, hostValue]), function () { return undefined; });
    }
    throw err(438, name);
  }

  /** object.name(args) = value. */
  function letMember(object, name, args, value, isSet) {
    requireObject(object);
    var hostValue = assignable(value, isSet);
    var hostArgs = toHostArgs(args);
    var hook = object[B.hostGet];
    var target;
    if (typeof hook === 'function') {
      target = then(callHost(hook, object, [name, undefined]), function (v) {
        return v === B.noSuchMember ? plainGet(object, name, undefined) : v;
      });
    } else {
      target = plainGet(object, name, undefined);
    }
    return then(target, function (t) { return letValue(t, hostArgs, hostValue, name); });
  }

  /** value(args) where value is not a BASIC array: the call hook, a function, or an array the host handed over raw. */
  function callValue(value, args, name) {
    if (value === null) throw err(91);
    if (!B.isObjectRef(value)) throw err(13);
    return indexValue(value, toHostArgs(args), name);
  }

  /** value(args) = x where value is not a BASIC array. */
  function letIndexed(value, args, x, isSet) {
    if (value === null) throw err(91);
    if (!B.isObjectRef(value)) throw err(13);
    return letValue(value, toHostArgs(args), assignable(x, isSet));
  }

  /* ---- Data ----------------------------------------------------------- */

  function copyData(value, above) {
    if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
      return typeof value === 'symbol' ? undefined : value;
    }
    if (typeof value === 'function') return undefined;
    if (isDate(value)) return new Date(value.getTime());
    if (above.indexOf(value) >= 0) throw new TypeError('BasicScript.data: the value contains itself');
    above.push(value);
    var out;
    var i;
    if (Array.isArray(value)) {
      out = new Array(value.length);
      for (i = 0; i < value.length; i++) out[i] = copyData(value[i], above);
    } else if (Object.prototype.toString.call(value) === '[object Set]') {
      out = [];
      value.forEach(function (item) { out.push(copyData(item, above)); });
    } else {
      out = Object.create(null);
      if (Object.prototype.toString.call(value) === '[object Map]') {
        value.forEach(function (item, key) {
          if (typeof item !== 'function' && typeof item !== 'symbol') out[String(key)] = copyData(item, above);
        });
      } else {
        var keys = Object.keys(value);
        for (i = 0; i < keys.length; i++) {
          var item = value[keys[i]];
          if (typeof item !== 'function' && typeof item !== 'symbol') out[keys[i]] = copyData(item, above);
        }
      }
    }
    above.pop();
    return Object.freeze(out);
  }

  /**
   * A value as data, for a host to hand to scripts: a copy that a script can read and can
   * neither change nor call, and that leads nowhere else.
   *
   *   plain values and dates   are copied
   *   arrays and Sets          become frozen arrays of copies
   *   objects and Maps         become frozen objects without a prototype, holding copies of
   *                            their own enumerable properties (a getter is read once, now)
   *   functions and symbols    are left out
   *
   * A value that contains itself is a TypeError. What the host changes afterwards in the
   * original does not show in the copy.
   */
  function data(value) {
    return copyData(value, []);
  }

  B.data = data;

  /* ---- For Each ------------------------------------------------------- */

  /** The state of one For Each loop: a position in a BASIC array, or a JavaScript iterator. */
  class Enumerator {
    constructor(array, iterator) {
      this.array = array;
      this.iterator = iterator;
      this.index = 0;
    }
  }

  function iterate(source) {
    if (source instanceof BArray) {
      if (!source.allocated) throw err(9);
      return new Enumerator(source, null);
    }
    if (Array.isArray(source)) return new Enumerator(fromHost(source), null);
    if (source === null || source === undefined || typeof source[Symbol.iterator] !== 'function') throw err(438);
    return new Enumerator(null, callHost(source[Symbol.iterator], source, []));
  }

  /** @returns an Enumerator, or a promise of one */
  function enumerate(value) {
    if (value instanceof BArray) return iterate(value);
    if (value === null) throw err(91);
    if (!B.isObjectRef(value)) throw err(13);
    var hook = value[B.hostEnumerate];
    if (typeof hook === 'function') return then(callHost(hook, value, []), iterate);
    return iterate(value);
  }

  B.host = {
    isThenable: isThenable,
    then: then,
    hostError: hostError,
    callHost: callHost,
    fromHost: fromHost,
    toHost: toHost,
    toHostArgs: toHostArgs,
    findMember: findMember,
    getMember: getMember,
    setMember: setMember,
    letMember: letMember,
    callValue: callValue,
    letIndexed: letIndexed,
    enumerate: enumerate,
    Enumerator: Enumerator
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
