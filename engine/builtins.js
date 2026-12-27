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
