/* BasicScript 0.1.3: the engine of the repository, joined into one file by bin/docs.js. */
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
  B.version = '0.1.3';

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

;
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

;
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

;
/*
 * BasicScript: built-in functions and constants.
 *
 * A built-in is { name, min, max, fn, pure, host, params }:
 *   fn(args, runtime, options)  args are BASIC values, BasicScript.Missing for an omitted one;
 *                               options are the calling module's { base, compareText };
 *   pure                        the result depends only on args and options, so it may be used in a Const;
 *   host                        fn returns a JavaScript value straight from the host, possibly a promise;
 *   params                      parameter names, for the few built-ins that take named arguments.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var T = B.T;
  var Null = B.Null;
  var Missing = B.Missing;
  var BArray = B.BArray;
  var DateValue = B.DateValue;
  var err = B.err;
  var toStr = B.toStr;
  var toNumber = B.toNumber;
  var toLong = B.toLong;
  var toDate = B.toDate;

  var functions = new Map();
  var constants = new Map();

  function define(name, min, max, fn, extra) {
    var d = { name: name, min: min, max: max, fn: fn, pure: true, host: false, params: null };
    if (extra) Object.assign(d, extra);
    functions.set(name.toLowerCase(), d);
  }

  function constant(name, value) {
    constants.set(name.toLowerCase(), { name: name, value: value });
  }

  function given(a, i) {
    return i < a.length && a[i] !== Missing;
  }

  function whole(v) {
    return B.roundEven(toNumber(v));
  }

  function compareMode(a, i, options) {
    if (!given(a, i)) return !!(options && options.compareText);
    var mode = toLong(a[i]);
    if (mode !== 0 && mode !== 1) throw err(5);
    return mode === 1;
  }

  function fold(s, text) {
    return text ? s.toLowerCase() : s;
  }

  /* ---- Strings -------------------------------------------------------- */

  function count(v) {
    var n = whole(v);
    if (n < 0) throw err(5);
    return n;
  }

  define('Len', 1, 1, function (a) { return toStr(a[0]).length; });
  define('Left', 2, 2, function (a) { return toStr(a[0]).slice(0, count(a[1])); });
  define('Right', 2, 2, function (a) {
    var s = toStr(a[0]);
    var n = count(a[1]);
    return n >= s.length ? s : s.slice(s.length - n);
  });
  define('Mid', 2, 3, function (a) {
    var s = toStr(a[0]);
    var start = whole(a[1]);
    if (start < 1) throw err(5);
    if (!given(a, 2)) return s.slice(start - 1);
    return s.substr(start - 1, count(a[2]));
  });

  function inStr(a, _rt, options) {
    var start = 1;
    var at = 0;
    if (a.length >= 3) {
      start = whole(a[0]);
      at = 1;
    }
    if (start < 1) throw err(5);
    var text = compareMode(a, at + 2, options);
    var s = fold(toStr(a[at]), text);
    var find = fold(toStr(a[at + 1]), text);
    if (start > s.length) return 0;
    if (find === '') return start;
    return s.indexOf(find, start - 1) + 1;
  }
  define('InStr', 2, 4, inStr);

  define('InStrRev', 2, 4, function (a, _rt, options) {
    var text = compareMode(a, 3, options);
    var s = fold(toStr(a[0]), text);
    var find = fold(toStr(a[1]), text);
    var start = given(a, 2) ? whole(a[2]) : -1;
    if (start === 0 || start < -1) throw err(5);
    if (start === -1) start = s.length;
    if (start > s.length) return 0;
    if (find === '') return start;
    if (start < find.length) return 0;
    return s.lastIndexOf(find, start - find.length) + 1;
  });

  define('UCase', 1, 1, function (a) { return toStr(a[0]).toUpperCase(); });
  define('LCase', 1, 1, function (a) { return toStr(a[0]).toLowerCase(); });
  /** Removes spaces (only spaces, as VB does) from either end; written as loops so that long runs of spaces stay linear. */
  function trimSpaces(s, left, right) {
    var from = 0;
    var to = s.length;
    if (left) while (from < to && s.charCodeAt(from) === 32) from++;
    if (right) while (to > from && s.charCodeAt(to - 1) === 32) to--;
    return s.slice(from, to);
  }
  define('Trim', 1, 1, function (a) { return trimSpaces(toStr(a[0]), true, true); });
  define('LTrim', 1, 1, function (a) { return trimSpaces(toStr(a[0]), true, false); });
  define('RTrim', 1, 1, function (a) { return trimSpaces(toStr(a[0]), false, true); });
  define('Space', 1, 1, function (a) { return ' '.repeat(count(a[0])); });
  define('String', 2, 2, function (a) {
    var n = count(a[0]);
    var c;
    if (typeof a[1] === 'string') {
      if (a[1] === '') throw err(5);
      c = a[1].charAt(0);
    } else {
      c = String.fromCharCode(whole(a[1]) & 0xFFFF);
    }
    return c.repeat(n);
  });

  define('Replace', 3, 6, function (a, _rt, options) {
    var s = toStr(a[0]);
    var find = toStr(a[1]);
    var replacement = toStr(a[2]);
    var start = given(a, 3) ? whole(a[3]) : 1;
    var limit = given(a, 4) ? whole(a[4]) : -1;
    if (start < 1 || limit < -1) throw err(5);
    var text = compareMode(a, 5, options);
    s = s.slice(start - 1);
    if (find === '' || limit === 0) return s;
    var haystack = fold(s, text);
    var needle = fold(find, text);
    var out = '';
    var from = 0;
    var done = 0;
    for (;;) {
      var at = haystack.indexOf(needle, from);
      if (at < 0 || (limit >= 0 && done >= limit)) break;
      out += s.slice(from, at) + replacement;
      from = at + needle.length;
      done++;
    }
    return out + s.slice(from);
  });

  define('Split', 1, 4, function (a, _rt, options) {
    var s = toStr(a[0]);
    var delimiter = given(a, 1) ? toStr(a[1]) : ' ';
    var limit = given(a, 2) ? whole(a[2]) : -1;
    if (limit < -1) throw err(5);
    var text = compareMode(a, 3, options);
    if (s === '') return BArray.from([], 0);
    if (delimiter === '' || limit === 1) return BArray.from([s], 0);
    var parts = [];
    if (limit === 0) return BArray.from(parts, 0);
    var haystack = fold(s, text);
    var needle = fold(delimiter, text);
    var from = 0;
    for (;;) {
      var at = haystack.indexOf(needle, from);
      if (at < 0 || (limit > 0 && parts.length >= limit - 1)) break;
      parts.push(s.slice(from, at));
      from = at + needle.length;
    }
    parts.push(s.slice(from));
    return BArray.from(parts, 0);
  });

  define('Join', 1, 2, function (a) {
    var array = a[0];
    if (!(array instanceof BArray)) throw err(13);
    if (!array.allocated) throw err(9);
    if (array.lb.length !== 1) throw err(5);
    var delimiter = given(a, 1) ? toStr(a[1]) : ' ';
    return array.data.map(function (v) { return v === Null ? '' : toStr(v); }).join(delimiter);
  });

  define('StrComp', 2, 3, function (a, _rt, options) {
    if (a[0] === Null || a[1] === Null) return Null;
    var text = compareMode(a, 2, options);
    var x = fold(toStr(a[0]), text);
    var y = fold(toStr(a[1]), text);
    return x < y ? -1 : x > y ? 1 : 0;
  });

  define('StrReverse', 1, 1, function (a) { return toStr(a[0]).split('').reverse().join(''); });

  function asc(a) {
    var s = toStr(a[0]);
    if (s === '') throw err(5);
    return s.charCodeAt(0);
  }
  function chr(a) {
    var n = whole(a[0]);
    if (n < 0 || n > 65535) throw err(5);
    return String.fromCharCode(n);
  }
  define('Asc', 1, 1, asc);
  define('AscW', 1, 1, asc);
  define('Chr', 1, 1, chr);
  define('ChrW', 1, 1, chr);

  define('Val', 1, 1, function (a) {
    var s = toStr(a[0]).replace(/[ \t\r\n]/g, '');
    var m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?/.exec(s);
    if (m) {
      var n = Number(m[0].replace(/[dD]/, 'e'));
      if (!isFinite(n)) throw err(6);
      return n;
    }
    m = /^&[hH]([0-9a-fA-F]+)/.exec(s);
    if (m) return B.radixValue(m[1], 16, false) || 0;
    m = /^&[oO]?([0-7]+)/.exec(s);
    if (m) return B.radixValue(m[1], 8, false) || 0;
    return 0;
  });

  define('Str', 1, 1, function (a) {
    if (a[0] instanceof DateValue) return toStr(a[0]);
    var n = toNumber(a[0]);
    return (n < 0 ? '' : ' ') + B.numberToString(n);
  });

  function radixText(v, radix) {
    if (v === Null) return Null;
    var n = whole(v);
    if (n < -2147483648 || n > 4294967295) throw err(6);
    if (n < 0) n += n >= -32768 ? 65536 : 4294967296;
    return n.toString(radix).toUpperCase();
  }
  define('Hex', 1, 1, function (a) { return radixText(a[0], 16); });
  define('Oct', 1, 1, function (a) { return radixText(a[0], 8); });

  /* ---- Maths ---------------------------------------------------------- */

  function finite(r) {
    if (r - r !== 0) throw err(6);
    return r + 0;
  }

  define('Abs', 1, 1, function (a) { return Math.abs(toNumber(a[0])); });
  define('Sgn', 1, 1, function (a) { var n = toNumber(a[0]); return n > 0 ? 1 : n < 0 ? -1 : 0; });
  define('Int', 1, 1, function (a) { return Math.floor(toNumber(a[0])) + 0; });
  define('Fix', 1, 1, function (a) { return Math.trunc(toNumber(a[0])) + 0; });
  define('Sqr', 1, 1, function (a) {
    var n = toNumber(a[0]);
    if (n < 0) throw err(5);
    return Math.sqrt(n);
  });
  define('Sin', 1, 1, function (a) { return Math.sin(toNumber(a[0])); });
  define('Cos', 1, 1, function (a) { return Math.cos(toNumber(a[0])); });
  define('Tan', 1, 1, function (a) { return finite(Math.tan(toNumber(a[0]))); });
  define('Atn', 1, 1, function (a) { return Math.atan(toNumber(a[0])); });
  define('Exp', 1, 1, function (a) { return finite(Math.exp(toNumber(a[0]))); });
  define('Log', 1, 1, function (a) {
    var n = toNumber(a[0]);
    if (n <= 0) throw err(5);
    return Math.log(n);
  });
  define('Round', 1, 2, function (a) {
    var digits = given(a, 1) ? whole(a[1]) : 0;
    if (digits < 0) throw err(5);
    var n = toNumber(a[0]);
    return digits > 15 ? n : B.roundDecimals(n, digits);
  });

  /* Rnd uses the generator VB documents (24-bit linear congruential), seeded per Runtime. */
  var RND_START = 0x50000;

  function rndState(runtime) {
    if (runtime.rnd === undefined) runtime.rnd = RND_START;
    return runtime.rnd;
  }
  function rndSeed(n) {
    var whole32 = Math.floor(n) | 0;
    var fraction = Math.floor((n - Math.floor(n)) * 16777216);
    return ((Math.imul(whole32, 0x9E3779B1) >>> 8) ^ fraction) & 0xFFFFFF;
  }
  define('Rnd', 0, 1, function (a, runtime) {
    var seed = rndState(runtime);
    var n = given(a, 0) ? toNumber(a[0]) : 1;
    if (n < 0) seed = rndSeed(n);
    if (n !== 0) seed = (seed * 0xFD43FD + 0xC39EC3) % 16777216;
    runtime.rnd = seed;
    return seed / 16777216;
  }, { pure: false });
  define('Randomize', 0, 1, function (a, runtime) {
    var n = given(a, 0) ? toNumber(a[0]) : B.fromJsDate(clock(runtime)) * 86400;
    runtime.rnd = rndSeed(n);
    return undefined;
  }, { pure: false });

  /* ---- Conversion ----------------------------------------------------- */

  function converter(type) {
    return function (a) { return B.coerce(type, a[0]); };
  }
  define('CBool', 1, 1, converter(T.BOOLEAN));
  define('CByte', 1, 1, converter(T.BYTE));
  define('CInt', 1, 1, converter(T.INTEGER));
  define('CLng', 1, 1, converter(T.LONG));
  define('CSng', 1, 1, converter(T.SINGLE));
  define('CDbl', 1, 1, converter(T.DOUBLE));
  define('CCur', 1, 1, converter(T.CURRENCY));
  define('CStr', 1, 1, converter(T.STRING));
  define('CDate', 1, 1, converter(T.DATE));
  define('CVar', 1, 1, function (a) { return a[0]; });

  /* ---- Inspection ----------------------------------------------------- */

  define('IsNumeric', 1, 1, function (a) {
    var v = a[0];
    switch (typeof v) {
      case 'number': case 'boolean': case 'undefined': return true;
      case 'string': return B.parseNumber(v) !== undefined;
    }
    return false;
  });
  define('IsDate', 1, 1, function (a) {
    var v = a[0];
    return v instanceof DateValue || (typeof v === 'string' && B.parseDate(v) !== null);
  });
  define('IsEmpty', 1, 1, function (a) { return a[0] === undefined; });
  define('IsNull', 1, 1, function (a) { return a[0] === Null; });
  define('IsArray', 1, 1, function (a) { return a[0] instanceof BArray; });
  define('IsObject', 1, 1, function (a) { return B.isObjectRef(a[0]); });
  define('IsMissing', 1, 1, function (a) { return a[0] === Missing; });
  define('TypeName', 1, 1, function (a) { return B.typeName(a[0]); });
  define('VarType', 1, 1, function (a) { return B.varType(a[0]); });

  /* ---- Dates ---------------------------------------------------------- */

  function clock(runtime) {
    var host = runtime && runtime.host;
    return host && typeof host.now === 'function' ? host.now() : new Date();
  }

  /** The OLE date that lies the given number of seconds after the epoch (negative for before). */
  function fromSeconds(total) {
    var days = Math.floor(total / 86400);
    return B.makeDate(B.joinDate(days, (total - days * 86400) / 86400));
  }
  function parts(v) {
    return B.dateParts(toDate(v).v);
  }
  function daysInMonth(year, month) {
    return B.daysFromCivil(year, month + 1, 1) - B.daysFromCivil(year, month, 1);
  }
  function firstDay(a, i) {
    var d = given(a, i) ? toLong(a[i]) : 1;
    if (d < 0 || d > 7) throw err(5);
    return d === 0 ? 1 : d;
  }
  function weekdayOf(days, first) {
    var sundayBased = ((days % 7) + 7 + 6) % 7 + 1;
    return (sundayBased - first + 7) % 7 + 1;
  }

  define('Now', 0, 0, function (a, runtime) {
    var v = B.fromJsDate(clock(runtime));
    var p = B.dateParts(v);
    return new DateValue(B.joinDate(p.days, Math.floor(Math.abs(v - p.days) * 86400 + 1e-6) / 86400));
  }, { pure: false });
  define('Date', 0, 0, function (a, runtime) {
    var v = B.fromJsDate(clock(runtime));
    return new DateValue(v < 0 ? Math.ceil(v) : Math.floor(v));
  }, { pure: false });
  define('Time', 0, 0, function (a, runtime) {
    var v = B.fromJsDate(clock(runtime));
    var days = v < 0 ? Math.ceil(v) : Math.floor(v);
    return new DateValue(Math.floor(Math.abs(v - days) * 86400 + 1e-6) / 86400);
  }, { pure: false });
  define('Timer', 0, 0, function (a, runtime) {
    var d = clock(runtime);
    return (d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
  }, { pure: false });

  define('Year', 1, 1, function (a) { return parts(a[0]).year; });
  define('Month', 1, 1, function (a) { return parts(a[0]).month; });
  define('Day', 1, 1, function (a) { return parts(a[0]).day; });
  define('Hour', 1, 1, function (a) { return parts(a[0]).hour; });
  define('Minute', 1, 1, function (a) { return parts(a[0]).minute; });
  define('Second', 1, 1, function (a) { return parts(a[0]).second; });
  define('Weekday', 1, 2, function (a) { return weekdayOf(parts(a[0]).days, firstDay(a, 1)); });

  define('DateSerial', 3, 3, function (a) {
    var year = whole(a[0]);
    if (year >= 0 && year < 30) year += 2000;
    else if (year >= 30 && year < 100) year += 1900;
    var month = whole(a[1]);
    var day = whole(a[2]);
    if (Math.abs(year) > 10000 || Math.abs(month) > 120000 || Math.abs(day) > 4000000) throw err(5);
    return B.makeDate(B.daysFromCivil(year, month, day));
  });
  define('TimeSerial', 3, 3, function (a) {
    return fromSeconds(whole(a[0]) * 3600 + whole(a[1]) * 60 + whole(a[2]));
  });
  define('DateValue', 1, 1, function (a) { return new DateValue(parts(a[0]).days); });
  define('TimeValue', 1, 1, function (a) { return new DateValue(parts(a[0]).seconds / 86400); });

  function interval(v) {
    var key = toStr(v).trim().toLowerCase();
    if (!/^(yyyy|q|m|y|d|w|ww|h|n|s)$/.test(key)) throw err(5);
    return key;
  }

  define('DateAdd', 3, 3, function (a) {
    var unit = interval(a[0]);
    var n = whole(a[1]);
    var p = parts(a[2]);
    var time = p.seconds / 86400;
    switch (unit) {
      case 'yyyy': case 'q': case 'm': {
        var months = p.year * 12 + (p.month - 1) + n * (unit === 'yyyy' ? 12 : unit === 'q' ? 3 : 1);
        var year = Math.floor(months / 12);
        var month = months - year * 12 + 1;
        if (year < 100 || year > 9999) throw err(5);
        var day = Math.min(p.day, daysInMonth(year, month));
        return B.makeDate(B.joinDate(B.daysFromCivil(year, month, day), time));
      }
      case 'y': case 'd': case 'w': return B.makeDate(B.joinDate(p.days + n, time));
      case 'ww': return B.makeDate(B.joinDate(p.days + 7 * n, time));
      case 'h': return fromSeconds(p.days * 86400 + p.seconds + n * 3600);
      case 'n': return fromSeconds(p.days * 86400 + p.seconds + n * 60);
      default: return fromSeconds(p.days * 86400 + p.seconds + n);
    }
  });

  define('DateDiff', 3, 5, function (a) {
    var unit = interval(a[0]);
    var p = parts(a[1]);
    var q = parts(a[2]);
    var first = firstDay(a, 3);
    switch (unit) {
      case 'yyyy': return q.year - p.year;
      case 'q': return (q.year - p.year) * 4 + Math.floor((q.month - 1) / 3) - Math.floor((p.month - 1) / 3);
      case 'm': return (q.year - p.year) * 12 + q.month - p.month;
      case 'y': case 'd': return q.days - p.days;
      case 'w': return Math.trunc((q.days - p.days) / 7) + 0;
      case 'ww': return ((q.days - (weekdayOf(q.days, first) - 1)) - (p.days - (weekdayOf(p.days, first) - 1))) / 7;
      case 'h': return Math.floor((q.days * 86400 + q.seconds) / 3600) - Math.floor((p.days * 86400 + p.seconds) / 3600);
      case 'n': return Math.floor((q.days * 86400 + q.seconds) / 60) - Math.floor((p.days * 86400 + p.seconds) / 60);
      default: return (q.days * 86400 + q.seconds) - (p.days * 86400 + p.seconds);
    }
  });

  /** The day on which week 1 of a year starts, for the three VB rules (1 Jan 1, 2 first four days, 3 first full week). */
  function firstWeekStart(year, first, rule) {
    var jan1 = B.daysFromCivil(year, 1, 1);
    var into = weekdayOf(jan1, first) - 1;
    if (rule === 2) return into <= 3 ? jan1 - into : jan1 + 7 - into;
    if (rule === 3) return jan1 + (7 - into) % 7;
    return jan1 - into;
  }
  function weekOfYear(p, first, rule) {
    var start = firstWeekStart(p.year, first, rule);
    if (p.days < start) start = firstWeekStart(p.year - 1, first, rule);
    else if (rule !== 1 && p.days >= firstWeekStart(p.year + 1, first, rule)) return 1;
    return Math.floor((p.days - start) / 7) + 1;
  }

  define('DatePart', 2, 4, function (a) {
    var unit = interval(a[0]);
    var p = parts(a[1]);
    var first = firstDay(a, 2);
    var rule = given(a, 3) ? toLong(a[3]) : 1;
    if (rule < 0 || rule > 3) throw err(5);
    switch (unit) {
      case 'yyyy': return p.year;
      case 'q': return Math.floor((p.month - 1) / 3) + 1;
      case 'm': return p.month;
      case 'y': return p.days - B.daysFromCivil(p.year, 1, 1) + 1;
      case 'd': return p.day;
      case 'w': return weekdayOf(p.days, first);
      case 'ww': return weekOfYear(p, first, rule || 1);
      case 'h': return p.hour;
      case 'n': return p.minute;
      default: return p.second;
    }
  });

  define('MonthName', 1, 2, function (a) {
    var month = whole(a[0]);
    if (month < 1 || month > 12) throw err(5);
    var name = B.monthNames[month - 1];
    return given(a, 1) && B.toBool(a[1]) ? name.slice(0, 3) : name;
  });
  define('WeekdayName', 1, 3, function (a) {
    var day = whole(a[0]);
    if (day < 1 || day > 7) throw err(5);
    var name = B.dayNames[(day - 1 + firstDay(a, 2) - 1) % 7];
    return given(a, 1) && B.toBool(a[1]) ? name.slice(0, 3) : name;
  });

  /* ---- Format --------------------------------------------------------- */

  function digitString(n) {
    return n < 1e21 ? String(n) : BigInt(n).toString();
  }

  /** The digits of |x| rounded half up at the given number of decimals: { whole: '123', fraction: '45' }. */
  function roundedDigits(x, decimals) {
    var scaled = Number((Math.abs(x) * Math.pow(10, decimals)).toPrecision(15));
    var digits = digitString(Math.floor(scaled + 0.5));
    if (digits.length <= decimals) digits = '0'.repeat(decimals - digits.length + 1) + digits;
    return { whole: digits.slice(0, digits.length - decimals), fraction: digits.slice(digits.length - decimals) };
  }

  /** Splits a numeric pattern section into literal and placeholder tokens. */
  function numericTokens(section) {
    var tokens = [];
    var info = { tokens: tokens, wholeSlots: 0, fractionSlots: 0, grouping: false, scale: 0, percent: false, exponent: null, point: false };
    var i = 0;
    while (i < section.length) {
      var c = section.charAt(i);
      if (c === '"') {
        var end = section.indexOf('"', i + 1);
        if (end < 0) end = section.length;
        tokens.push({ literal: section.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
      if (c === '\\') {
        tokens.push({ literal: section.charAt(i + 1) });
        i += 2;
        continue;
      }
      if (c === '0' || c === '#') {
        if (info.exponent) info.exponent.digits++;
        else if (info.point) { info.fractionSlots++; tokens.push({ slot: c, fraction: true }); }
        else { info.wholeSlots++; tokens.push({ slot: c, fraction: false }); }
      } else if (c === '.' && !info.point && !info.exponent) {
        info.point = true;
        tokens.push({ point: true });
      } else if (c === ',' && !info.point && !info.exponent) {
        var next = section.charAt(i + 1);
        if (info.wholeSlots > 0 && (next === '0' || next === '#')) info.grouping = true;
        else if (info.wholeSlots > 0) info.scale++;
        else tokens.push({ literal: c });
      } else if (c === '%') {
        info.percent = true;
        tokens.push({ literal: c });
      } else if ((c === 'E' || c === 'e') && (section.charAt(i + 1) === '+' || section.charAt(i + 1) === '-') && info.wholeSlots + info.fractionSlots > 0 && !info.exponent) {
        info.exponent = { letter: c, sign: section.charAt(i + 1), digits: 0 };
        tokens.push({ exponent: true });
        i++;
      } else {
        tokens.push({ literal: c });
      }
      i++;
    }
    return info;
  }

  function renderNumeric(info, x, negative) {
    var exponent = 0;
    if (info.percent) x *= 100;
    for (var k = 0; k < info.scale; k++) x /= 1000;
    if (info.exponent && x !== 0) {
      exponent = Math.floor(Math.log10(Math.abs(x))) - (Math.max(info.wholeSlots, 1) - 1);
      x = x / Math.pow(10, exponent);
      var check = roundedDigits(x, info.fractionSlots);
      if (check.whole.length > Math.max(info.wholeSlots, 1)) {
        x /= 10;
        exponent++;
      }
    }
    var digits = roundedDigits(x, info.fractionSlots);
    var whole = digits.whole.replace(/^0+/, '');
    var fraction = digits.fraction;
    var out = negative ? '-' : '';
    var slot = 0;
    var fractionAt = 0;
    var keep = fraction.replace(/0+$/, '').length;
    var pad = info.wholeSlots - whole.length;
    function wholeDigit(ch, index) {
      var after = whole.length - 1 - index;
      return ch + (info.grouping && after > 0 && after % 3 === 0 ? ',' : '');
    }
    info.tokens.forEach(function (t) {
      if (t.literal !== undefined) {
        out += t.literal;
      } else if (t.point) {
        if (info.wholeSlots === 0) for (var j = 0; j < whole.length; j++) out += wholeDigit(whole.charAt(j), j);
        out += '.';
      } else if (t.exponent) {
        var e = String(Math.abs(exponent));
        while (e.length < info.exponent.digits) e = '0' + e;
        out += info.exponent.letter + (exponent < 0 ? '-' : info.exponent.sign === '+' ? '+' : '') + e;
      } else if (t.fraction) {
        if (t.slot === '0' || fractionAt < keep) out += fraction.charAt(fractionAt);
        fractionAt++;
      } else {
        if (slot === 0 && pad < 0) {
          for (var j2 = 0; j2 < -pad; j2++) out += wholeDigit(whole.charAt(j2), j2);
        }
        var index = slot - pad;
        if (index >= 0) out += wholeDigit(whole.charAt(index), index);
        else if (t.slot === '0') out += '0';
        slot++;
      }
    });
    return out;
  }

  function splitSections(pattern) {
    var sections = [];
    var current = '';
    var quoted = false;
    for (var i = 0; i < pattern.length; i++) {
      var c = pattern.charAt(i);
      if (c === '"') quoted = !quoted;
      if (c === '\\' && !quoted) {
        current += c + pattern.charAt(++i);
      } else if (c === ';' && !quoted) {
        sections.push(current);
        current = '';
      } else {
        current += c;
      }
    }
    sections.push(current);
    return sections;
  }

  function formatNumber(x, pattern) {
    var sections = splitSections(pattern);
    var section = sections[0];
    var negative = x < 0;
    if (x < 0 && sections.length > 1 && sections[1] !== '') {
      section = sections[1];
      negative = false;
    } else if (x === 0 && sections.length > 2 && sections[2] !== '') {
      section = sections[2];
    }
    return renderNumeric(numericTokens(section), Math.abs(x), negative);
  }

  function two(n) {
    return n < 10 ? '0' + n : String(n);
  }

  var DATE_TOKEN = /^(dddddd|ddddd|dddd|ddd|dd|d|yyyy|yy|y|mmmm|mmm|mm|m|ww|w|q|hh|h|nn|n|ss|s|ttttt|am\/pm|a\/p|ampm|c)/i;

  function formatDate(v, pattern) {
    var p = B.dateParts(v);
    var tokens = [];
    var i = 0;
    while (i < pattern.length) {
      var c = pattern.charAt(i);
      if (c === '"') {
        var end = pattern.indexOf('"', i + 1);
        if (end < 0) end = pattern.length;
        tokens.push({ literal: pattern.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
      if (c === '\\') {
        tokens.push({ literal: pattern.charAt(i + 1) });
        i += 2;
        continue;
      }
      var m = DATE_TOKEN.exec(pattern.slice(i));
      if (m) {
        tokens.push({ code: m[1].toLowerCase(), text: m[1] });
        i += m[1].length;
      } else {
        tokens.push({ literal: c });
        i++;
      }
    }
    var twelve = tokens.some(function (t) { return t.code === 'am/pm' || t.code === 'a/p' || t.code === 'ampm'; });
    var previous = null;
    tokens.forEach(function (t, index) {
      if (!t.code) return;
      if (t.code === 'm' || t.code === 'mm') {
        var following = null;
        for (var k = index + 1; k < tokens.length; k++) {
          if (tokens[k].code) { following = tokens[k].code; break; }
        }
        if (previous === 'h' || previous === 'hh' || following === 's' || following === 'ss') t.code = t.code === 'm' ? 'n' : 'nn';
      }
      previous = t.code;
    });
    var hour12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
    var hour = twelve ? hour12 : p.hour;
    return tokens.map(function (t) {
      if (!t.code) return t.literal;
      switch (t.code) {
        case 'd': return String(p.day);
        case 'dd': return two(p.day);
        case 'ddd': return B.dayNames[p.weekday - 1].slice(0, 3);
        case 'dddd': return B.dayNames[p.weekday - 1];
        case 'ddddd': return p.month + '/' + p.day + '/' + p.year;
        case 'dddddd': return B.dayNames[p.weekday - 1] + ', ' + B.monthNames[p.month - 1] + ' ' + p.day + ', ' + p.year;
        case 'm': return String(p.month);
        case 'mm': return two(p.month);
        case 'mmm': return B.monthNames[p.month - 1].slice(0, 3);
        case 'mmmm': return B.monthNames[p.month - 1];
        case 'yy': return two(p.year % 100);
        case 'yyyy': return String(p.year);
        case 'y': return String(p.days - B.daysFromCivil(p.year, 1, 1) + 1);
        case 'q': return String(Math.floor((p.month - 1) / 3) + 1);
        case 'w': return String(p.weekday);
        case 'ww': return String(weekOfYear(p, 1, 1));
        case 'h': return String(hour);
        case 'hh': return two(hour);
        case 'n': return String(p.minute);
        case 'nn': return two(p.minute);
        case 's': return String(p.second);
        case 'ss': return two(p.second);
        case 'ttttt': return hour12 + ':' + two(p.minute) + ':' + two(p.second) + (p.hour < 12 ? ' AM' : ' PM');
        case 'c': return B.dateToString(v);
        case 'am/pm': case 'ampm':
          return t.text.charAt(0) === 'a' ? (p.hour < 12 ? 'am' : 'pm') : (p.hour < 12 ? 'AM' : 'PM');
        case 'a/p':
          return t.text.charAt(0) === 'a' ? (p.hour < 12 ? 'a' : 'p') : (p.hour < 12 ? 'A' : 'P');
      }
      return '';
    }).join('');
  }

  function formatText(s, pattern) {
    var upper = pattern.indexOf('>') >= 0;
    var lower = pattern.indexOf('<') >= 0;
    var fromLeft = pattern.indexOf('!') >= 0;
    var shape = pattern.replace(/[<>!]/g, '');
    if (upper) s = s.toUpperCase();
    else if (lower) s = s.toLowerCase();
    if (!/[@&]/.test(shape)) return shape === '' ? s : shape;
    var slots = shape.replace(/[^@&]/g, '').length;
    var lead = fromLeft ? 0 : slots - s.length;
    var at = 0;
    var slot = 0;
    var out = '';
    if (lead < 0) {
      out = s.slice(0, -lead);
      at = -lead;
      lead = 0;
    }
    for (var i = 0; i < shape.length; i++) {
      var c = shape.charAt(i);
      if (c !== '@' && c !== '&') {
        out += c;
        continue;
      }
      if (slot >= lead && at < s.length) out += s.charAt(at++);
      else if (c === '@') out += ' ';
      slot++;
    }
    return out + s.slice(at);
  }

  var NAMED_NUMERIC = {
    'fixed': '0.00', 'standard': '#,##0.00', 'percent': '0.00%', 'scientific': '0.00E+00',
    'currency': '$#,##0.00;($#,##0.00)'
  };
  var NAMED_DATE = {
    'general date': 'c', 'long date': 'dddddd', 'medium date': 'dd-mmm-yy', 'short date': 'ddddd',
    'long time': 'ttttt', 'medium time': 'hh:nn AM/PM', 'short time': 'hh:nn'
  };
  var NAMED_BOOLEAN = { 'yes/no': ['Yes', 'No'], 'true/false': ['True', 'False'], 'on/off': ['On', 'Off'] };

  function unquoted(pattern) {
    return pattern.replace(/"[^"]*"?/g, '').replace(/\\./g, '');
  }

  function numericValue(v) {
    if (typeof v === 'string') return B.parseNumber(v);
    return toNumber(v);
  }

  function format(a) {
    var value = a[0];
    if (value === Null) return '';
    if (!given(a, 1)) return toStr(value);
    var pattern = toStr(a[1]);
    if (pattern === '') return toStr(value);
    var name = pattern.trim().toLowerCase();
    var n;
    if (name === 'general number') {
      n = numericValue(value);
      return n === undefined ? toStr(value) : B.numberToString(n);
    }
    if (NAMED_NUMERIC[name] || NAMED_BOOLEAN[name]) {
      n = numericValue(value);
      if (n === undefined) return toStr(value);
      if (NAMED_BOOLEAN[name]) return NAMED_BOOLEAN[name][n !== 0 ? 0 : 1];
      return formatNumber(n, NAMED_NUMERIC[name]);
    }
    var datePattern = NAMED_DATE[name];
    var plain = unquoted(pattern);
    if (!datePattern && /[0#]/.test(plain)) {
      n = numericValue(value);
      return n === undefined ? toStr(value) : formatNumber(n, pattern);
    }
    if (datePattern || /[dmyhnswqc]|am\/pm|a\/p/i.test(plain)) {
      var d;
      if (value instanceof DateValue) d = value.v;
      else if (typeof value === 'string') {
        d = B.parseDate(value);
        if (d === null) d = B.parseNumber(value);
        if (d === undefined) return value;
      } else d = toNumber(value);
      B.makeDate(d);
      return formatDate(d, datePattern || pattern);
    }
    if (/[@&<>!]/.test(plain)) return formatText(toStr(value), pattern);
    n = numericValue(value);
    return n === undefined ? toStr(value) : formatNumber(n, pattern);
  }
  define('Format', 1, 4, format);

  /* ---- Other ---------------------------------------------------------- */

  define('IIf', 3, 3, function (a) { return B.truthy(a[0]) ? a[1] : a[2]; });
  define('Choose', 2, Infinity, function (a) {
    var index = whole(a[0]);
    return index >= 1 && index < a.length ? a[index] : Null;
  });
  define('Switch', 2, Infinity, function (a) {
    if (a.length % 2 !== 0) throw err(5);
    for (var i = 0; i < a.length; i += 2) {
      if (B.truthy(a[i])) return a[i + 1];
    }
    return Null;
  });
  define('Array', 0, Infinity, function (a, _rt, options) {
    var values = a.map(function (v) { return v instanceof BArray ? v.clone() : v; });
    return BArray.from(values, options ? options.base : 0);
  });

  function bound(a, upper) {
    var array = a[0];
    if (!(array instanceof BArray)) throw err(13);
    if (!array.allocated) throw err(9);
    var d = given(a, 1) ? whole(a[1]) : 1;
    if (d < 1 || d > array.lb.length) throw err(9);
    return upper ? array.ub[d - 1] : array.lb[d - 1];
  }
  define('LBound', 1, 2, function (a) { return bound(a, false); });
  define('UBound', 1, 2, function (a) { return bound(a, true); });

  define('RGB', 3, 3, function (a) {
    var c = [whole(a[0]), whole(a[1]), whole(a[2])].map(function (n) {
      if (n < 0) throw err(5);
      return Math.min(n, 255);
    });
    return c[0] + c[1] * 256 + c[2] * 65536;
  });

  define('MsgBox', 1, 5, function (a, runtime) {
    var prompt = a[0] === Null ? 'Null' : toStr(a[0]);
    var buttons = given(a, 1) ? toLong(a[1]) : 0;
    var title = given(a, 2) ? toStr(a[2]) : undefined;
    var host = runtime.host;
    if (typeof host.msgBox !== 'function') {
      runtime.printLine(prompt);
      return 1;
    }
    return B.host.then(host.msgBox(prompt, buttons, title), function (result) {
      return result === undefined || result === null ? 1 : result;
    });
  }, { pure: false, host: true, params: ['prompt', 'buttons', 'title', 'helpfile', 'context'] });

  define('InputBox', 1, 7, function (a, runtime) {
    var prompt = toStr(a[0]);
    var title = given(a, 1) ? toStr(a[1]) : undefined;
    var text = given(a, 2) ? toStr(a[2]) : '';
    var host = runtime.host;
    if (typeof host.inputBox !== 'function') return text;
    return B.host.then(host.inputBox(prompt, title, text), function (result) {
      return result === undefined || result === null ? '' : String(result);
    });
  }, { pure: false, host: true, params: ['prompt', 'title', 'default', 'xpos', 'ypos', 'helpfile', 'context'] });

  /* DoEvents is compiled to a yield instruction; this entry makes the name known and reserved. */
  define('DoEvents', 0, 0, function () { return 0; }, { pure: false });

  /* ---- Constants ------------------------------------------------------ */

  constant('vbCrLf', '\r\n');
  constant('vbNewLine', '\r\n');
  constant('vbCr', '\r');
  constant('vbLf', '\n');
  constant('vbTab', '\t');
  constant('vbNullString', '');
  constant('vbNullChar', '\0');
  constant('vbBack', '\b');
  constant('vbFormFeed', '\f');
  constant('vbVerticalTab', '\v');

  [['vbOKOnly', 0], ['vbOKCancel', 1], ['vbAbortRetryIgnore', 2], ['vbYesNoCancel', 3], ['vbYesNo', 4], ['vbRetryCancel', 5],
    ['vbCritical', 16], ['vbQuestion', 32], ['vbExclamation', 48], ['vbInformation', 64],
    ['vbDefaultButton1', 0], ['vbDefaultButton2', 256], ['vbDefaultButton3', 512],
    ['vbOK', 1], ['vbCancel', 2], ['vbAbort', 3], ['vbRetry', 4], ['vbIgnore', 5], ['vbYes', 6], ['vbNo', 7],
    ['vbEmpty', 0], ['vbNull', 1], ['vbInteger', 2], ['vbLong', 3], ['vbSingle', 4], ['vbDouble', 5], ['vbCurrency', 6],
    ['vbDate', 7], ['vbString', 8], ['vbObject', 9], ['vbError', 10], ['vbBoolean', 11], ['vbVariant', 12],
    ['vbDataObject', 13], ['vbDecimal', 14], ['vbByte', 17], ['vbArray', 8192],
    ['vbBinaryCompare', 0], ['vbTextCompare', 1],
    ['vbUseSystemDayOfWeek', 0], ['vbSunday', 1], ['vbMonday', 2], ['vbTuesday', 3], ['vbWednesday', 4],
    ['vbThursday', 5], ['vbFriday', 6], ['vbSaturday', 7],
    ['vbUseSystem', 0], ['vbFirstJan1', 1], ['vbFirstFourDays', 2], ['vbFirstFullWeek', 3],
    ['vbGeneralDate', 0], ['vbLongDate', 1], ['vbShortDate', 2], ['vbLongTime', 3], ['vbShortTime', 4],
    ['vbTrue', -1], ['vbFalse', 0], ['vbUseDefault', -2],
    ['vbBlack', 0], ['vbRed', 255], ['vbGreen', 65280], ['vbYellow', 65535], ['vbBlue', 16711680],
    ['vbMagenta', 16711935], ['vbCyan', 16776960], ['vbWhite', 16777215],
    ['vbModeless', 0], ['vbModal', 1],
    ['vbObjectError', -2147221504]
  ].forEach(function (pair) { constant(pair[0], pair[1]); });

  B.builtins = { functions: functions, constants: constants };

  /**
   * Every keyword and built-in name, plus the few other words a statement cannot start with
   * (Debug, and Open, Close, Print, which are read as file statements), the Err object and
   * the built-in classes Collection and Dictionary. A host should refuse
   * to register a global under one of these names, because scripts could not reach it.
   */
  B.reservedNames = B.keywords.concat(['Debug', 'Open', 'Close', 'Print', 'Err', 'Collection', 'Dictionary'],
    Array.from(functions.values(), function (d) { return d.name; }).filter(function (name) { return !B.isKeyword(name); }),
    Array.from(constants.values(), function (c) { return c.name; }));
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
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

;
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

;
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

;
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

;
/*
 * BasicScript: the virtual machine and BasicScript.Runtime.
 *
 * execute() is one instruction loop with an explicit frame stack per thread. A BASIC call
 * pushes a Frame; it never recurses in JavaScript. Because all state lives in the thread
 * (frames, operand stack, program counter), the loop can stop after any instruction and be
 * re-entered later: when a host call returns a promise, when the time slice is used up,
 * or at DoEvents. The Runtime drives threads, awaits promises and yields to the event loop.
 *
 * The opcode numbers in the switch are literals so that the JavaScript engine can dispatch
 * through a jump table; they are checked against compiler.js when this file loads.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var H = B.host;
  var O = B.objects;
  var K = B.classes;
  var OP = B.OP;
  var Frame = O.Frame;
  var bindParam = O.bindParam;
  var bindDynamic = O.bindDynamic;
  var storeThrough = O.storeThrough;
  var Instance = B.Instance;
  var ops = B.ops;
  var BArray = B.BArray;
  var Ref = B.Ref;
  var Missing = B.Missing;
  var Null = B.Null;
  var err = B.err;
  var toNumber = B.toNumber;
  var truthy = B.truthy;
  var coerce = B.coerce;
  var coerceArg = B.coerceArg;
  var isObjectRef = B.isObjectRef;
  var fromHost = H.fromHost;

  var OPCODES = {
    NOP: 0, STMT: 1, CONST: 2, POP: 3, LDLOC: 4, STLOC: 5,
    LDVAR: 6, STVAR: 7, LDREF: 8, STREF: 9, STREFV: 10, REFLOC: 11,
    REFVAR: 12, REFELEM: 13, NEWARR: 14, CONV: 15, CONVARG: 16, CHKSET: 17,
    COPYARR: 18, TONUM: 19, ARRLET: 20, ADD: 21, SUB: 22, MUL: 23,
    DIV: 24, IDIV: 25, MOD: 26, POW: 27, NEG: 28, CONCAT: 29,
    EQ: 30, NE: 31, LT: 32, GT: 33, LE: 34, GE: 35,
    LIKE: 36, IS: 37, NOT: 38, AND: 39, OR: 40, XOR: 41,
    EQV: 42, IMP: 43, JMP: 44, JMPF: 45, JMPT: 46, FORTEST: 47,
    FORUP: 48, FORNEXT: 49, INDEX: 50, STINDEX: 51, MEMGET: 52, MEMSET: 53,
    MEMLET: 54, CALL: 55, CALLB: 56, CALLH: 57, LDGLOBAL: 58, CALLGLOBAL: 59,
    CALLDYN: 60, RET: 61, RAISE: 62, REDIM: 63, ERASE: 64, MKARRAY: 65,
    FEINIT: 66, FENEXT: 67, PRINT: 68, YIELD: 69, END: 70,
    LDFLD: 71, STFLD: 72, REFFLD: 73, REFLOCC: 74, CHKTYPE: 75, TYPEOF: 76,
    ONERR: 77, ONERRGO: 78, RESUME: 79, RESUMEL: 80, LDERR: 81, RETN: 82,
    RETV: 83, CALLM: 84, NEWOBJ: 85, CTORPRE: 86, CTORROOT: 87, CTORINIT: 88,
    ENDNEW: 89, RAISEEV: 90, STWE: 91, SPREAD: 92, ADDCHILD: 93, ENDLINE: 94, STOP: 95
  };
  if (Object.keys(OPCODES).length !== B.opNames.length) throw new Error('engine/vm.js and compiler.js disagree about the number of opcodes');
  Object.keys(OPCODES).forEach(function (name) {
    if (B.OP[name] !== OPCODES[name]) throw new Error('engine/vm.js and compiler.js disagree about opcode ' + name);
  });

  /** Statements between looks at the clock. */
  var CHUNK = 1024;

  var DONE = 0;
  var FAILED = 1;
  var AWAIT = 2;
  var YIELD = 3;
  var ENDED = 4;
  var ABORTED = 5;
  var PAUSE = 6;

  /** What a thread's promise resolves to inside the Runtime when the program stopped at End. */
  var STOPPED = { stopped: true };

  var now = typeof performance !== 'undefined' && performance && typeof performance.now === 'function' ?
    function () { return performance.now(); } : Date.now;

  /** Runs fn in a later task, after pending events have had their turn. */
  var later = (function () {
    if (typeof setImmediate === 'function') return function (fn) { setImmediate(fn); };
    if (typeof MessageChannel === 'function') {
      var channel = new MessageChannel();
      var queue = [];
      channel.port1.onmessage = function () {
        var fn = queue.shift();
        if (fn) fn();
      };
      return function (fn) {
        queue.push(fn);
        channel.port2.postMessage(0);
      };
    }
    return function (fn) { setTimeout(fn, 0); };
  })();

  /** One run() of a module or one call(): its own frames and operand stack. Module variables are shared. */
  class Thread {
    constructor() {
      this.frames = [];
      this.stack = [];
      this.sp = 0;
      this.steps = 0;
      /** The limits of this run or call: statements, milliseconds, and the moment the milliseconds are used up. */
      this.maxSteps = Infinity;
      this.maxMs = Infinity;
      this.deadline = Infinity;
      /** The timer that ends a wait at the deadline. */
      this.timer = null;
      /** Is it waiting for the host? And for how many answers of the gate, during which its time does not run? */
      this.waiting = false;
      this.asking = 0;
      this.awaiting = null;
      this.discard = false;
      this.raw = false;
      /** What Err shows in this thread. */
      this.err = new O.ErrState();
      this.pendingError = null;
      this.result = undefined;
      this.error = null;
      this.running = false;
      this.finished = false;
      this.aborted = false;
      this.ended = false;
      /** Where this thread ran End, { script, line }, for host.ended; null if it did not. */
      this.saidEnd = null;
      /** The statement it was last held before, so that a Stop there does not hold it twice. */
      this.heldAt = null;
      /** Where it prints (see printer), and the signals that stop it, with the listener on them. */
      this.out = null;
      this.signals = null;
      this.onAbort = null;
      /** The time it has left, while a debugger holds a thread and no limit of time runs; null while its own runs. */
      this.left = null;
      /** Held by a debugger because of the error it is about to fail with. */
      this.failing = false;
      /** The debugger's: the step under way, and the Pause while it is held. */
      this.step = null;
      this.at = null;
      this.resolve = null;
      this.reject = null;
    }
  }

  /**
   * Where the threads of one run print: the run the host named (undefined for none), the line
   * that is still open, and how many threads and run()s are using it.
   */
  function printer(run) {
    return { run: run, line: '', threads: 0, runs: 0 };
  }

  /** The operand of MEMGET, MEMSET and MEMLET for a member that the host asks for by name: public members only. */
  function access(name, isSet) {
    return { name: String(name), key: String(name).toLowerCase(), from: null, names: null, isSet: isSet, direct: null, hostOnly: false };
  }

  /** Rounds the n subscripts below sp to whole numbers. */
  function subscripts(stack, from, n) {
    var out = new Array(n);
    for (var i = 0; i < n; i++) {
      var v = stack[from + i];
      out[i] = typeof v === 'number' && (v | 0) === v ? v : B.toLong(v);
    }
    return out;
  }

  function isThenable(v) {
    return v !== null && typeof v === 'object' && typeof v.then === 'function';
  }

  /** The error that ends a thread at its limit of time. Like the step limit, it cannot be caught. */
  function timeLimit(thread) {
    var x = err(B.ERR_TIME_LIMIT, 'the script ran longer than ' + thread.maxMs + ' ms');
    x.fatal = true;
    return x;
  }

  /** Where a thread is: the script and line of its innermost procedure that is the script's own. */
  function position(thread) {
    var frames = thread.frames;
    for (var i = frames.length - 1; i >= 0; i--) {
      var f = frames[i];
      if (f.proc.hidden) continue;
      return { script: f.proc.script, line: f.proc.lines[Math.max(f.pc - 1, 0)] };
    }
    return { script: undefined, line: undefined };
  }

  /** What was thrown inside the instruction loop, as a RuntimeError that has no position yet. */
  function asRuntimeError(e) {
    if (e instanceof B.RuntimeError && e.script === undefined) return e;
    var text = e && e.message ? e.message : String(e);
    var error;
    if (e instanceof RangeError && /string length/i.test(text)) error = new B.RuntimeError(14);
    else if (e instanceof RangeError && /array length|allocation/i.test(text)) error = new B.RuntimeError(7);
    else if (e instanceof RangeError && /call stack/i.test(text)) error = new B.RuntimeError(28, 'data nested too deeply');
    else error = new B.RuntimeError(51, text);
    error.cause = e;
    return error;
  }

  /** Gives an error its position and BASIC call stack, from the thread's frames. */
  function locate(thread, e) {
    var error = asRuntimeError(e);
    var frames = thread.frames;
    var placed = false;
    error.basicStack = [];
    for (var i = frames.length - 1; i >= 0; i--) {
      var f = frames[i];
      /* Frames of procedures the engine made up (to index a result, to serve the host) are not the script's. */
      if (f.proc.hidden) continue;
      var at = Math.max(f.pc - 1, 0);
      if (!placed) {
        placed = true;
        error.script = f.proc.script;
        error.line = f.proc.lines[at];
        error.column = f.proc.cols[at];
      }
      error.basicStack.push({ procedure: f.proc.title, script: f.proc.script, line: f.proc.lines[at] });
    }
    return error;
  }

  /**
   * Runs the thread until it finishes, fails, must wait for a promise, or has used its slice.
   * @returns DONE, FAILED, AWAIT, YIELD, ENDED or ABORTED
   */
  function execute(rt, thread) {
    var frames = thread.frames;
    var frame = frames[frames.length - 1];
    var proc = frame.proc;
    var code = proc.ops;
    var A = proc.a;
    var C = proc.b;
    var locals = frame.locals;
    var pc = frame.pc;
    var stack = thread.stack;
    var sp = thread.sp;
    var sliceEnd = now() + rt.sliceMs;
    /* While a debugger watches the statements, each one takes the long way round; otherwise it costs nothing. */
    var watched = rt.debugger !== null && rt.debugger._watching();
    var chunk = watched ? 0 : Math.min(CHUNK, thread.maxSteps - thread.steps);
    var budget = chunk;
    var status = DONE;
    var x, y, r, n, i, k, args, callee, nl;

    run: for (;;) {
      try {
        if (thread.pendingError !== null) {
          x = thread.pendingError;
          thread.pendingError = null;
          throw x;
        }
        for (;;) {
          switch (code[pc++]) {
            case 1: /* STMT */
              if (--budget < 0) {
                thread.steps += chunk;
                chunk = 0;
                budget = 0;
                if (thread.aborted) { pc--; status = ABORTED; break run; }
                if (thread.steps >= thread.maxSteps) {
                  x = err(B.ERR_STEP_LIMIT, 'the script ran more than ' + thread.maxSteps + ' statements');
                  x.fatal = true;
                  throw x;
                }
                if (now() >= thread.deadline) throw timeLimit(thread);
                if (now() >= sliceEnd) { pc--; status = YIELD; break run; }
                watched = rt.debugger !== null && rt.debugger._watching();
                if (watched) {
                  frame.pc = pc;
                  thread.sp = sp;
                  if (rt.debugger._statement(thread, frame)) { pc--; status = PAUSE; break run; }
                }
                chunk = Math.min(watched ? 1 : CHUNK, thread.maxSteps - thread.steps);
                budget = chunk - 1;
              }
              break;
            case 2: /* CONST */
              stack[sp++] = A[pc - 1];
              break;
            case 3: /* POP */
              sp--;
              break;
            case 4: /* LDLOC */
              stack[sp++] = locals[A[pc - 1]];
              break;
            case 5: /* STLOC */
              locals[A[pc - 1]] = stack[--sp];
              break;
            case 6: /* LDVAR */
              stack[sp++] = A[pc - 1][C[pc - 1]];
              break;
            case 7: /* STVAR */
              A[pc - 1][C[pc - 1]] = stack[--sp];
              break;
            case 8: /* LDREF */
              r = locals[A[pc - 1]];
              stack[sp++] = r.a[r.i];
              break;
            case 9: /* STREF */
              r = locals[A[pc - 1]];
              r.a[r.i] = stack[--sp];
              break;
            case 10: /* STREFV */
              r = locals[A[pc - 1]];
              y = stack[--sp];
              r.a[r.i] = r.t === 0 ? y : storeThrough(r, y);
              break;
            case 11: /* REFLOC */
              stack[sp++] = new Ref(locals, A[pc - 1], C[pc - 1]);
              break;
            case 12: /* REFVAR */
              r = A[pc - 1];
              stack[sp++] = new Ref(r.arr, r.idx, r.type, r.cls);
              break;
            case 14: /* NEWARR */
              r = A[pc - 1];
              x = new BArray(r.type, r.lb, r.ub, r.lb !== null);
              if (r.cls) x.cls = r.cls;
              locals[C[pc - 1]] = x;
              break;
            case 15: /* CONV */
              x = stack[sp - 1];
              if (A[pc - 1] !== 0 || typeof x === 'object' || typeof x === 'function') stack[sp - 1] = coerce(A[pc - 1], x);
              break;
            case 16: /* CONVARG */
              stack[sp - 1] = coerceArg(A[pc - 1], stack[sp - 1]);
              break;
            case 17: /* CHKSET */
              if (!isObjectRef(stack[sp - 1])) throw err(424);
              break;
            case 18: /* COPYARR */
              if (stack[sp - 1] instanceof BArray) stack[sp - 1] = stack[sp - 1].clone();
              break;
            case 19: /* TONUM */
              if (typeof stack[sp - 1] !== 'number') stack[sp - 1] = toNumber(stack[sp - 1]);
              break;
            case 20: /* ARRLET */
              y = stack[--sp];
              x = stack[--sp];
              if (!(y instanceof BArray) || !(x instanceof BArray)) throw err(13);
              x.assign(y);
              break;

            case 21: /* ADD */
              y = stack[--sp];
              x = stack[sp - 1];
              if (typeof x === 'number' && typeof y === 'number') {
                r = x + y;
                if (r - r !== 0) throw err(6);
                stack[sp - 1] = r;
              } else {
                stack[sp - 1] = ops.add(x, y);
              }
              break;
            case 22: /* SUB */
              y = stack[--sp];
              x = stack[sp - 1];
              if (typeof x === 'number' && typeof y === 'number') {
                r = x - y;
                if (r - r !== 0) throw err(6);
                stack[sp - 1] = r;
              } else {
                stack[sp - 1] = ops.sub(x, y);
              }
              break;
            case 23: /* MUL */
              y = stack[--sp];
              x = stack[sp - 1];
              if (typeof x === 'number' && typeof y === 'number') {
                r = x * y;
                if (r - r !== 0) throw err(6);
                stack[sp - 1] = r;
              } else {
                stack[sp - 1] = ops.mul(x, y);
              }
              break;
            case 24: /* DIV */
              y = stack[--sp];
              stack[sp - 1] = ops.div(stack[sp - 1], y);
              break;
            case 25: /* IDIV */
              y = stack[--sp];
              stack[sp - 1] = ops.idiv(stack[sp - 1], y);
              break;
            case 26: /* MOD */
              y = stack[--sp];
              stack[sp - 1] = ops.mod(stack[sp - 1], y);
              break;
            case 27: /* POW */
              y = stack[--sp];
              stack[sp - 1] = ops.pow(stack[sp - 1], y);
              break;
            case 28: /* NEG */
              stack[sp - 1] = ops.neg(stack[sp - 1]);
              break;
            case 29: /* CONCAT */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'string' && typeof y === 'string' ? x + y : ops.concat(x, y);
              break;

            case 30: /* EQ */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x === y : ops.eq(x, y, A[pc - 1]);
              break;
            case 31: /* NE */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x !== y : ops.ne(x, y, A[pc - 1]);
              break;
            case 32: /* LT */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x < y : ops.lt(x, y, A[pc - 1]);
              break;
            case 33: /* GT */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x > y : ops.gt(x, y, A[pc - 1]);
              break;
            case 34: /* LE */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x <= y : ops.le(x, y, A[pc - 1]);
              break;
            case 35: /* GE */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x >= y : ops.ge(x, y, A[pc - 1]);
              break;
            case 36: /* LIKE */
              y = stack[--sp];
              stack[sp - 1] = ops.like(stack[sp - 1], y, A[pc - 1]);
              break;
            case 37: /* IS */
              y = stack[--sp];
              stack[sp - 1] = ops.is(stack[sp - 1], y);
              break;

            case 38: /* NOT */
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'boolean' ? !x : ops.not(x);
              break;
            case 39: /* AND */
              y = stack[--sp];
              stack[sp - 1] = ops.and(stack[sp - 1], y);
              break;
            case 40: /* OR */
              y = stack[--sp];
              stack[sp - 1] = ops.or(stack[sp - 1], y);
              break;
            case 41: /* XOR */
              y = stack[--sp];
              stack[sp - 1] = ops.xor(stack[sp - 1], y);
              break;
            case 42: /* EQV */
              y = stack[--sp];
              stack[sp - 1] = ops.eqv(stack[sp - 1], y);
              break;
            case 43: /* IMP */
              y = stack[--sp];
              stack[sp - 1] = ops.imp(stack[sp - 1], y);
              break;

            case 44: /* JMP */
              pc = A[pc - 1];
              break;
            case 45: /* JMPF */
              x = stack[--sp];
              if (x === false || (x !== true && !truthy(x))) pc = A[pc - 1];
              break;
            case 46: /* JMPT */
              x = stack[--sp];
              if (x === true || (x !== false && truthy(x))) pc = A[pc - 1];
              break;
            case 48: /* FORUP */
              y = stack[--sp];
              x = stack[--sp];
              if (typeof x !== 'number') x = toNumber(x);
              /* (Written so that a limit that was never set, NaN, ends the loop.) */
              if (!(x <= y)) pc = A[pc - 1];
              break;
            case 49: /* FORNEXT */
              r = A[pc - 1];
              y = r.arr === null ? locals : r.arr;
              x = y[r.idx];
              if (typeof x === 'number') {
                x += r.step;
                if (x - x !== 0) throw err(6);
              } else {
                x = ops.add(x, r.step);
              }
              if (r.type !== 0 && r.type !== 5) x = coerce(r.type, x);
              y[r.idx] = x;
              if (typeof x !== 'number') x = toNumber(x);
              if (r.step >= 0 ? x <= locals[r.limit] : x >= locals[r.limit]) pc = C[pc - 1];
              break;
            case 47: /* FORTEST */
              r = stack[--sp];
              y = stack[--sp];
              x = stack[--sp];
              if (typeof x !== 'number') x = toNumber(x);
              if (r >= 0 ? !(x <= y) : !(x >= y)) pc = A[pc - 1];
              break;

            case 13: /* REFELEM */
              n = A[pc - 1];
              x = stack[sp - n - 1];
              if (x instanceof BArray && (C[pc - 1] === 0 || x.type === 0 || x.type === C[pc - 1])) {
                k = x.offset(subscripts(stack, sp - n, n));
                sp -= n;
                stack[sp - 1] = new Ref(x.data, k, x.type, x.cls);
                break;
              }
              /* falls through: not an element that can be aliased, so pass its value */
            case 50: /* INDEX */
              n = A[pc - 1];
              x = stack[sp - n - 1];
              if (x instanceof BArray) {
                if (n === 1) {
                  i = stack[sp - 1];
                  r = x.lb;
                  if (r !== null && r.length === 1 && typeof i === 'number' && (i | 0) === i) {
                    k = i - r[0];
                    if (k < 0 || k >= x.data.length) throw err(9);
                    sp--;
                    stack[sp - 1] = x.data[k];
                    break;
                  }
                }
                k = x.offset(subscripts(stack, sp - n, n));
                sp -= n;
                stack[sp - 1] = x.data[k];
                break;
              }
              /* Not an array: the Default member of an object, or whatever the host makes of value(arguments). */
              frame.pc = pc;
              thread.sp = sp;
              r = O.index(rt, thread, n, C[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 51: /* STINDEX */
              n = A[pc - 1];
              y = stack[sp - 1];
              x = stack[sp - n - 2];
              r = C[pc - 1];
              if (x instanceof BArray) {
                k = x.offset(subscripts(stack, sp - n - 1, n));
                if (r === 1 || (r !== 0 && r.isSet)) {
                  if (!isObjectRef(y)) throw err(424);
                  if (x.type !== 0 && x.type !== 10) throw err(13);
                  if (x.cls !== null && y !== null && !x.cls.has(y)) throw err(13);
                  x.data[k] = y;
                } else {
                  x.data[k] = typeof y === 'number' && x.type === 0 ? y : coerce(x.type, y);
                }
                sp -= n + 2;
                break;
              }
              frame.pc = pc;
              thread.sp = sp;
              r = O.storeIndex(rt, thread, n, r === 1 || (r !== 0 && r.isSet), r !== 0 && r !== 1 ? r.from : null);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;

            case 52: /* MEMGET */
              frame.pc = pc;
              thread.sp = sp;
              r = O.memberGet(rt, thread, A[pc - 1], C[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 53: /* MEMSET */
              frame.pc = pc;
              thread.sp = sp;
              r = O.memberSet(rt, thread, A[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 54: /* MEMLET */
              frame.pc = pc;
              thread.sp = sp;
              r = O.memberLet(rt, thread, A[pc - 1], C[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;

            case 55: /* CALL */
              callee = A[pc - 1];
              if (frames.length >= rt.maxCallDepth) throw err(28);
              r = callee.params;
              n = r.length;
              nl = callee.localInit.slice();
              sp -= n;
              for (i = 0; i < n; i++) nl[i] = bindParam(r[i], stack[sp + i]);
              frame.pc = pc;
              frame = new Frame(callee, nl, sp);
              frames.push(frame);
              proc = callee;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = nl;
              pc = 0;
              break;
            case 83: /* RETV */
              x = stack[--sp];
              frames.pop();
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              stack[sp++] = x;
              break;
            case 82: /* RETN */
              if (frame.handling) thread.err.clear();
              if (frames.length === 1) {
                thread.result = undefined;
                status = DONE;
                break run;
              }
              frames.pop();
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 61: /* RET */
              if (frame.handling) thread.err.clear();
              x = A[pc - 1] >= 0 ? locals[A[pc - 1]] : undefined;
              if (frames.length === 1) {
                thread.result = x;
                status = DONE;
                break run;
              }
              frames.pop();
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              stack[sp++] = x;
              break;
            case 56: /* CALLB */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              stack[sp++] = A[pc - 1].fn(args, rt, proc.unit.options);
              break;
            case 57: /* CALLH */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              try {
                r = A[pc - 1].fn(args, rt, proc.unit.options);
              } catch (e) {
                throw H.hostError(e);
              }
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 58: /* LDGLOBAL */
              r = rt._global(A[pc - 1]);
              if (C[pc - 1] === 1) {
                stack[sp++] = r;
                break;
              }
              if (typeof r === 'function') r = H.callHost(r, undefined, []);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 59: /* CALLGLOBAL */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              r = H.callValue(rt._global(A[pc - 1]), args, A[pc - 1]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 60: /* CALLDYN */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              callee = rt._procedure(A[pc - 1]);
              if (callee !== null) {
                if (frames.length >= rt.maxCallDepth) throw err(28);
                nl = bindDynamic(callee, args);
                frame.pc = pc;
                frame = new Frame(callee, nl, sp);
                frames.push(frame);
                proc = callee;
                code = proc.ops;
                A = proc.a;
                C = proc.b;
                locals = nl;
                pc = 0;
                break;
              }
              if (!rt._hasGlobal(A[pc - 1])) throw err(35, A[pc - 1]);
              r = rt._global(A[pc - 1]);
              if (n > 0 || typeof r === 'function') r = H.callValue(r, args, A[pc - 1]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 62: /* RAISE */
              throw err(A[pc - 1], C[pc - 1]);

            case 63: /* REDIM */
              n = A[pc - 1];
              r = subscripts(stack, sp - 2 * n, 2 * n);
              sp -= 2 * n;
              x = [];
              y = [];
              for (i = 0; i < n; i++) {
                if (r[2 * i + 1] < r[2 * i]) throw err(9);
                x.push(r[2 * i]);
                y.push(r[2 * i + 1]);
              }
              if (stack[sp - 1] instanceof BArray) {
                stack[sp - 1].redim(x, y, C[pc - 1].preserve);
              } else {
                r = new BArray(C[pc - 1].type, x, y, false);
                if (C[pc - 1].cls) r.cls = C[pc - 1].cls;
                stack[sp - 1] = r;
              }
              break;
            case 64: /* ERASE */
              x = stack[--sp];
              if (!(x instanceof BArray)) throw err(13);
              x.erase();
              break;
            case 65: /* MKARRAY */
              n = A[pc - 1];
              r = BArray.from(stack.slice(sp - n, sp), 0);
              sp -= n;
              stack[sp++] = r;
              break;
            case 66: /* FEINIT */
              r = O.enumerate(stack[--sp]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = r;
              break;
            case 67: /* FENEXT */
              x = stack[--sp];
              if (x === undefined) {
                /* The loop was never started (its header failed, or a GoTo jumped into its body): Next ends it. */
                pc = A[pc - 1];
                break;
              }
              if (x.array !== null) {
                r = x.array.data;
                if (r === null || x.index >= r.length) pc = A[pc - 1];
                else stack[sp++] = r[x.index++];
                break;
              }
              try {
                r = x.iterator.next();
              } catch (e) {
                throw H.hostError(e);
              }
              if (r.done) {
                pc = A[pc - 1];
                break;
              }
              r = r.value;
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 68: /* PRINT */
              if (A[pc - 1] === 0) rt._printItem(stack[--sp]);
              else if (A[pc - 1] === 1) rt._printItem('\t');
              else rt._printEnd();
              break;
            case 69: /* YIELD */
              status = YIELD;
              break run;
            case 70: /* END */
              thread.saidEnd = { script: proc.script, line: proc.lines[pc - 1] };
              status = ENDED;
              break run;

            case 71: /* LDFLD */
              stack[sp++] = locals[C[pc - 1]].f[A[pc - 1]];
              break;
            case 72: /* STFLD */
              locals[C[pc - 1]].f[A[pc - 1]] = stack[--sp];
              break;
            case 73: /* REFFLD */
              r = A[pc - 1];
              stack[sp++] = new Ref(locals[C[pc - 1]].f, r.slot, r.type, r.cls);
              break;
            case 74: /* REFLOCC */
              stack[sp++] = new Ref(locals, A[pc - 1], 10, C[pc - 1]);
              break;
            case 75: /* CHKTYPE */
              x = stack[sp - 1];
              if (x !== null && !A[pc - 1].has(x)) throw err(13);
              break;
            case 76: /* TYPEOF */
              x = stack[sp - 1];
              if (x === null) throw err(91);
              if (!isObjectRef(x)) throw err(424);
              stack[sp - 1] = !!A[pc - 1].has(x);
              break;

            case 77: /* ONERR */
              frame.handler = A[pc - 1] === -1 ? -2 : -1;
              thread.err.clear();
              break;
            case 78: /* ONERRGO */
              frame.handler = A[pc - 1];
              thread.err.clear();
              break;
            case 79: /* RESUME */
              if (!frame.handling) {
                /*
                 * Resume without error. The handler this Resume stands in must not be sent the error
                 * (with a plain Resume that would go round for ever), so with On Error GoTo in force
                 * it passes to the caller, as an error raised while handling does.
                 */
                if (frame.handler >= 0) frame.handling = true;
                throw err(20);
              }
              frame.handling = false;
              thread.err.clear();
              sp = frame.base;
              pc = (A[pc - 1] === 1 ? proc.next : proc.retry)[frame.errPc];
              break;
            case 80: /* RESUMEL */
              if (!frame.handling) {
                if (frame.handler >= 0) frame.handling = true;
                throw err(20);
              }
              frame.handling = false;
              thread.err.clear();
              sp = frame.base;
              pc = A[pc - 1];
              break;
            case 81: /* LDERR */
              stack[sp++] = A[pc - 1] === 1 ? thread.err.number : B.errObject;
              break;

            case 84: /* CALLM */
              frame.pc = pc;
              thread.sp = sp;
              O.callMe(rt, thread, A[pc - 1], C[pc - 1] === undefined ? -1 : C[pc - 1]);
              sp = thread.sp;
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 85: /* NEWOBJ */
              stack[sp++] = O.create(A[pc - 1]);
              break;
            case 86: /* CTORPRE */
              frame.pc = pc;
              thread.sp = sp;
              O.constructStart(rt, thread, locals[A[pc - 1]]);
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 87: /* CTORROOT */
              thread.sp = sp;
              r = O.constructHost(rt, thread, locals[A[pc - 1]], C[pc - 1]);
              sp = thread.sp;
              if (isThenable(r)) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              break;
            case 88: /* CTORINIT */
              frame.pc = pc;
              thread.sp = sp;
              O.constructInit(rt, thread, locals[A[pc - 1]]);
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 89: /* ENDNEW */
              thread.sp = sp;
              O.constructEnd(rt, thread);
              break;
            case 90: /* RAISEEV */
              frame.pc = pc;
              thread.sp = sp;
              O.raiseEvent(rt, thread, frame, A[pc - 1]);
              sp = thread.sp;
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 91: /* STWE */
              r = A[pc - 1];
              O.storeWithEvents(rt, r, r.meSlot >= 0 ? locals[r.meSlot] : null, stack[--sp]);
              break;
            case 92: /* SPREAD */
              x = stack[sp - 1];
              if (!(x instanceof BArray) && !isObjectRef(x)) throw err(450);
              r = locals[A[pc - 1]];
              for (i = 0; i < r.length; i++) stack[sp++] = r[i];
              break;
            case 93: /* ADDCHILD */
              x = stack[--sp];
              r = O.addChild(locals[A[pc - 1].meSlot], x, A[pc - 1]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 94: /* ENDLINE: no statement, so it is not counted; only a debugger has a use for it */
              if (rt.debugger !== null && rt.debugger._watching()) {
                frame.pc = pc;
                thread.sp = sp;
                if (rt.debugger._statement(thread, frame)) { pc--; status = PAUSE; break run; }
              }
              break;
            case 95: /* STOP: holds the program under a debugger; without one it does nothing */
              if (rt.debugger !== null) {
                frame.pc = pc;
                thread.sp = sp;
                if (rt.debugger._stop(thread, frame)) { status = PAUSE; break run; }
              }
              break;
            case 0: /* NOP */
              break;
            default:
              throw new Error('Unknown opcode ' + code[pc - 1]);
          }
        }
      } catch (e) {
        frame.pc = pc;
        thread.sp = sp;
        x = asRuntimeError(e);
        /*
         * On Error: the innermost frame that has error handling switched on and is not already
         * inside its handler takes the error; the frames above it are dropped. The limits of steps
         * and of time cannot be caught (the errors the engine raises for them, that is: a script may
         * raise 1001 or 1002 itself).
         */
        if (x.fatal !== true) {
          for (i = frames.length - 1; i >= 0; i--) {
            r = frames[i];
            if (r.handler !== -1 && !r.handling) break;
          }
          if (i >= 0) {
            /* Where it was raised (for Err.Source and Err.Line); the call stack is only worked out for an error nobody handles. */
            for (k = frames.length - 1; k >= 0; k--) {
              y = frames[k];
              if (y.proc.hidden) continue;
              n = Math.max(y.pc - 1, 0);
              x.script = y.proc.script;
              x.line = y.proc.lines[n];
              x.column = y.proc.cols[n];
              break;
            }
            frames.length = i + 1;
            frame = r;
            proc = frame.proc;
            code = proc.ops;
            A = proc.a;
            C = proc.b;
            locals = frame.locals;
            /* The instruction of this frame that failed: the one just executed, or the call that did not come back. */
            k = Math.max(frame.pc - 1, 0);
            sp = frame.base;
            thread.err.set(x);
            if (frame.handler === -2) {
              pc = proc.next[k];
            } else {
              frame.handling = true;
              frame.errPc = k;
              pc = frame.handler;
            }
            continue run;
          }
        }
        thread.error = locate(thread, x);
        status = FAILED;
        /* Nobody handles it: a debugger may want a look while the frames are still there. */
        if (x.fatal !== true && rt.debugger !== null && rt.debugger.pauseOnError) {
          thread.failing = true;
          status = PAUSE;
        }
        break run;
      }
    }
    frame.pc = pc;
    thread.sp = sp;
    thread.steps += chunk - budget;
    return status;
  }

  /* ---- Runtime -------------------------------------------------------- */

  /**
   * Holds loaded modules, their variables and the host's globals, and runs code.
   * See docs/specs/basic-spec.md, section 1, for the contract.
   */
  class Runtime {
    constructor(options) {
      var o = options || {};
      this.host = o.host || {};
      this.sliceMs = o.sliceMs === undefined ? 12 : o.sliceMs;
      this.maxSteps = o.maxSteps === undefined ? Infinity : o.maxSteps;
      this.maxMs = o.maxMs === undefined ? Infinity : o.maxMs;
      this.maxCallDepth = o.maxCallDepth === undefined ? 500 : o.maxCallDepth;
      this.resolveGlobal = typeof o.resolveGlobal === 'function' ? o.resolveGlobal : null;
      this.resolveType = typeof o.resolveType === 'function' ? o.resolveType : null;
      this.resolveHostClass = typeof o.resolveHostClass === 'function' ? o.resolveHostClass : null;
      /** Non-fatal findings from linking and event binding, each { message, script, line, column }. */
      this.warnings = [];
      this._warned = new Set();
      this._types = new Map();
      this._hostClasses = new Map();
      this._designers = new Map();
      var self = this;
      Object.keys(o.designers || {}).forEach(function (kind) {
        if (o.designers[kind]) self._designers.set(kind.toLowerCase(), String(o.designers[kind]));
      });
      Object.keys(o.types || {}).forEach(function (name) {
        if (typeof o.types[name] === 'function') self._types.set(name.toLowerCase(), new K.HostType(name, o.types[name]));
      });
      Object.keys(o.hostClasses || {}).forEach(function (name) {
        self._hostClasses.set(name.toLowerCase(), { name: name, def: o.hostClasses[name] });
      });
      this._globals = new Map();
      this._publics = new Map();
      this._publicTypes = new Map();
      this._units = [];
      this._pending = [];
      this._threads = new Set();
      /** The thread whose instructions are being executed right now, if any. */
      this._current = null;
      this.debugger = null;
      /** See _observed. */
      this.observer = null;
      /* Where everything prints that is not part of a run the host named. */
      this._out = printer();
      this.rnd = undefined;
      var globals = o.globals || {};
      Object.keys(globals).forEach(function (name) { self.setGlobal(name, globals[name]); });
    }

    /** Adds a compiled module. It is linked, and its module-level code run, by the next run(). */
    load(program) {
      if (!(program instanceof B.Program)) throw new TypeError('Runtime.load expects the result of BasicScript.compile');
      this._pending.push(program);
      return this;
    }

    /**
     * Links the modules loaded since the last link. On a link error the new modules are
     * dropped (the CompileError says why) and the Runtime is as it was before they were loaded.
     */
    link() {
      if (!this._pending.length) return;
      var programs = this._pending;
      this._pending = [];
      var linker = new B.Linker(this);
      var units = linker.link(programs);
      var i;
      for (i = 0; i < units.length; i++) this._units.push(units[i]);
      for (i = 0; i < linker.warnings.length; i++) this._warn(linker.warnings[i]);
    }

    /**
     * Links, then runs the module-level code of every module that has not run yet, in load order.
     * limits: { maxSteps, maxMs } for each module, in place of the Runtime's own; and run and
     * signal, as for call().
     */
    run(limits) {
      var self = this;
      try {
        this.link();
      } catch (e) {
        return Promise.reject(e);
      }
      var units = this._units.filter(function (u) { return !u.hasRun; });
      var index = 0;
      var out;
      function next(outcome) {
        if (outcome === STOPPED) return undefined;
        while (index < units.length && units[index].hasRun) index++;
        if (index >= units.length) return undefined;
        var unit = units[index++];
        unit.hasRun = true;
        return self._start(unit.init, unit.init.localInit.slice(), false, limits, out).then(next);
      }
      var begin = function (given) {
        limits = given;
        out = self._printerFor(limits);
        /* The modules of one run() are one program: a print line left open by one module stays open for the next. */
        out.runs++;
        return new Promise(function (resolve) { resolve(next(undefined)); }).then(function () {
          out.runs--;
          self._flush(out);
          return undefined;
        }, function (e) {
          out.runs--;
          try {
            self._flush(out);
          } catch (ignored) {
            /* the first error is the one to report */
          }
          throw e;
        });
      };
      return units.length ? this._observed('(module code)', limits, begin) : begin(limits);
    }

    /**
     * Calls a public Sub or Function. Arguments and result cross the host boundary as
     * JavaScript values. The call starts at once and runs until it finishes or first has to wait.
     * limits: { maxSteps, maxMs } for this call, in place of the Runtime's own. The time counts
     * from now to the end of the call, waits on the host included.
     * limits.signal, an AbortSignal, stops this call and no other: it rejects with AbortError.
     * limits.run, any value, names the call: host.print is given it with each line the call prints.
     * Both pass to the threads the call starts while it executes, such as event handlers.
     * @returns {Promise} of the function's result (undefined for a Sub)
     */
    call(name, args, limits) {
      var proc;
      var locals;
      try {
        this.link();
        proc = this._procedure(name);
        if (proc === null) throw err(35, String(name));
        locals = bindDynamic(proc, (args || []).map(fromHost), null);
      } catch (e) {
        if (e instanceof B.RuntimeError && e.script === undefined && proc) {
          e.script = proc.script;
          e.line = proc.line;
        }
        return Promise.reject(e);
      }
      var self = this;
      return this._observed(proc.title, limits, function (given) {
        return self._start(proc, locals, false, given).then(function (outcome) {
          return outcome === STOPPED ? undefined : outcome;
        });
      });
    }

    /** Is there a public procedure of that name, among linked modules or those waiting to be linked? */
    has(name) {
      var key = String(name).toLowerCase();
      var symbol = this._publics.get(key);
      if (symbol) return symbol.kind === 'proc';
      return this._pending.some(function (program) {
        return program.module.procs.some(function (p) { return p.name && !p.isPrivate && p.name.toLowerCase() === key; });
      });
    }

    /** Makes a value visible to scripts under a name (looked up without regard to case). */
    setGlobal(name, value) {
      this._globals.set(String(name).toLowerCase(), { name: String(name), value: value });
    }

    /**
     * Stops everything in flight: each pending run() and call() rejects with BasicScript.AbortError.
     * Code that is waiting stops now; code that is executing stops at its next look at the clock.
     */
    abort() {
      var self = this;
      Array.from(this._threads).forEach(function (thread) { self._abort(thread); });
    }

    /**
     * The gate: asks the host whether a script may do something outside itself, before it is done.
     * The engine has no object that acts outside. An object of the host that does (one that reads a
     * file, runs a program or sends to an address) calls this first, at once when the script calls
     * it, and returns the promise (or one that follows from it) to the script, which waits.
     *
     * The host is asked through host.allow(act), with act = { kind, target, script, line }: what kind
     * of act, on what, and the script and line it comes from. Only the answer true, given at once or
     * as a promise, lets the act go on. Any other answer, and an allow that fails, refuse it, and
     * the script gets error 70, Permission denied, which it can handle. A host without allow has
     * no gate: nothing is asked and everything goes on.
     *
     * The engine remembers no answer: it asks every time. While a script waits for the answer its
     * limit of time does not run.
     * @returns {Promise} that resolves when the act is allowed, and rejects with error 70 when not
     */
    ask(kind, target) {
      var self = this;
      var thread = this._current;
      var began = now();
      var act = { kind: String(kind), target: String(target), script: undefined, line: undefined };
      var reason = '';
      if (thread !== null) thread.asking++;
      /* A moment later the script is waiting, and its frames say where it is. */
      return Promise.resolve().then(function () {
        if (thread !== null) {
          var at = position(thread);
          act.script = at.script;
          act.line = at.line;
        }
        /* A host that gives no gate has none. */
        if (typeof self.host.allow !== 'function') return true;
        return self.host.allow(act);
      }).then(function (answer) {
        return answer === true;
      }, function (e) {
        reason = 'the host could not answer (' + (e && e.message ? e.message : String(e)) + ')';
        return false;
      }).then(function (allowed) {
        if (thread !== null) {
          thread.asking--;
          if (thread.left !== null) thread.left += now() - began;
          else if (thread.deadline !== Infinity) thread.deadline += now() - began;
          self._arm(thread);
        }
        if (!allowed) throw err(70, act.kind + ' ' + act.target + (reason ? ': ' + reason : ''));
      });
    }

    /* ---- Objects (docs/specs/basic-spec-objects.md, sections 9 and 10) ---- */

    /**
     * Runs a few instructions as a thread of their own; resolves to what they leave on the stack
     * (if leaves is true), converted for the host unless raw is true.
     */
    _evaluate(instructions, leaves, raw, limits) {
      try {
        this.link();
      } catch (e) {
        return Promise.reject(e);
      }
      var proc = O.stub(instructions.concat(leaves ? [[OP.STLOC, 0], [OP.RET, 0]] : [[OP.RET, -1]]), 1);
      return this._start(proc, proc.localInit.slice(), raw, limits).then(function (outcome) {
        return outcome === STOPPED ? undefined : outcome;
      });
    }

    _class(name) {
      var symbol = this._publicTypes.get(String(name).toLowerCase());
      return symbol && symbol.kind === 'class' ? symbol.def : null;
    }

    _construct(cls, instance, args) {
      var code = [[OP.CONST, instance]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.CALLM, cls.ctor, (args || []).length]);
      code.push([OP.ENDNEW]);
      /* The host gets the instance itself, also when it has a host base object (which hostObjectOf gives). */
      var self = this;
      return this._observed('New ' + cls.name, undefined, function (limits) { return self._evaluate(code, true, true, limits); });
    }

    /** New className(args): resolves to the instance. */
    create(className, args) {
      var cls;
      try {
        this.link();
        cls = this._class(className);
        if (cls === null) throw err(438, 'there is no public class \'' + className + '\'');
        if (cls.mustInherit) throw err(429, '\'' + cls.name + '\' is MustInherit');
        if (cls.ctorAccess !== K.PUBLIC) throw err(429, 'Sub New of \'' + cls.name + '\' is not Public');
        return this._construct(cls, O.newInstance(cls), args);
      } catch (e) {
        return Promise.reject(e);
      }
    }

    /**
     * Like create, but the instance takes hostObject as its host base object instead of asking
     * the host class to create one (for a host that makes the object first). Resolves to the instance.
     */
    adopt(className, hostObject, args) {
      var cls;
      var instance;
      try {
        this.link();
        cls = this._class(className);
        if (cls === null) throw err(438, 'there is no public class \'' + className + '\'');
        if (cls.mustInherit) throw err(429, '\'' + cls.name + '\' is MustInherit');
        if (cls.ctorAccess !== K.PUBLIC) throw err(429, 'Sub New of \'' + cls.name + '\' is not Public');
        if (!cls.hostClass) throw err(429, '\'' + cls.name + '\' is not built on a host class, so it cannot adopt a host object');
        instance = O.newInstance(cls);
        O.link(instance, hostObject);
        return this._construct(cls, instance, args);
      } catch (e) {
        return Promise.reject(e);
      }
    }

    /** The Page and Control blocks of the linked modules, in source order: [{ kind, name, base }]. */
    designerClasses() {
      var found = [];
      this._units.forEach(function (unit) {
        unit.classes.forEach(function (cls) {
          if (cls.designer) found.push({ kind: cls.designer, name: cls.name, base: cls.baseName });
        });
      });
      return found;
    }

    _instance(value) {
      var x = fromHost(value);
      if (!(x instanceof Instance)) throw err(x === null ? 91 : 438, 'not an instance of a script class');
      return x;
    }

    /* The member of a script class instance that the host names, if that is what it has: to know whether using it runs script code. */
    _member(object, name) {
      if (this.observer === null) return null;
      var x = fromHost(object);
      return x instanceof Instance ? x.cls.members.get(String(name).toLowerCase()) || null : null;
    }

    _publicField(instance, name) {
      var member = instance.cls.members.get(String(name).toLowerCase());
      if (!member || member.kind !== 'field' || member.access !== K.PUBLIC) throw err(438, String(name));
      return member.symbol;
    }

    /** The names of the instance's public fields, those of its base classes first. */
    fieldNames(instance) {
      var cls = this._instance(instance).cls;
      if (!cls.publicFields) {
        cls.publicFields = [];
        cls.members.forEach(function (member) {
          if (member.kind === 'field' && member.access === K.PUBLIC) cls.publicFields.push(member.name);
        });
      }
      return cls.publicFields.slice();
    }

    /**
     * The public members of an object of a script class, and its Automatable Subs whatever
     * their access, those of its base classes first:
     * [{ name, kind, type, parameters, canRead, canWrite, isAutomatable, access }]. "kind" is 'field', 'property',
     * 'method' or 'event'. "type" is the name of the declared type: of a field, of what a
     * property or a Function gives, 'Variant' where none is said, '' for a Sub and an event;
     * an array has '()' after it. "parameters" is how many arguments it takes. "isAutomatable"
     * is true for a Sub declared Automatable: one meant to be called from outside, which
     * invoke() calls whatever its access. "access" is 'Public', or for such a Sub also
     * 'Protected' or 'Private'. Constants and
     * the members of a host base object are not listed. No script code runs.
     */
    members(object) {
      var cls = this._instance(object).cls;
      var list = [];
      function typeName(type, typeCls, isArray) {
        var name = typeCls ? typeCls.name : B.typeNames[type];
        return isArray ? name + '()' : name;
      }
      function isPublic(accessor) {
        return !!accessor && accessor.access === K.PUBLIC;
      }
      cls.members.forEach(function (member) {
        var item = { name: member.name, kind: member.kind, type: '', parameters: 0, canRead: false, canWrite: false, isAutomatable: false, access: K.accessNames[K.PUBLIC] };
        if (member.kind === 'field') {
          if (member.access !== K.PUBLIC) return;
          item.type = typeName(member.symbol.type, member.symbol.cls, member.symbol.isArray);
          item.canRead = true;
          item.canWrite = true;
        } else if (member.kind === 'property') {
          var get = isPublic(member.get) ? member.get.proc : null;
          var put = isPublic(member['let']) ? member['let'].proc : (isPublic(member.set) ? member.set.proc : null);
          if (!get && !put) return;
          // Property Let and Set take the new value as their last parameter.
          var value = put ? put.params[put.params.length - 1] : null;
          item.type = get ? typeName(get.returnType, get.returnCls, false) : typeName(value.type, value.cls, false);
          item.parameters = get ? get.params.length : put.params.length - 1;
          item.canRead = !!get;
          item.canWrite = !!put;
        } else if (member.kind === 'method') {
          if ((member.access !== K.PUBLIC && !member.automatable) || member.proc.hidden) return;
          item.type = member.isFunction ? typeName(member.proc.returnType, member.proc.returnCls, false) : '';
          item.parameters = member.proc.params.length;
          item.isAutomatable = !!member.automatable;
          item.access = K.accessNames[member.access];
        } else if (member.kind === 'event') {
          item.parameters = member.params.length;
        } else {
          return;
        }
        list.push(item);
      });
      return list;
    }

    /** The value of a public field, now. No script code runs. */
    peek(instance, fieldName) {
      var x = this._instance(instance);
      return H.toHost(x.f[this._publicField(x, fieldName).slot]);
    }

    /** Assigns a public field, with the conversions of its declared type (an object as by Set). No script code runs. */
    poke(instance, fieldName, value) {
      var x = this._instance(instance);
      var symbol = this._publicField(x, fieldName);
      var v = fromHost(value);
      O.storeField(this, x, symbol, v, !symbol.isArray && isObjectRef(v));
    }

    /** Calls a public method of an object, or an Automatable Sub whatever its access; resolves to its result. */
    invoke(object, name, args) {
      var target = fromHost(object);
      var how = access(name, false);
      var member = target instanceof Instance ? target.cls.members.get(how.key) : null;
      /* An Automatable Sub is meant to be called from outside: it is called as the class that declared it would call it. */
      if (member && member.kind === 'method' && member.automatable) how.from = member.origin || member.owner;
      var code = [[OP.CONST, target]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.MEMGET, how, (args || []).length]);
      var self = this;
      return this._observed(String(name), undefined, function (limits) { return self._evaluate(code, true, false, limits); });
    }

    /** Reads a public field or property (with args: a property that takes parameters, or an element). */
    get(object, name, args) {
      var code = [[OP.CONST, fromHost(object)]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.MEMGET, access(name, false), args ? args.length : -1]);
      var self = this;
      var member = this._member(object, name);
      var procedure = member && (member.kind === 'property' ? member.get : member.kind !== 'field' && member.kind !== 'event');
      if (!procedure) return this._evaluate(code, true);
      return this._observed(member.kind === 'property' ? 'Get ' + member.name : member.name, undefined, function (limits) { return self._evaluate(code, true, false, limits); });
    }

    _assign(object, name, value, args, isSet) {
      var code = [[OP.CONST, fromHost(object)]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.CONST, fromHost(value)]);
      if (args && args.length) code.push([OP.MEMLET, access(name, isSet), args.length]);
      else code.push([OP.MEMSET, access(name, isSet)]);
      var self = this;
      var member = this._member(object, name);
      /* With arguments, an element of what Property Get gives may be what is assigned. */
      var procedure = member && member.kind === 'property' && ((isSet ? member.set : member['let']) || member.get);
      if (!procedure) return this._evaluate(code, false);
      return this._observed((isSet && member.set ? 'Set ' : member['let'] ? 'Let ' : 'Get ') + member.name, undefined, function (limits) { return self._evaluate(code, false, false, limits); });
    }

    /** object.name = value (Property Let). */
    set(object, name, value, args) {
      return this._assign(object, name, value, args, false);
    }

    /** Set object.name = value (Property Set). */
    setObject(object, name, value, args) {
      return this._assign(object, name, value, args, true);
    }

    /** Does the object have a public member of that name, or an Automatable Sub? Synchronous; hooks of host objects are not asked. */
    hasMember(object, name) {
      var x = fromHost(object);
      var key = String(name).toLowerCase();
      if (x === null || !isObjectRef(x)) return false;
      if (x instanceof Instance) {
        var member = x.cls.members.get(key);
        if (member) return member.kind !== 'event' && (member.access === K.PUBLIC || (member.kind === 'method' && !!member.automatable));
        return x.host !== null && H.findMember(x.host, String(name)) !== undefined;
      }
      if (x instanceof B.Collection) return /^(add|item|count|remove)$/.test(key);
      if (x instanceof B.Dictionary) return /^(add|item|exists|remove|removeall|count|keys|items|comparemode)$/.test(key);
      return H.findMember(x, String(name)) !== undefined;
    }

    /** What TypeName gives for the value. */
    typeName(value) {
      return B.typeName(fromHost(value));
    }

    /** Is the object an instance of the class (or a class derived from it), of a class implementing the interface, or of the host type? */
    isInstance(object, typeName) {
      var x = fromHost(object);
      var key = String(typeName).toLowerCase();
      if (x === null || !isObjectRef(x)) return false;
      var symbol = this._publicTypes.get(key);
      if (symbol && (symbol.kind === 'class' || symbol.kind === 'interface')) return symbol.def.has(x);
      if (key === 'object') return true;
      var native = B.natives.get(key);
      if (native) return native.has(x);
      if (x instanceof Instance && x.cls.hostClass && x.cls.hostClass.name.toLowerCase() === key) return true;
      var type = this._hostType(String(typeName));
      return type !== null && type.has(x);
    }

    /** The items of a Collection, or the keys of a Dictionary, as a JavaScript array. */
    toArray(collection) {
      if (collection instanceof B.Collection) return collection.items.map(H.toHost);
      if (collection instanceof B.Dictionary) return collection.keyList().map(H.toHost);
      throw err(13, 'toArray needs a Collection or a Dictionary');
    }

    _variable(name) {
      this.link();
      var symbol = this._publics.get(String(name).toLowerCase());
      if (!symbol || symbol.kind !== 'var') throw err(438, 'there is no public variable \'' + name + '\'');
      return symbol;
    }

    /** The value of a public module-level variable, now. No script code runs. */
    peekVariable(name) {
      var symbol = this._variable(name);
      return H.toHost(symbol.arr[symbol.idx]);
    }

    /** Assigns a public module-level variable, with the conversions of its declared type. No script code runs. */
    pokeVariable(name, value) {
      var symbol = this._variable(name);
      var x = fromHost(value);
      if (symbol.isArray) {
        if (!(x instanceof BArray)) throw err(13);
        symbol.arr[symbol.idx].assign(x);
      } else if (isObjectRef(x)) {
        if (symbol.type !== 0 && symbol.type !== 10) throw err(13);
        O.checkClass(symbol.cls || null, x);
        if (symbol.withEvents) O.storeWithEvents(this, { arr: symbol.arr, idx: symbol.idx, name: symbol.name, handlers: symbol.handlers || [] }, null, x);
        else symbol.arr[symbol.idx] = x;
      } else {
        symbol.arr[symbol.idx] = coerce(symbol.type, x);
      }
    }

    /** Resolves to the value of a public module-level variable. */
    getVariable(name) {
      var self = this;
      return new Promise(function (resolve) { resolve(self.peekVariable(name)); });
    }

    /** Assigns a public module-level variable. */
    setVariable(name, value) {
      var self = this;
      return new Promise(function (resolve) { resolve(self.pokeVariable(name, value)); });
    }

    /** Is there a public class of that name, among linked modules or those waiting to be linked? */
    hasClass(name) {
      var key = String(name).toLowerCase();
      var symbol = this._publicTypes.get(key);
      if (symbol) return symbol.kind === 'class';
      return this._pending.some(function (program) {
        return program.module.classes.some(function (c) { return c.name && !c.isPrivate && c.name.toLowerCase() === key; });
      });
    }

    /** The names of the public classes the loaded modules define. */
    classNames() {
      var names = [];
      this._publicTypes.forEach(function (symbol) {
        if (symbol.kind === 'class') names.push(symbol.def.name);
      });
      this._pending.forEach(function (program) {
        program.module.classes.forEach(function (c) {
          if (c.name && !c.isPrivate && names.indexOf(c.name) < 0) names.push(c.name);
        });
      });
      return names;
    }

    /** The host base object of an instance of a class built on a host class; null for any other value. */
    hostObjectOf(instance) {
      if (instance instanceof Instance) return instance.host;
      return fromHost(instance) instanceof Instance ? instance : null;
    }

    /** The script instance a host base object belongs to, or null. */
    scriptObjectOf(hostObject) {
      if (hostObject instanceof Instance) return hostObject;
      var x = fromHost(hostObject);
      return x instanceof Instance ? x : null;
    }

    /** The members of the instance's host base object have changed: subscribes its member_Event handlers afresh. */
    rebind(instance) {
      var x = fromHost(instance);
      if (x instanceof Instance) O.rebind(this, x);
    }

    /**
     * Runs a handler procedure for an event that a host object raised, as a thread of its own.
     * When the event is no part of a named run, a host that has handle(info, start) starts it:
     * info = { event, procedure, script, runtime }, and start(limits), with limits as for call(),
     * runs the handler and gives its promise, which handle returns or one that follows from it.
     */
    _handle(me, handler, args) {
      var proc = O.handlerProc(me, handler);
      var locals;
      try {
        locals = bindDynamic(proc, args.map(fromHost), null);
        if (proc.meSlot >= 0) locals[proc.meSlot] = me;
      } catch (e) {
        if (e instanceof B.RuntimeError && e.script === undefined) {
          e.script = proc.script;
          e.line = proc.line;
        }
        return Promise.reject(e);
      }
      var self = this;
      function start(limits) {
        return self._start(proc, locals, false, limits).then(function (outcome) {
          return outcome === STOPPED ? undefined : outcome;
        });
      }
      var named = this._current !== null && this._current.out.run !== undefined;
      if (named || typeof this.host.handle !== 'function') return start();
      var info = { event: handler.name, procedure: proc.title, script: proc.script, runtime: this };
      try {
        return Promise.resolve(H.callHost(this.host.handle, this.host, [info, start]));
      } catch (e) {
        return Promise.reject(e);
      }
    }

    /* ---- Used by the compiler and the virtual machine ---- */

    /** Records a warning once, and tells the host. */
    _warn(warning) {
      var key = warning.script + ':' + warning.line + ':' + warning.message;
      if (this._warned.has(key)) return;
      this._warned.add(key);
      this.warnings.push(warning);
      if (typeof this.host.warn === 'function') {
        try {
          this.host.warn(warning);
        } catch (e) {
          /* a warning must not stop the program */
        }
      }
    }

    /** The host type of that name (options types and resolveType), or null. */
    _hostType(name) {
      var key = String(name).toLowerCase();
      var type = this._types.get(key);
      if (type) return type;
      if (this.resolveType === null) return null;
      var test = H.callHost(this.resolveType, undefined, [name]);
      if (typeof test !== 'function') return null;
      type = new K.HostType(name, test);
      this._types.set(key, type);
      return type;
    }

    /** The default base class of a Page or Control block (option designers), or null. */
    _designerBase(kind) {
      return this._designers.get(String(kind).toLowerCase()) || null;
    }

    /** Tells the host that script state may have changed: a thread has finished, failed, or is waiting for a promise. */
    _activity() {
      if (typeof this.host.activity !== 'function') return;
      try {
        this.host.activity();
      } catch (e) {
        /* the host's redraw must not disturb the script */
      }
    }

    /* A script ran End: the host is told once, before the call that ran it settles. */
    _ended(thread) {
      if (typeof this.host.ended !== 'function') return;
      try {
        this.host.ended({ runtime: this, run: thread.out.run, script: thread.saidEnd.script, line: thread.saidEnd.line });
      } catch (e) {
        /* what the host does about it must not change how the script ended */
      }
    }

    /** The host class of that name (options hostClasses and resolveHostClass) as { name, def }, or null. */
    _hostClass(name) {
      var entry = this._hostClasses.get(String(name).toLowerCase());
      if (entry) return entry;
      if (this.resolveHostClass === null) return null;
      var def = H.callHost(this.resolveHostClass, undefined, [name]);
      return def !== null && typeof def === 'object' ? { name: name, def: def } : null;
    }

    _hasGlobal(name) {
      if (this._globals.has(String(name).toLowerCase())) return true;
      return this.resolveGlobal !== null && this.resolveGlobal(name) !== B.noSuchMember;
    }

    _global(name) {
      var entry = this._globals.get(name.toLowerCase());
      if (entry) return entry.value;
      if (this.resolveGlobal !== null) {
        var value = H.callHost(this.resolveGlobal, undefined, [name]);
        if (value !== B.noSuchMember) return value;
      }
      throw err(424, name);
    }

    _procedure(name) {
      var symbol = this._publics.get(String(name).toLowerCase());
      return symbol && symbol.kind === 'proc' ? symbol.proc : null;
    }

    /**
     * Where a run or a call that starts now prints. One named as the run it starts within is part
     * of that run, and shares its line.
     */
    _printerFor(limits) {
      var within = this._current !== null ? this._current.out : this._out;
      if (limits && limits.run !== undefined && limits.run !== within.run) return printer(limits.run);
      return within;
    }

    /** Where the code that is executing prints. */
    _printing() {
      return this._current !== null ? this._current.out : this._out;
    }

    _printItem(value) {
      this._printing().line += value === Null ? 'Null' : B.toStr(value);
    }

    _printEnd(out) {
      var to = out || this._printing();
      var line = to.line;
      to.line = '';
      if (typeof this.host.print !== 'function') return;
      H.callHost(this.host.print, this.host, to.run === undefined ? [line] : [line, to.run]);
    }

    /** Ends a print line that was left open, once nothing is running any more. */
    _flush(out) {
      if (out.threads === 0 && out.runs === 0 && out.line !== '') this._printEnd(out);
    }

    /** Prints a whole line (MsgBox without a host dialog). */
    printLine(text) {
      this._printing().line += text;
      this._printEnd();
    }

    /*
     * A run the host starts with run, create, adopt or invoke goes through runtime.observer, if
     * one is set: observer({ call }, limits, start), where start(more) begins it with those limits
     * added. link.js sets it, so that a debugger's front end hears of the run. What the host calls
     * while a script is executing belongs to that script's run.
     */
    _observed(call, limits, start) {
      var with_ = function (more) { return start(Object.assign({}, limits, more)); };
      if (this.observer === null || (limits && limits.observed)) return start(limits);
      var parent = this._current;
      if (parent !== null && parent.out.run !== undefined) return with_({ run: parent.out.run });
      return this.observer({ call: call }, limits, with_);
    }

    _start(proc, locals, raw, limits, out) {
      var thread = new Thread();
      var parent = this._current;
      thread.out = out || this._printerFor(limits);
      thread.out.threads++;
      var signals = parent !== null && parent.signals !== null ? parent.signals.slice() : [];
      if (limits && limits.signal) signals.push(limits.signal);
      thread.raw = raw === true;
      thread.maxSteps = limits && limits.maxSteps !== undefined ? limits.maxSteps : this.maxSteps;
      thread.maxMs = limits && limits.maxMs !== undefined ? limits.maxMs : this.maxMs;
      thread.deadline = thread.maxMs === Infinity ? Infinity : now() + thread.maxMs;
      if (this.debugger !== null && this.debugger.paused) this._freeze(thread);
      thread.frames.push(new Frame(proc, locals, 0));
      this._threads.add(thread);
      var promise = new Promise(function (resolve, reject) {
        thread.resolve = resolve;
        thread.reject = reject;
      });
      if (signals.length) this._watchSignals(thread, signals);
      this._pump(thread);
      return promise;
    }

    /** Stops the thread when one of the signals is aborted, at once if one is already. */
    _watchSignals(thread, signals) {
      var self = this;
      thread.signals = signals;
      thread.onAbort = function () { self._abort(thread); };
      signals.forEach(function (signal) {
        if (signal.aborted) thread.aborted = true;
        else signal.addEventListener('abort', thread.onAbort);
      });
    }

    /*
     * While a debugger holds a thread no limit of time runs, for any thread: another may be
     * waiting for the held one, and would fail while a person looks at it.
     */
    _freeze(thread) {
      if (thread.deadline === Infinity) return;
      thread.left = thread.deadline - now();
      thread.deadline = Infinity;
      if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
    }

    _stopClock() {
      var self = this;
      this._threads.forEach(function (thread) { self._freeze(thread); });
    }

    _startClock() {
      var self = this;
      this._threads.forEach(function (thread) {
        if (thread.left === null) return;
        thread.deadline = now() + thread.left;
        thread.left = null;
        self._arm(thread);
      });
    }

    _abort(thread) {
      thread.aborted = true;
      if (!thread.running) this._finish(thread, ABORTED);
    }

    /** Runs slices of a thread until it finishes or has to wait; then arranges to be called again. */
    _pump(thread) {
      var self = this;
      if (thread.finished) return;
      if (thread.aborted) {
        this._finish(thread, ABORTED);
        return;
      }
      if (thread.failing) {
        this._finish(thread, FAILED);
        return;
      }
      if (thread.pendingError === null && now() >= thread.deadline) thread.pendingError = timeLimit(thread);
      thread.running = true;
      var status;
      var outer = this._current;
      this._current = thread;
      try {
        status = execute(this, thread);
      } catch (e) {
        thread.error = e;
        status = FAILED;
      }
      this._current = outer;
      thread.running = false;
      if (thread.aborted && (status === YIELD || status === AWAIT)) status = ABORTED;
      if (status === PAUSE) {
        this.debugger._hold(thread);
      } else if (status === YIELD) {
        later(function () { self._pump(thread); });
      } else if (status === AWAIT) {
        var awaited = thread.awaiting;
        thread.awaiting = null;
        this._activity();
        thread.waiting = true;
        this._arm(thread);
        awaited.then(function (value) {
          if (thread.finished) return;
          thread.waiting = false;
          if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
          try {
            if (!thread.discard) thread.stack[thread.sp++] = fromHost(value);
          } catch (e) {
            thread.pendingError = e;
          }
          self._pump(thread);
        }, function (reason) {
          if (thread.finished) return;
          thread.waiting = false;
          if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
          thread.pendingError = H.hostError(reason);
          self._pump(thread);
        });
      } else {
        this._finish(thread, status);
      }
    }

    /**
     * Sets the timer that ends a wait at the thread's limit of time: when it waits for the host,
     * has a limit, and is not waiting for an answer of the gate. What the host was asked for is
     * then no longer waited for.
     */
    _arm(thread) {
      var self = this;
      if (thread.finished || !thread.waiting || thread.timer !== null || thread.asking > 0 || thread.deadline === Infinity) return;
      thread.timer = setTimeout(function () {
        thread.timer = null;
        if (thread.finished || !thread.waiting) return;
        if (thread.asking > 0) return;
        thread.error = locate(thread, timeLimit(thread));
        self._finish(thread, FAILED);
      }, Math.max(0, thread.deadline - now()));
    }

    _finish(thread, status) {
      if (thread.finished) return;
      thread.finished = true;
      if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
      this._threads.delete(thread);
      thread.out.threads--;
      if (thread.signals !== null) {
        thread.signals.forEach(function (signal) { signal.removeEventListener('abort', thread.onAbort); });
      }
      if (this.debugger !== null) this.debugger._gone(thread);
      if (status === ENDED) {
        /* End stops the whole program: everything else in flight ends normally too. */
        var self = this;
        Array.from(this._threads).forEach(function (other) {
          other.aborted = true;
          if (!other.running) self._finish(other, ENDED);
          else other.ended = true;
        });
      }
      var flushError = null;
      try {
        this._flush(thread.out);
      } catch (e) {
        flushError = e;
      }
      var result;
      if (status === DONE) {
        try {
          result = thread.raw ? thread.result : H.toHost(thread.result);
        } catch (e) {
          thread.error = locate(thread, e);
          status = FAILED;
        }
      }
      this._activity();
      if (thread.saidEnd !== null) this._ended(thread);
      if (status === FAILED) thread.reject(thread.error);
      else if (flushError) thread.reject(flushError);
      else if (status === DONE) thread.resolve(result);
      else if (status === ENDED || thread.ended) thread.resolve(STOPPED);
      else thread.reject(new B.AbortError());
    }
  }

  /* ---- Debugger ------------------------------------------------------- */

  /** The most entries of an array or a collection that are listed, and characters of a text that are shown. */
  var LISTED = 200;
  var SHOWN = 200;

  /**
   * Holds threads at breakpoints, after steps and on errors nobody handles, and tells what they
   * hold. Made by runtime.debug(); a Runtime without one runs as it always did.
   *
   *   var debug = runtime.debug({ pause: function (at) {...}, resume: function () {...}, pauseOnError: true });
   *   debug.breakpoints('Main.bas', [3, 7])     the lines to stop at; gives the lines that will be used
   *   debug.pause()                             stop at the next statement
   *   debug.resume() / stepInto() / stepOver() / stepOut()
   *
   * options.pause is called with a Pause while a thread is held; it stays held until one of the
   * methods above is called, or runtime.abort(). While a thread is held no thread's maxMs runs.
   * A thread that is held because of an error fails with it when it goes on, however it goes on.
   * Without options.pause nobody could let a held thread go on, so each goes on at once.
   *
   * With one thread held at a time, options.pause is called for the one held first, and for the
   * next when that one goes on. With options.each it is called for every thread as it is held, and
   * the host lets each go on through its Pause. options.resume is given the Pause that is over.
   *
   * A Pause is { reason: 'breakpoint'|'step'|'pause'|'stop' (a Stop statement)|'error', run, script, line, stack: [{ procedure,
   * script, line }], error }, innermost first; run is what call() or run() was given. It has
   *   resume() / stepInto() / stepOver() / stepOut()   for its own thread; nothing once that went on
   *   variables(frame)      [{ scope: 'Locals'|'Me'|'Module', items: [variable] }] of stack[frame]
   *   lookup(frame, name)   the variable that name stands for there, or null
   *   expand(ref)           the parts of a variable that has one
   * where a variable is { name, value: its description as text, type, ref: a number or null }.
   * Looking runs no script code and calls no property of the host.
   */
  class Debugger {
    constructor(rt, options) {
      var o = options || {};
      this.runtime = rt;
      this.onPause = typeof o.pause === 'function' ? o.pause : function (at) { at.resume(); };
      this.onResume = typeof o.resume === 'function' ? o.resume : function () {};
      this.pauseOnError = o.pauseOnError !== false;
      this.each = o.each === true;
      this._points = new Map();        // script -> Set of lines
      this._count = 0;
      this._wanted = false;            // pause at the next statement
      this._pausing = new Set();       // the runs to be held at their next statement
      this._stepping = new Set();      // the threads with a step under way
      this._held = [];                 // the threads that are paused, the one held first first
      this._refs = [];                 // where _describe puts the parts of what it describes
    }

    /** The lines of a script that the program can be held on (statements, and the ends of procedures), in order. The script must be linked. */
    lines(script) {
      var found = new Set();
      this.runtime._units.forEach(function (unit) {
        if (unit.name !== script) return;
        (unit.code || []).forEach(function (proc) {
          for (var i = 0; i < proc.ops.length; i++) if (proc.ops[i] === OP.STMT || proc.ops[i] === OP.ENDLINE) found.add(proc.lines[i]);
        });
      });
      return Array.from(found).sort(function (a, b) { return a - b; });
    }

    /**
     * Sets the breakpoints of one script, in place of those it had. A line on which nothing starts
     * moves to the next one on which something does.
     * @returns the lines in use, for each line asked for; null for one that nothing follows
     */
    breakpoints(script, lines) {
      var all = this.lines(script);
      var used = (lines || []).map(function (line) {
        if (!all.length) return line;          // not linked yet: taken as written
        var at = all.find(function (l) { return l >= line; });
        return at === undefined ? null : at;
      });
      var set = new Set(used.filter(function (l) { return l !== null; }));
      if (set.size) this._points.set(script, set);
      else this._points.delete(script);
      this._count = this._points.size;
      return used;
    }

    /** Holds whatever runs next; with a run, only that one, and nothing if it is not in flight. */
    pause(run) {
      if (run === undefined) this._wanted = true;
      else if (Array.from(this.runtime._threads).some(function (t) { return t.out.run === run; })) this._pausing.add(run);
    }

    /* These four act on the thread held first; a Pause has the same four for its own. */
    resume() {
      this._go(this._held[0], null);
    }

    stepInto() {
      this._go(this._held[0], 'into');
    }

    stepOver() {
      this._go(this._held[0], 'over');
    }

    stepOut() {
      this._go(this._held[0], 'out');
    }

    get paused() {
      return this._held.length > 0;
    }

    _go(thread, kind) {
      var index = this._held.indexOf(thread);
      if (index < 0) return;
      this._held.splice(index, 1);
      this._unstep(thread);
      if (kind !== null && !thread.failing) {
        var frame = thread.frames[thread.frames.length - 1];
        thread.step = { kind: kind, depth: thread.frames.length, frame: frame, line: frame.dbgLine, pc: frame.dbgPc };
        this._stepping.add(thread);
      }
      if (this._held.length === 0) this.runtime._startClock();
      var rt = this.runtime;
      later(function () { rt._pump(thread); });
      this._over(thread);
      var self = this;
      if (!this.each && index === 0 && this._held.length) later(function () { self._show(self._held[0]); });
    }

    /** A held thread is held no longer: tells the host, if it was told of the pause. */
    _over(thread) {
      var at = thread.at;
      thread.at = null;
      if (at !== null) this.onResume(at);
    }

    _unstep(thread) {
      thread.step = null;
      this._stepping.delete(thread);
    }

    _watching() {
      return this._count > 0 || this._wanted || this._pausing.size > 0 || this._stepping.size > 0;
    }

    /** Called before a statement runs; true holds the thread there. */
    _statement(thread, frame) {
      var proc = frame.proc;
      if (proc.hidden) return false;
      var pc = frame.pc - 1;
      /* The statement a held thread was stopped before, coming round again as it goes on. */
      if (thread.skip === frame && thread.skipPc === pc) {
        thread.skip = null;
        thread.heldAt = pc;
        return false;
      }
      var line = proc.lines[pc];
      /* A line is arrived at when it was not the one before, or the program went back: a loop on one line. */
      var arrived = frame.dbgLine !== line || pc <= frame.dbgPc;
      frame.dbgLine = line;
      frame.dbgPc = pc;
      var reason = null;
      var step = thread.step;
      var points = this._points.get(proc.script);
      var asked = this._pausing.has(thread.out.run);
      if (this._wanted || asked) reason = 'pause';
      else if (arrived && points && points.has(line)) reason = 'breakpoint';
      else if (step !== null) {
        var depth = thread.frames.length;
        var moved = frame !== step.frame || line !== step.line || pc <= step.pc;
        if (step.kind === 'into' ? moved : step.kind === 'over' ? depth < step.depth || (depth === step.depth && moved) : depth < step.depth) reason = 'step';
        /* Still on the way: remember how far, so that coming back to the line counts. */
        else if (frame === step.frame) step.pc = pc;
      }
      if (reason === null) return false;
      /* One pause answers both askings: the one for this run, and the one for whatever runs next. */
      if (asked) this._pausing.delete(thread.out.run);
      this._wanted = false;
      this._unstep(thread);
      thread.reason = reason;
      thread.skip = frame;
      thread.skipPc = pc;
      return true;
    }

    /** A Stop statement was reached; true holds the thread after it. */
    _stop(thread, frame) {
      var proc = frame.proc;
      var at = frame.pc - 2;          // the statement: its STMT comes right before STOP
      var held = thread.heldAt;
      thread.heldAt = null;
      /* A breakpoint or a step held it on this very statement a moment ago. */
      if (proc.hidden || held === at) return false;
      frame.dbgLine = proc.lines[at];
      frame.dbgPc = at;
      this._unstep(thread);
      thread.reason = 'stop';
      return true;
    }

    _hold(thread) {
      if (thread.failing) thread.reason = 'error';
      this._held.push(thread);
      if (this._held.length === 1) this.runtime._stopClock();
      if (this.each || this._held.length === 1) this._show(thread);
    }

    /** A thread that ended, or was stopped. */
    _gone(thread) {
      this._unstep(thread);
      if (thread.out.threads === 0) this._pausing.delete(thread.out.run);
      var index = this._held.indexOf(thread);
      if (index < 0) return;
      this._held.splice(index, 1);
      if (this._held.length === 0) this.runtime._startClock();
      this._over(thread);
      if (!this.each && index === 0 && this._held.length) this._show(this._held[0]);
    }

    _show(thread) {
      var self = this;
      /* It may have gone on, or been stopped, since this was arranged. */
      if (!thread || thread.at !== null || this._held.indexOf(thread) < 0) return;
      var refs = [];
      var frames = thread.frames.filter(function (f) { return !f.proc.hidden; }).reverse();
      var top = thread.frames[thread.frames.length - 1];
      var stack = frames.map(function (f) {
        /* The frame that was stopped before a statement stands on it; the others, and a failed one, are past the instruction. */
        var at = f === top && !thread.failing && thread.reason !== 'stop' ? f.pc : Math.max(f.pc - 1, 0);
        return { procedure: f.proc.title, script: f.proc.script, line: f.proc.lines[at] };
      });
      var at = stack[0] || { script: undefined, line: undefined };
      var pause = thread.at = {
        reason: thread.reason,
        run: thread.out.run,
        script: at.script,
        line: at.line,
        stack: stack,
        error: thread.failing ? thread.error : null,
        resume: function () { if (thread.at === pause) self._go(thread, null); },
        stepInto: function () { if (thread.at === pause) self._go(thread, 'into'); },
        stepOver: function () { if (thread.at === pause) self._go(thread, 'over'); },
        stepOut: function () { if (thread.at === pause) self._go(thread, 'out'); },
        variables: function (frame) {
          self._refs = refs;
          return self._variables(frames[frame || 0]);
        },
        lookup: function (frame, name) {
          var key = String(name).toLowerCase();
          var groups = pause.variables(frame);
          for (var i = 0; i < groups.length; i++) {
            var found = groups[i].items.find(function (v) { return v.name.toLowerCase() === key; });
            if (found) return found;
          }
          return null;
        },
        expand: function (ref) {
          self._refs = refs;
          return refs[ref] ? refs[ref]() : [];
        }
      };
      this.onPause(pause);
    }

    _variables(frame) {
      if (!frame) return [];
      var self = this;
      var proc = frame.proc;
      var groups = [];
      var locals = proc.names.map(function (n) {
        var value = n.slot !== undefined ? frame.locals[n.slot] : n.statics !== undefined ? proc.statics[n.statics] : n.value;
        if (value instanceof Ref) value = value.a[value.i];
        return self._describe(n.name, value);
      });
      if (locals.length) groups.push({ scope: 'Locals', items: locals });
      var me = proc.meSlot >= 0 ? frame.locals[proc.meSlot] : null;
      if (me instanceof Instance) groups.push({ scope: 'Me', items: this._fields(me) });
      var unit = this.runtime._units.find(function (u) { return u.name === proc.script; });
      if (unit) {
        var shared = [];
        unit.symbols.forEach(function (symbol, key) {
          if (symbol.kind === 'var' && symbol.storage === 'module') shared.push(self._describe(symbol.name || (symbol.node && symbol.node.name) || key, symbol.arr[symbol.idx]));
        });
        if (shared.length) groups.push({ scope: 'Module', items: shared });
      }
      return groups;
    }

    _fields(instance) {
      var self = this;
      var list = [];
      instance.cls.members.forEach(function (member) {
        if (member.kind === 'field') list.push(self._describe(member.name, instance.f[member.symbol.slot]));
      });
      return list;
    }

    /** One value as { name, value, type, ref }. */
    _describe(name, value) {
      var self = this;
      function made(text, type, parts) {
        var ref = null;
        if (parts) ref = self._refs.push(parts) - 1;
        return { name: String(name), value: text, type: type, ref: ref };
      }
      function quoted(text) {
        return '"' + (text.length > SHOWN ? text.slice(0, SHOWN) + '…' : text).replace(/"/g, '""') + '"';
      }
      if (value === undefined) return made('Empty', 'Empty');
      if (value === null) return made('Nothing', 'Object');
      if (value === Null) return made('Null', 'Null');
      if (value === Missing) return made('(missing)', 'Missing');
      if (typeof value === 'string') return made(quoted(value), 'String');
      if (typeof value === 'number') return made(B.toStr(value), 'Number');
      if (typeof value === 'boolean') return made(value ? 'True' : 'False', 'Boolean');
      if (value instanceof B.DateValue) return made('#' + B.toStr(value) + '#', 'Date');
      if (value instanceof BArray) {
        if (!value.allocated) return made('(not allocated)', 'Array');
        var bounds = value.lb.map(function (low, i) { return low + ' To ' + value.ub[i]; }).join(', ');
        return made('(' + bounds + ')', 'Array', function () {
          return value.data.slice(0, LISTED).map(function (element, at) {
            /* Elements are stored first index fastest. */
            var rest = at;
            var indexes = value.lb.map(function (low, i) {
              var size = value.ub[i] - low + 1;
              var index = low + rest % size;
              rest = Math.floor(rest / size);
              return index;
            });
            return self._describe('(' + indexes.join(', ') + ')', element);
          });
        });
      }
      if (value instanceof Instance) return made(value.cls.name, value.cls.name, function () { return self._fields(value); });
      if (value instanceof B.Collection) {
        return made('Collection (' + value.items.length + ')', 'Collection', function () {
          return value.items.slice(0, LISTED).map(function (item, at) { return self._describe('(' + (at + 1) + ')', item); });
        });
      }
      if (value instanceof B.Dictionary) {
        return made('Dictionary (' + value.map.size + ')', 'Dictionary', function () {
          return Array.from(value.map.values()).slice(0, LISTED).map(function (entry) { return self._describe(self._describe('', entry.key).value, entry.value); });
        });
      }
      if (typeof value === 'object') {
        /*
         * An object of the host: only what is plainly stored in it, so that looking calls nothing of its own.
         * A Proxy cannot be told from another object, and is asked for its keys by its own functions; one
         * that throws is shown with nothing inside.
         */
        var stored = [];
        try {
          Object.keys(value).forEach(function (key) {
            var property = Object.getOwnPropertyDescriptor(value, key);
            if (!property || !('value' in property)) return;
            if (typeof property.value === 'function' || key.charAt(0) === '_') return;
            stored.push({ key: key, value: property.value });
          });
        } catch (error) {
          stored = [];
        }
        return made('(host object)', 'Object', stored.length ? function () {
          return stored.slice(0, LISTED).map(function (entry) { return self._describe(entry.key, fromHost(entry.value)); });
        } : null);
      }
      return made('(' + typeof value + ')', 'Variant');
    }
  }

  /** A debugger for this Runtime; see the class Debugger for what it can do. A Runtime has one at a time. */
  Runtime.prototype.debug = function (options) {
    this.debugger = new Debugger(this, options);
    return this.debugger;
  };

  B.Debugger = Debugger;
  B.Runtime = Runtime;
})(typeof globalThis !== 'undefined' ? globalThis : this);
