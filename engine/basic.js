/*
 * BasicScript: namespace, error classes, value model, conversions and operators.
 *
 * The engine is a stand-alone library: no DOM, no framework, no dependency.
 * Each file is a plain browser script that attaches to globalThis.BasicScript; the same
 * files run under Node, where index.js loads them. Load order:
 *
 *   engine/basic.js      this file
 *   engine/lexer.js      source text to tokens
 *   engine/parser.js     tokens to a syntax tree
 *   engine/builtins.js   built-in functions and constants, BasicScript.reservedNames
 *   engine/classes.js    classes, interfaces and enums at link time: members, inheritance, checks
 *   engine/compiler.js   syntax tree to instructions, linking, BasicScript.compile
 *   engine/host.js       crossing between BASIC and JavaScript values and objects
 *   engine/objects.js    objects at run time: instances, Collection, Dictionary, Err, events
 *   engine/vm.js         the virtual machine and BasicScript.Runtime
 *
 * Run-time values:
 *   number, string, Boolean   the JavaScript primitive
 *   Empty                     undefined
 *   Nothing                   null
 *   Null                      the BasicScript.Null sentinel
 *   date                      a DateValue (OLE date number, local time)
 *   array                     a BArray
 *   object reference          an Instance (of a script class), a Collection, a Dictionary,
 *                             or any other JavaScript object or function (a host object)
 */
(function (root) {
  'use strict';

  var B = root.BasicScript = root.BasicScript || {};
  B.version = '0.10.0';

  /* ---- Errors --------------------------------------------------------- */

  /*
   * The standard texts of Visual Basic's run-time errors, for Err.Description and for
   * Err.Raise without a description. The engine itself raises only some of these (see the
   * specifications); the others are here so that a script raising them gets the usual text.
   */
  var MESSAGES = {
    3: 'Return without GoSub',
    5: 'Invalid procedure call or argument',
    6: 'Overflow',
    7: 'Out of memory',
    9: 'Subscript out of range',
    10: 'This array is fixed or temporarily locked',
    11: 'Division by zero',
    13: 'Type mismatch',
    14: 'Out of string space',
    16: 'Expression too complex',
    17: 'Can\'t perform requested operation',
    18: 'User interrupt occurred',
    20: 'Resume without error',
    28: 'Out of stack space',
    35: 'Sub or Function not defined',
    47: 'Too many DLL application clients',
    48: 'Error in loading DLL',
    49: 'Bad DLL calling convention',
    51: 'Internal error',
    52: 'Bad file name or number',
    53: 'File not found',
    54: 'Bad file mode',
    55: 'File already open',
    57: 'Device I/O error',
    58: 'File already exists',
    59: 'Bad record length',
    61: 'Disk full',
    62: 'Input past end of file',
    63: 'Bad record number',
    67: 'Too many files',
    68: 'Device unavailable',
    70: 'Permission denied',
    71: 'Disk not ready',
    74: 'Can\'t rename with different drive',
    75: 'Path/File access error',
    76: 'Path not found',
    91: 'Object variable not set',
    92: 'For loop not initialized',
    93: 'Invalid pattern string',
    94: 'Invalid use of Null',
    380: 'Invalid property value',
    381: 'Invalid property array index',
    383: 'Property is read-only',
    385: 'Need property array index',
    394: 'Property is write-only',
    422: 'Property not found',
    423: 'Property or method not found',
    424: 'Object required',
    429: 'Object cannot be created',
    430: 'Class doesn\'t support Automation',
    438: 'Object doesn\'t support this property or method',
    440: 'Automation error',
    443: 'Automation object doesn\'t have a default value',
    445: 'Object doesn\'t support this action',
    446: 'Object doesn\'t support named arguments',
    448: 'Named argument not found',
    449: 'Argument not optional',
    450: 'Wrong number of arguments',
    451: 'Object not a collection',
    457: 'This key is already associated with an element of this collection',
    459: 'Object or class does not support the set of events',
    461: 'Method or data member not found',
    32811: 'Element not found',
    1001: 'Step limit exceeded',
    1002: 'Time limit exceeded'
  };

  /** Raised by BasicScript.compile for syntax errors and by linking for link-time errors. */
  class CompileError extends Error {
    /** @param errors every problem found, each { message, script, line, column }, in source order */
    constructor(errors) {
      var first = errors[0];
      super(first.message + (errors.length > 1 ? ' (and ' + (errors.length - 1) + ' more)' : ''));
      this.name = 'CompileError';
      this.script = first.script;
      this.line = first.line;
      this.column = first.column;
      this.errors = errors;
    }
  }

  /**
   * An error raised while a script runs. The virtual machine fills in script, line,
   * column and basicStack when the error leaves the instruction that raised it.
   */
  class RuntimeError extends Error {
    constructor(number, detail, message) {
      var text = message || MESSAGES[number] || 'Error ' + number;
      /* No JavaScript stack: scripts that handle errors raise many, and what matters is basicStack. (Where the engine lets the limit be set.) */
      var limit = Error.stackTraceLimit;
      if (typeof limit === 'number') Error.stackTraceLimit = 0;
      super(detail ? text + ': ' + detail : text);
      if (typeof limit === 'number') Error.stackTraceLimit = limit;
      this.name = 'RuntimeError';
      this.number = number;
      /** What Err.Raise was given as the source; undefined for errors the engine raises. */
      this.source = undefined;
      this.script = undefined;
      this.line = undefined;
      this.column = undefined;
      this.basicStack = [];
    }
  }

  /** What run() and call() reject with when Runtime.abort() stops them. */
  class AbortError extends Error {
    constructor() {
      super('The program was aborted');
      this.name = 'AbortError';
    }
  }

  function err(number, detail) {
    return new RuntimeError(number, detail);
  }

  B.CompileError = CompileError;
  B.RuntimeError = RuntimeError;
  B.AbortError = AbortError;
  B.errorMessages = MESSAGES;
  B.ERR_STEP_LIMIT = 1001;
  B.ERR_TIME_LIMIT = 1002;
  B.err = err;

  /* ---- Value model ---------------------------------------------------- */

  class NullValue {
    toString() { return 'Null'; }
  }
  class MissingValue {
    toString() { return 'Missing'; }
  }

  /** The value of the BASIC literal Null. */
  var Null = Object.freeze(new NullValue());
  /** What an omitted Optional Variant parameter holds; IsMissing tests for it. */
  var Missing = Object.freeze(new MissingValue());

  /** A date: days since 30 Dec 1899, the fraction being the time of day (an OLE date), in local time. */
  class DateValue {
    constructor(v) {
      this.v = v;
    }
  }

  /**
   * Storage that a ByRef parameter aliases: slot i of array a (a frame's locals, a module's
   * variables, an array's elements, an instance's fields), t, the declared type of that storage,
   * and c, the class or interface an Object storage is declared as (null when it takes any object).
   */
  class Ref {
    constructor(a, i, t, c) {
      this.a = a;
      this.i = i;
      this.t = t || 0;
      this.c = c || null;
    }
  }

  /**
   * An object of a class written in BASIC. cls is its class (a ClassDef of classes.js), f its
   * fields, those of the base classes first. host is the host base object when the class chain
   * ends in a host class, and subs what the instance has subscribed to there; sinks are the
   * WithEvents variables listening to it, in the order they were attached; state is 0 until
   * its first constructor starts, 1 while it is being constructed and 2 afterwards.
   */
  class Instance {
    constructor(cls, fields) {
      this.cls = cls;
      this.f = fields;
      this.host = null;
      this.subs = null;
      this.sinks = null;
      this.state = 0;
    }
  }

  var T = {
    VARIANT: 0, BYTE: 1, INTEGER: 2, LONG: 3, SINGLE: 4, DOUBLE: 5,
    CURRENCY: 6, BOOLEAN: 7, STRING: 8, DATE: 9, OBJECT: 10
  };
  var TYPE_NAMES = ['Variant', 'Byte', 'Integer', 'Long', 'Single', 'Double', 'Currency', 'Boolean', 'String', 'Date', 'Object'];
  var VARTYPES = [12, 17, 2, 3, 4, 5, 6, 11, 8, 7, 9];
  var DATE_ZERO = Object.freeze(new DateValue(0));
  var DEFAULTS = [undefined, 0, 0, 0, 0, 0, 0, false, '', DATE_ZERO, null];
  var MAX_ELEMENTS = 1 << 26;

  /**
   * An array. Elements are stored first index fastest (as VB does), so ReDim Preserve
   * on the last dimension only changes the length of data.
   * A variable declared as an array owns one BArray for its whole life: ReDim, Erase and
   * whole-array assignment change it in place, which is what lets a procedure that was
   * passed the array see those changes. lb is null while a dynamic array is unallocated.
   */
  class BArray {
    constructor(type, lb, ub, fixed) {
      this.type = type || 0;
      /** For an array declared As a class or interface: what its elements must be instances of. */
      this.cls = null;
      this.fixed = !!fixed;
      this.lb = null;
      this.ub = null;
      this.data = null;
      if (lb) this.allocate(lb, ub);
    }

    /** A one-dimensional Variant array over the given values. */
    static from(values, lowerBound) {
      var lb = lowerBound || 0;
      var array = new BArray(T.VARIANT);
      array.lb = [lb];
      array.ub = [lb + values.length - 1];
      array.data = values.slice();
      return array;
    }

    get allocated() {
      return this.lb !== null;
    }

    allocate(lb, ub) {
      var size = 1;
      for (var d = 0; d < lb.length; d++) {
        if (ub[d] < lb[d] - 1) throw err(9);
        size *= ub[d] - lb[d] + 1;
      }
      if (size > MAX_ELEMENTS) throw err(7);
      var data = new Array(size);
      var value = DEFAULTS[this.type];
      if (value !== undefined) data.fill(value);
      this.lb = lb.slice();
      this.ub = ub.slice();
      this.data = data;
    }

    /** ReDim: new bounds, optionally keeping the elements (only the last upper bound may then change). */
    redim(lb, ub, preserve) {
      if (this.fixed) throw err(10);
      if (!preserve || this.lb === null) {
        this.allocate(lb, ub);
        return;
      }
      var last = lb.length - 1;
      if (lb.length !== this.lb.length) throw err(9);
      for (var d = 0; d <= last; d++) {
        if (lb[d] !== this.lb[d] || (d < last && ub[d] !== this.ub[d])) throw err(9);
      }
      if (ub[last] < lb[last] - 1) throw err(9);
      var size = 1;
      for (d = 0; d <= last; d++) size *= ub[d] - lb[d] + 1;
      if (size > MAX_ELEMENTS) throw err(7);
      var old = this.data.length;
      this.data.length = size;
      var value = DEFAULTS[this.type];
      if (size > old) this.data.fill(value, old);
      this.ub[last] = ub[last];
    }

    /** Erase: a fixed array goes back to default values, a dynamic one becomes unallocated. */
    erase() {
      if (this.fixed) {
        this.data.fill(DEFAULTS[this.type]);
      } else {
        this.lb = null;
        this.ub = null;
        this.data = null;
      }
    }

    /** Position in data of the element with the given subscripts (already whole numbers). */
    offset(subscripts) {
      var lb = this.lb;
      if (lb === null || subscripts.length !== lb.length) throw err(9);
      var ub = this.ub;
      var at = 0;
      var stride = 1;
      for (var d = 0; d < lb.length; d++) {
        var s = subscripts[d];
        if (s < lb[d] || s > ub[d]) throw err(9);
        at += (s - lb[d]) * stride;
        stride *= ub[d] - lb[d] + 1;
      }
      return at;
    }

    /** An independent copy; arrays held in Variant elements are copied too. The copy is never fixed. */
    clone() {
      var copy = new BArray(this.type);
      copy.cls = this.cls;
      if (this.lb !== null) {
        copy.lb = this.lb.slice();
        copy.ub = this.ub.slice();
        copy.data = this.data.slice();
        if (this.type === T.VARIANT) {
          var data = copy.data;
          for (var i = 0; i < data.length; i++) {
            if (data[i] instanceof BArray) data[i] = data[i].clone();
          }
        }
      }
      return copy;
    }

    /** Whole-array assignment into a declared dynamic array: takes the source's shape and converted elements. */
    assign(source) {
      if (this.fixed) throw err(13);
      if (source.lb === null) {
        this.erase();
        return;
      }
      var copy = source.clone();
      var i;
      if (this.type === T.OBJECT) {
        for (i = 0; i < copy.data.length; i++) {
          var element = copy.data[i];
          if (!isObjectRef(element) || (this.cls !== null && element !== null && !this.cls.has(element))) throw err(13);
        }
      } else if (copy.type !== this.type) {
        for (i = 0; i < copy.data.length; i++) copy.data[i] = coerce(this.type, copy.data[i]);
      }
      this.lb = copy.lb;
      this.ub = copy.ub;
      this.data = copy.data;
    }
  }

  function isObjectRef(v) {
    if (v === null) return true;
    var t = typeof v;
    if (t === 'function') return true;
    return t === 'object' && !(v instanceof BArray) && !(v instanceof DateValue) && v !== Null && v !== Missing;
  }

  /** The error for using a non-scalar where a plain value is needed. */
  function notScalar(v) {
    if (v === null) return err(91);
    if (v === Null) return err(94);
    if (v instanceof BArray || v === Missing) return err(13);
    return err(438);
  }

  B.Null = Null;
  B.Missing = Missing;
  B.DateValue = DateValue;
  B.BArray = BArray;
  B.Ref = Ref;
  B.Instance = Instance;
  B.T = T;
  B.typeNames = TYPE_NAMES;
  B.defaults = DEFAULTS;
  B.isObjectRef = isObjectRef;

  /* ---- Numbers -------------------------------------------------------- */

  /** Rounds to a whole number, halves going to the even neighbour (VB's rule for CInt, CLng, \ and Mod). */
  function roundEven(x) {
    var r = Math.round(x);
    if (r - x === 0.5 && r % 2 !== 0) r -= 1;
    return r + 0;
  }

  /** Half-to-even rounding at a number of decimals, judged on the decimal digits a user sees (15 significant). */
  function roundDecimals(x, digits) {
    if (digits === 0) return roundEven(x);
    var scale = Math.pow(10, digits);
    var scaled = Number((x * scale).toPrecision(15));
    if (!isFinite(scaled)) return x;
    return roundEven(scaled) / scale;
  }

  var DECIMAL = /^[+-]?(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)$/;
  var HEX = /^&[hH]([0-9a-fA-F]+)(&?)$/;
  var OCT = /^&[oO]([0-7]+)(&?)$/;

  /** VB reads &HFFFF as the 16-bit Integer -1 and &HFFFFFFFF as the Long -1; a trailing & forces Long. */
  function radixValue(digits, radix, longSuffix) {
    var n = parseInt(digits, radix);
    if (n > 0xFFFFFFFF) return undefined;
    if (!longSuffix && n <= 0xFFFF) return n >= 0x8000 ? n - 0x10000 : n;
    return n >= 0x80000000 ? n - 0x100000000 : n;
  }

  /** The number a string stands for, or undefined when it is not numeric. */
  function parseNumber(s) {
    s = s.trim();
    if (DECIMAL.test(s)) {
      var n = Number(s);
      return isFinite(n) ? n : undefined;
    }
    var m = HEX.exec(s);
    if (m) return radixValue(m[1], 16, m[2] !== '');
    m = OCT.exec(s);
    if (m) return radixValue(m[1], 8, m[2] !== '');
    return undefined;
  }

  function toNumber(v) {
    switch (typeof v) {
      case 'number': return v;
      case 'boolean': return v ? -1 : 0;
      case 'undefined': return 0;
      case 'string':
        var n = parseNumber(v);
        if (n === undefined) throw err(DECIMAL.test(v.trim()) ? 6 : 13);
        return n;
    }
    if (v instanceof DateValue) return v.v;
    throw notScalar(v);
  }

  function toInteger(v, low, high) {
    var n = roundEven(toNumber(v));
    if (n < low || n > high) throw err(6);
    return n;
  }

  function toLong(v) {
    if (typeof v === 'number' && (v | 0) === v) return v;
    return toInteger(v, -2147483648, 2147483647);
  }

  function toSingle(v) {
    var n = toNumber(v);
    if (Math.abs(n) > 3.402823e38) throw err(6);
    return n === 0 ? 0 : Number(n.toPrecision(7));
  }

  function toCurrency(v) {
    var n = toNumber(v);
    if (Math.abs(n) > 922337203685477.5) throw err(6);
    return roundDecimals(n, 4);
  }

  /** Number to text: integers in full up to 15 digits, otherwise 15 significant digits, E notation outside 1E-5..1E15. */
  function numberToString(x) {
    if (x === 0) return '0';
    if (Math.abs(x) < 1e15 && Math.floor(x) === x) return String(x);
    if (x !== x) return 'NaN';
    if (x === Infinity) return 'Infinity';
    if (x === -Infinity) return '-Infinity';
    var m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(x.toExponential(14));
    var digits = (m[2] + (m[3] || '')).replace(/0+$/, '');
    var exponent = Number(m[4]);
    var text;
    if (exponent >= -5 && exponent <= 14) {
      if (exponent < 0) {
        text = '0.' + '0'.repeat(-exponent - 1) + digits;
      } else if (digits.length <= exponent + 1) {
        text = digits + '0'.repeat(exponent + 1 - digits.length);
      } else {
        text = digits.slice(0, exponent + 1) + '.' + digits.slice(exponent + 1);
      }
    } else {
      var e = Math.abs(exponent);
      text = digits.charAt(0) + (digits.length > 1 ? '.' + digits.slice(1) : '') +
        'E' + (exponent < 0 ? '-' : '+') + (e < 10 ? '0' + e : e);
    }
    return m[1] + text;
  }

  B.roundEven = roundEven;
  B.roundDecimals = roundDecimals;
  B.parseNumber = parseNumber;
  B.radixValue = radixValue;
  B.toNumber = toNumber;
  B.toLong = toLong;
  B.toInteger = toInteger;
  B.numberToString = numberToString;

  /* ---- Dates ---------------------------------------------------------- */

  var EPOCH = Date.UTC(1899, 11, 30);
  var DAY_MS = 86400000;
  var MIN_DATE = -657434;
  var MAX_DATE = 2958466;
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function makeDate(v) {
    if (!(v >= MIN_DATE && v < MAX_DATE)) throw err(6);
    return new DateValue(v);
  }

  /** Whole days from 30 Dec 1899 to the given calendar day; month and day may overflow, as in DateSerial. */
  function daysFromCivil(year, month, day) {
    var t = new Date(0);
    t.setUTCFullYear(year, month - 1, day);
    return Math.round((t.getTime() - EPOCH) / DAY_MS);
  }

  /** An OLE date from whole days and a time of day in days; before the epoch the fraction still counts forward. */
  function joinDate(days, time) {
    return days < 0 && time > 0 ? days - time : days + time;
  }

  function dateParts(v) {
    var days = v < 0 ? Math.ceil(v) : Math.floor(v);
    var seconds = Math.round(Math.abs(v - days) * 86400);
    if (seconds >= 86400) {
      seconds = 0;
      days += 1;
    }
    var t = new Date(EPOCH + days * DAY_MS);
    return {
      days: days,
      seconds: seconds,
      year: t.getUTCFullYear(),
      month: t.getUTCMonth() + 1,
      day: t.getUTCDate(),
      weekday: t.getUTCDay() + 1,
      hour: Math.floor(seconds / 3600),
      minute: Math.floor(seconds % 3600 / 60),
      second: seconds % 60
    };
  }

  function fromJsDate(d) {
    var ms = ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds();
    return joinDate(daysFromCivil(d.getFullYear(), d.getMonth() + 1, d.getDate()), ms / DAY_MS);
  }

  function toJsDate(v) {
    var days = v < 0 ? Math.ceil(v) : Math.floor(v);
    var ms = Math.round(Math.abs(v - days) * DAY_MS);
    var t = new Date(EPOCH + days * DAY_MS);
    var d = new Date(2000, 0, 1, 0, 0, 0, 0);
    d.setFullYear(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
    d.setMilliseconds(ms);
    return d;
  }

  function two(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function timeToString(p) {
    var hour = p.hour % 12 === 0 ? 12 : p.hour % 12;
    return hour + ':' + two(p.minute) + ':' + two(p.second) + (p.hour < 12 ? ' AM' : ' PM');
  }

  /** m/d/yyyy, with the time when it is not midnight, and the time alone when the date part is zero (so date 0 is 12:00:00 AM). */
  function dateToString(v) {
    var p = dateParts(v);
    if (p.days === 0) return timeToString(p);
    var text = p.month + '/' + p.day + '/' + p.year;
    return p.seconds === 0 ? text : text + ' ' + timeToString(p);
  }

  function fullYear(text) {
    var y = Number(text);
    if (text.length <= 2) return y < 30 ? 2000 + y : 1900 + y;
    return y;
  }

  function monthFromName(name) {
    var key = name.toLowerCase();
    if (key.length < 3) return 0;
    for (var i = 0; i < 12; i++) {
      var full = MONTH_NAMES[i].toLowerCase();
      if (full === key || (key.length === 3 && full.slice(0, 3) === key)) return i + 1;
    }
    return 0;
  }

  function civilDays(year, month, day) {
    if (year < 100 || year > 9999 || month < 1 || month > 12 || day < 1) return null;
    var days = daysFromCivil(year, month, day);
    return dateParts(days).day === day ? days : null;
  }

  function parseDatePart(s) {
    var m = /^(\d{1,4})\s*([\/\-])\s*(\d{1,2})\s*\2\s*(\d{1,4})$/.exec(s);
    if (m) {
      if (m[1].length > 2) return civilDays(Number(m[1]), Number(m[3]), Number(m[4]));
      return civilDays(fullYear(m[4]), Number(m[1]), Number(m[3]));
    }
    m = /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{1,4})$/.exec(s);
    if (m) return civilDays(fullYear(m[3]), monthFromName(m[1]), Number(m[2]));
    m = /^(\d{1,2})[\s\-]+([A-Za-z]+)\.?[\s\-,]+(\d{1,4})$/.exec(s);
    if (m) return civilDays(fullYear(m[3]), monthFromName(m[2]), Number(m[1]));
    return null;
  }

  /**
   * Reads a date, a time, or both: 12/14/2026, 2026-12-14, 14 Dec 2026, December 14, 2026,
   * 3:30 PM, 15:30:00, 2026-12-14T15:30:00. Returns the OLE date number, or null.
   */
  function parseDate(text) {
    var s = String(text).trim().replace(/^(\d{4}-\d{1,2}-\d{1,2})[Tt](?=\d)/, '$1 ');
    if (!s) return null;
    var time = null;
    var m = /(?:^|\s)(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*([AaPp][Mm])?$/.exec(s) ||
      /(?:^|\s)(\d{1,2})()()\s*([AaPp][Mm])$/.exec(s);
    if (m) {
      var hour = Number(m[1]);
      var minute = Number(m[2] || 0);
      var second = Number(m[3] || 0);
      if (m[4]) {
        if (hour < 1 || hour > 12) return null;
        hour = hour % 12 + (m[4].toLowerCase() === 'pm' ? 12 : 0);
      }
      if (hour > 23 || minute > 59 || second > 59) return null;
      time = (hour * 3600 + minute * 60 + second) / 86400;
      s = s.slice(0, m.index).trim();
      if (!s) return time;
    }
    var days = parseDatePart(s);
    if (days === null) return null;
    return joinDate(days, time || 0);
  }

  function toDate(v) {
    if (v instanceof DateValue) return v;
    if (typeof v === 'string') {
      var d = parseDate(v);
      if (d !== null) return new DateValue(d);
    }
    return makeDate(toNumber(v));
  }

  B.monthNames = MONTH_NAMES;
  B.dayNames = DAY_NAMES;
  B.makeDate = makeDate;
  B.daysFromCivil = daysFromCivil;
  B.joinDate = joinDate;
  B.dateParts = dateParts;
  B.fromJsDate = fromJsDate;
  B.toJsDate = toJsDate;
  B.dateToString = dateToString;
  B.parseDate = parseDate;
  B.toDate = toDate;

  /* ---- Conversions ---------------------------------------------------- */

  function toStr(v) {
    switch (typeof v) {
      case 'string': return v;
      case 'number': return numberToString(v);
      case 'boolean': return v ? 'True' : 'False';
      case 'undefined': return '';
    }
    if (v instanceof DateValue) return dateToString(v.v);
    throw notScalar(v);
  }

  function toBool(v) {
    switch (typeof v) {
      case 'boolean': return v;
      case 'number': return v !== 0;
      case 'undefined': return false;
      case 'string':
        var word = v.trim().toLowerCase();
        if (word === 'true') return true;
        if (word === 'false') return false;
        return toNumber(v) !== 0;
    }
    return toNumber(v) !== 0;
  }

  /** A condition: as CBool, except that Null counts as False. */
  function truthy(v) {
    if (v === true) return true;
    if (v === false || v === Null) return false;
    return toBool(v);
  }

  /**
   * Converts a value for a plain (Let) assignment to storage of the given declared type.
   * An object reference is refused (error 13): it needs Set. An array is copied.
   */
  function coerce(type, v) {
    switch (type) {
      case T.VARIANT:
        if (typeof v === 'object' || typeof v === 'function') {
          if (v instanceof BArray) return v.clone();
          if (isObjectRef(v)) throw err(13);
        }
        return v;
      case T.BYTE: return toInteger(v, 0, 255);
      case T.INTEGER: return toInteger(v, -32768, 32767);
      case T.LONG: return toLong(v);
      case T.SINGLE: return toSingle(v);
      case T.DOUBLE: return toNumber(v);
      case T.CURRENCY: return toCurrency(v);
      case T.BOOLEAN: return toBool(v);
      case T.STRING: return toStr(v);
      case T.DATE: return toDate(v);
      default: throw err(13);
    }
  }

  /**
   * Converts a value being bound to a parameter or stored by Set or For Each: like coerce,
   * except that object references are legal for Variant and Object, and arrays are not copied.
   */
  function coerceArg(type, v) {
    if (type === T.VARIANT) return v;
    if (type === T.OBJECT) {
      if (!isObjectRef(v)) throw err(13);
      return v;
    }
    return coerce(type, v);
  }

  function typeName(v) {
    switch (typeof v) {
      case 'number':
        if (Math.floor(v) === v) {
          if (v >= -32768 && v <= 32767) return 'Integer';
          if (v >= -2147483648 && v <= 2147483647) return 'Long';
        }
        return 'Double';
      case 'string': return 'String';
      case 'boolean': return 'Boolean';
      case 'undefined': return 'Empty';
      case 'function': return 'Object';
    }
    if (v === null) return 'Nothing';
    if (v === Null) return 'Null';
    if (v === Missing) return 'Error';
    if (v instanceof DateValue) return 'Date';
    if (v instanceof BArray) return TYPE_NAMES[v.type] + '()';
    if (v instanceof Instance) return v.cls.name;
    var ctor = v.constructor;
    var name = typeof ctor === 'function' && ctor !== Object ? ctor.name : '';
    return name || 'Object';
  }

  function varType(v) {
    switch (typeof v) {
      case 'number':
        if (Math.floor(v) === v) {
          if (v >= -32768 && v <= 32767) return 2;
          if (v >= -2147483648 && v <= 2147483647) return 3;
        }
        return 5;
      case 'string': return 8;
      case 'boolean': return 11;
      case 'undefined': return 0;
    }
    if (v === Null) return 1;
    if (v === Missing) return 10;
    if (v instanceof DateValue) return 7;
    if (v instanceof BArray) return 8192 + VARTYPES[v.type];
    return 9;
  }

  B.toStr = toStr;
  B.toBool = toBool;
  B.truthy = truthy;
  B.coerce = coerce;
  B.coerceArg = coerceArg;
  B.typeName = typeName;
  B.varType = varType;

  /* ---- Operators ------------------------------------------------------ */

  function finite(r) {
    if (r - r !== 0) throw err(6);
    return r;
  }

  /** When an operand is Null the result is Null, provided the other operand is a plain value. */
  function nullResult(a, b) {
    if (a !== Null && (typeof a === 'object' || typeof a === 'function')) { if (!(a instanceof DateValue)) throw notScalar(a); }
    if (b !== Null && (typeof b === 'object' || typeof b === 'function')) { if (!(b instanceof DateValue)) throw notScalar(b); }
    return Null;
  }

  function add(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return finite(a + b);
    if (typeof a === 'string' && typeof b === 'string') return a + b;
    if (a === Null || b === Null) return nullResult(a, b);
    if (a === undefined && typeof b === 'string') return b;
    if (b === undefined && typeof a === 'string') return a;
    var r = toNumber(a) + toNumber(b);
    if (a instanceof DateValue || b instanceof DateValue) return makeDate(r);
    return finite(r);
  }

  function sub(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return finite(a - b);
    if (a === Null || b === Null) return nullResult(a, b);
    var r = toNumber(a) - toNumber(b);
    if (a instanceof DateValue && !(b instanceof DateValue)) return makeDate(r);
    return finite(r);
  }

  function mul(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return finite(a * b);
    if (a === Null || b === Null) return nullResult(a, b);
    return finite(toNumber(a) * toNumber(b));
  }

  function div(a, b) {
    if (a === Null || b === Null) return nullResult(a, b);
    var x = toNumber(a);
    var y = toNumber(b);
    if (y === 0) throw err(11);
    return finite(x / y);
  }

  function idiv(a, b) {
    if (a === Null || b === Null) return nullResult(a, b);
    var x = roundEven(toNumber(a));
    var y = roundEven(toNumber(b));
    if (y === 0) throw err(11);
    return Math.trunc(x / y) + 0;
  }

  function mod(a, b) {
    if (a === Null || b === Null) return nullResult(a, b);
    var x = roundEven(toNumber(a));
    var y = roundEven(toNumber(b));
    if (y === 0) throw err(11);
    return x % y + 0;
  }

  function pow(a, b) {
    if (a === Null || b === Null) return nullResult(a, b);
    var x = toNumber(a);
    var y = toNumber(b);
    if (x < 0 && Math.floor(y) !== y) throw err(5);
    if (x === 0 && y < 0) throw err(11);
    return finite(Math.pow(x, y));
  }

  function neg(a) {
    if (typeof a === 'number') return -a + 0;
    if (a === Null) return Null;
    return -toNumber(a) + 0;
  }

  function concatText(v) {
    return v === Null ? '' : toStr(v);
  }

  function concat(a, b) {
    if (typeof a === 'string' && typeof b === 'string') return a + b;
    if (a === Null && b === Null) return Null;
    return concatText(a) + concatText(b);
  }

  function compareStrings(a, b, text) {
    if (text) {
      a = a.toLowerCase();
      b = b.toLowerCase();
    }
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /**
   * A string that faces a non-string in a comparison is first converted to the type of the value
   * it faces: a number by the string-to-number rule, a date as by CDate, a Boolean as by CBool.
   */
  function comparand(s, other) {
    if (typeof other === 'boolean') return toBool(s) ? -1 : 0;
    if (other instanceof DateValue) return toDate(s).v;
    return toNumber(s);
  }

  /** -1, 0 or 1; or 2 when an operand is Null, which makes the comparison Null. */
  function compare(a, b, text) {
    var ta = typeof a;
    var tb = typeof b;
    if (ta === 'number' && tb === 'number') return a < b ? -1 : a > b ? 1 : 0;
    if (ta === 'string' && tb === 'string') return compareStrings(a, b, text);
    if (a === Null || b === Null) {
      nullResult(a, b);
      return 2;
    }
    if (a === undefined && tb === 'string') return compareStrings('', b, text);
    if (b === undefined && ta === 'string') return compareStrings(a, '', text);
    var x = ta === 'string' ? comparand(a, b) : toNumber(a);
    var y = tb === 'string' ? comparand(b, a) : toNumber(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }

  function eq(a, b, text) { var c = compare(a, b, text); return c === 2 ? Null : c === 0; }
  function ne(a, b, text) { var c = compare(a, b, text); return c === 2 ? Null : c !== 0; }
  function lt(a, b, text) { var c = compare(a, b, text); return c === 2 ? Null : c < 0; }
  function gt(a, b, text) { var c = compare(a, b, text); return c === 2 ? Null : c === 1; }
  function le(a, b, text) { var c = compare(a, b, text); return c === 2 ? Null : c <= 0; }
  function ge(a, b, text) { var c = compare(a, b, text); return c === 2 ? Null : c >= 0; }

  /*
   * Like. The pattern is compiled to a list of items, each matching exactly one character
   * except '*'. Matching is the iterative wildcard algorithm that remembers only the last
   * '*', so the worst case is length of text times length of pattern; a backtracking regular
   * expression would be exponential in the number of stars.
   */
  var ANY = 1;
  var STAR = 2;
  var DIGIT = 3;
  var likeCache = new Map();

  function likeSet(body) {
    var negate = body.charAt(0) === '!';
    if (negate) body = body.slice(1);
    var ranges = [];
    for (var i = 0; i < body.length; i++) {
      var low = body.charAt(i);
      var high = low;
      if (body.charAt(i + 1) === '-' && i + 2 < body.length) {
        high = body.charAt(i + 2);
        i += 2;
        if (high < low) throw err(5, 'bad Like pattern');
      }
      ranges.push(low, high);
    }
    return { negate: negate, ranges: ranges };
  }

  function likePattern(pattern) {
    var items = likeCache.get(pattern);
    if (items) return items;
    items = [];
    for (var i = 0; i < pattern.length; i++) {
      var c = pattern.charAt(i);
      if (c === '?') items.push(ANY);
      else if (c === '#') items.push(DIGIT);
      else if (c === '*') {
        if (items[items.length - 1] !== STAR) items.push(STAR);
      } else if (c === '[') {
        var end = pattern.indexOf(']', i + 1);
        if (end < 0) throw err(5, 'bad Like pattern');
        var body = pattern.slice(i + 1, end);
        if (body === '!') items.push(ANY);
        else if (body !== '') items.push(likeSet(body));
        i = end;
      } else {
        items.push(c);
      }
    }
    if (likeCache.size > 500) likeCache.clear();
    likeCache.set(pattern, items);
    return items;
  }

  function likeOne(item, c) {
    if (typeof item === 'string') return item === c;
    if (item === ANY) return true;
    if (item === DIGIT) return c >= '0' && c <= '9';
    var ranges = item.ranges;
    for (var i = 0; i < ranges.length; i += 2) {
      if (c >= ranges[i] && c <= ranges[i + 1]) return !item.negate;
    }
    return item.negate;
  }

  function likeMatch(text, items) {
    var t = 0;
    var p = 0;
    var starAt = -1;
    var retry = 0;
    while (t < text.length) {
      if (p < items.length && items[p] === STAR) {
        starAt = p++;
        retry = t;
      } else if (p < items.length && likeOne(items[p], text.charAt(t))) {
        p++;
        t++;
      } else if (starAt >= 0) {
        p = starAt + 1;
        t = ++retry;
      } else {
        return false;
      }
    }
    while (p < items.length && items[p] === STAR) p++;
    return p === items.length;
  }

  function like(a, b, text) {
    if (a === Null || b === Null) return nullResult(a, b);
    var subject = toStr(a);
    var pattern = toStr(b);
    if (text) {
      subject = subject.toLowerCase();
      pattern = pattern.toLowerCase();
    }
    return likeMatch(subject, likePattern(pattern));
  }

  function is(a, b) {
    if (!isObjectRef(a) || !isObjectRef(b)) throw err(424);
    return a === b;
  }

  function not(a) {
    if (typeof a === 'boolean') return !a;
    if (a === Null) return Null;
    return ~toLong(a);
  }

  function bothBoolean(a, b) {
    return typeof a === 'boolean' && typeof b === 'boolean';
  }

  function and(a, b) {
    if (bothBoolean(a, b)) return a && b;
    if (a === Null || b === Null) {
      var other = a === Null ? b : a;
      if (other === Null) return Null;
      if (toLong(other) === 0) return typeof other === 'boolean' ? false : 0;
      return Null;
    }
    return toLong(a) & toLong(b);
  }

  function or(a, b) {
    if (bothBoolean(a, b)) return a || b;
    if (a === Null || b === Null) {
      var other = a === Null ? b : a;
      if (other === Null) return Null;
      if (typeof other === 'boolean') return other ? true : Null;
      var n = toLong(other);
      return n !== 0 ? n : Null;
    }
    return toLong(a) | toLong(b);
  }

  function xor(a, b) {
    if (bothBoolean(a, b)) return a !== b;
    if (a === Null || b === Null) return nullResult(a, b);
    return toLong(a) ^ toLong(b);
  }

  function eqv(a, b) {
    if (bothBoolean(a, b)) return a === b;
    if (a === Null || b === Null) return nullResult(a, b);
    return ~(toLong(a) ^ toLong(b));
  }

  function imp(a, b) {
    if (bothBoolean(a, b)) return !a || b;
    if (a === Null || b === Null) {
      if (a === Null && b === Null) return Null;
      if (a === Null) return toLong(b) === -1 ? (typeof b === 'boolean' ? true : -1) : Null;
      return toLong(a) === 0 ? (typeof a === 'boolean' ? true : -1) : Null;
    }
    return ~toLong(a) | toLong(b);
  }

  B.ops = {
    add: add, sub: sub, mul: mul, div: div, idiv: idiv, mod: mod, pow: pow, neg: neg, concat: concat,
    compare: compare, eq: eq, ne: ne, lt: lt, gt: gt, le: le, ge: ge, like: like, is: is,
    not: not, and: and, or: or, xor: xor, eqv: eqv, imp: imp
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
