/* BasicScript 0.1.3: the forms runtime of the repository, joined into one file by bin/docs.js. */
/*
 * BasicScript forms: what a control is.
 *
 * Everything on a form is a control: a button, a panel that holds other controls, the form
 * itself. This file is the model only. It draws nothing and needs no screen, so forms can be
 * built and driven under Node; forms/palette.js holds the control types BasicScript comes
 * with, and forms/forms.js connects them to a Runtime.
 *
 * The files of forms/ are plain scripts, as the engine's are. They are loaded after the
 * engine and add to BasicScript.forms; under Node, forms.js at the root loads them.
 *
 *   Control      what every control has: Name, Visible, ToolTip, Cell, Click, GotFocus ...
 *   Container    a Control that holds others: Controls, Add, Remove, Find, Validate
 *   Input        a Control the user enters something into: Value, Error, Validate, Change ...
 *
 * A control type is described as data (properties, methods, events), and given to a
 * ControlRegistry:
 *
 *   {
 *     name: 'Button',
 *     extends: 'Control',                    // a control type, or an interface that is a Control
 *     properties: { Caption: { type: 'String', default: '' },
 *                   Style:   { type: 'String', default: 'primary', choices: ['primary', 'secondary'] },
 *                   Count:   { type: 'Long', readOnly: true, get: function (control) { ... } } },
 *     methods:    { Press: { params: [], call: function () { this.fire('Click'); } } },
 *                 // automatable: true on a method with no parameters and no result says that it is
 *                 // meant to be called from outside, as the word Automatable says of a Sub of a script
 *     events:     { Click: [] },
 *     init:       function (control) { ... },          // after creation, before properties are applied
 *     scope:      true,                                // a container whose inner controls are its own members
 *     holds:      ['TableColumn'],                     // an Input that holds child controls, of these types only
 *     place:      { measures: ['Cell', 'X'], check: function (container, child) { ... } },
 *                                                      // a container that uses its children's place; see forms/palette.js
 *     designer:   { group: 'Buttons', icon: '...', defaultEvent: 'Click', defaultProperty: 'Caption',
 *                   contains: ['Column'], placedIn: ['Row'], atMost: 2, prefix: 'btn' }   // all optional; see ControlRegistry.describe
 *   }
 *
 * A property may also give  group  and  editor  for a designer's list of properties.
 *
 * An interface is described the same way, without an implementation:
 *
 *   {
 *     name: 'Page',
 *     extends: 'Container',                                 // optional
 *     methods:    { Show: [],                               // list of parameters, or
 *                   Find: { params: ['name As String'], returns: 'Control' } },
 *     properties: { Title: { type: 'String' } },            // or just 'String'
 *     events:     { Load: [] }
 *   }
 *
 * A parameter is 'name', 'name As Type', 'Optional name As Type', or { name, type, optional }.
 *
 * The controls on a form are members of the form, however deeply they are nested:
 * form.btnSave. Names are therefore unique per form, and ignore case.
 *
 * A container type marked "scope" starts a naming scope of its own, as a form does: the
 * controls inside it are members of it (form.addrHome.txtStreet), not of the form, so two
 * of them can sit on one form. Controls made of other controls are built on this.
 *
 * This is the model of WebStarter's controls (core/controls.js, core/interfaces.js,
 * core/place.js there), without WebStarter.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var F = B.forms = B.forms || {};

  /* ---- Errors --------------------------------------------------------- */

  /** Every error the forms raise themselves carries a stable code (E_...). */
  class FormsError extends Error {
    constructor(code, message, details) {
      super(message);
      this.name = 'FormsError';
      this.code = code;
      if (details !== undefined) this.details = details;
    }
  }

  function fail(code, message, details) {
    throw new FormsError(code, message, details);
  }

  /**
   * Takes an error that cannot be thrown to a caller, such as one from an event handler.
   * A registry hands the errors of its controls to whoever listens for "error"; what
   * nobody listens for is written to the console.
   */
  function report(error, context) {
    if (typeof console !== 'undefined' && console.error) console.error('[BasicScript forms] Error ' + (context || '') + ':', error);
  }

  /* ---- Names ---------------------------------------------------------- */

  var IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]*$/;

  /** Names of controls, types and members follow BASIC identifier rules. */
  function isIdentifier(value) {
    return typeof value === 'string' && IDENTIFIER.test(value);
  }

  /**
   * A map whose keys compare without regard to case, as names do in BASIC.
   * The spelling used when a name was first set is kept for display.
   */
  class NameMap {
    constructor() {
      this._entries = new Map();
    }
    static key(name) {
      return String(name).toLowerCase();
    }
    get size() {
      return this._entries.size;
    }
    has(name) {
      return this._entries.has(NameMap.key(name));
    }
    get(name) {
      var entry = this._entries.get(NameMap.key(name));
      return entry ? entry.value : undefined;
    }
    /** The spelling a name was declared with, or undefined if it is not present. */
    nameOf(name) {
      var entry = this._entries.get(NameMap.key(name));
      return entry ? entry.name : undefined;
    }
    set(name, value) {
      var key = NameMap.key(name);
      var entry = this._entries.get(key);
      if (entry) entry.value = value;
      else this._entries.set(key, { name: String(name), value: value });
      return this;
    }
    delete(name) {
      return this._entries.delete(NameMap.key(name));
    }
    clear() {
      this._entries.clear();
    }
    names() {
      return Array.from(this._entries.values(), function (e) { return e.name; });
    }
    values() {
      return Array.from(this._entries.values(), function (e) { return e.value; });
    }
    entries() {
      return Array.from(this._entries.values(), function (e) { return [e.name, e.value]; });
    }
  }

  var HIDDEN = { constructor: true, prototype: true, __proto__: true };

  /**
   * Finds the actual spelling of a member of an object, ignoring case. An exact match wins
   * over a case-insensitive one. Members that start with an underscore, and JavaScript
   * plumbing such as "constructor", are never found.
   */
  function member(object, name) {
    if (object === null || object === undefined) return undefined;
    name = String(name);
    if (name === '' || name.charAt(0) === '_' || HIDDEN[name]) return undefined;
    var lower = name.toLowerCase();
    var loose;
    var target = Object(object);
    for (var o = target; o && o !== Object.prototype && o !== Function.prototype; o = Object.getPrototypeOf(o)) {
      var keys = Object.getOwnPropertyNames(o);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (key === name) return key;
        if (loose === undefined && key.toLowerCase() === lower && key.charAt(0) !== '_' && !HIDDEN[key]) loose = key;
      }
    }
    return loose;
  }

  /* ---- Events --------------------------------------------------------- */

  /** A small event emitter: on(event, handler), off(event, handler), emit(event, ...). */
  class Emitter {
    /** Subscribes; returns a function that unsubscribes. Event names ignore case. */
    on(event, handler) {
      if (typeof handler !== 'function') fail('E_ARGUMENT', 'on("' + event + '"): handler must be a function');
      if (!this._handlers) this._handlers = new Map();
      var key = String(event).toLowerCase();
      if (!this._handlers.has(key)) this._handlers.set(key, []);
      this._handlers.get(key).push(handler);
      var self = this;
      return function () { self.off(event, handler); };
    }
    off(event, handler) {
      var list = this._handlers && this._handlers.get(String(event).toLowerCase());
      if (!list) return;
      var i = list.indexOf(handler);
      if (i >= 0) list.splice(i, 1);
    }
    /**
     * Calls every handler. A handler that throws, or whose promise rejects, does not
     * stop the others; its error is reported.
     */
    emit(event) {
      this._raise(event, Array.prototype.slice.call(arguments, 1));
    }
    /**
     * Like emit, but returns a promise that resolves when every handler has finished,
     * also those that take time: to true if all went well, to false if one failed.
     */
    emitAndWait(event) {
      return Promise.all(this._raise(event, Array.prototype.slice.call(arguments, 1)))
        .then(function (results) { return results.every(Boolean); });
    }
    /** True if anything handles the event. */
    handles(event) {
      var list = this._handlers && this._handlers.get(String(event).toLowerCase());
      return !!(list && list.length);
    }
    /** Runs the handlers; returns for each whether it went well, as a value or a promise. */
    _raise(event, args) {
      if (!this.handles(event)) return [];
      var self = this;
      var context = this._describeEvent ? this._describeEvent(event) : 'in a "' + event + '" handler';
      return this._handlers.get(String(event).toLowerCase()).slice().map(function (handler) {
        function failed(error) {
          if (typeof self._report === 'function') self._report(error, context);
          else F.report(error, context);
          return false;
        }
        try {
          var result = handler.apply(null, args);
          return result && typeof result.then === 'function' ? result.then(function () { return true; }, failed) : true;
        } catch (error) {
          return failed(error);
        }
      });
    }
  }

  /* ---- Values --------------------------------------------------------- */

  /** Text for display: "" for null and undefined. */
  function text(value) {
    return value === undefined || value === null ? '' : String(value);
  }

  /** A value as it is shown in an error message. */
  function describeValue(value) {
    try {
      var written = JSON.stringify(value);
      return written === undefined ? String(value) : written;
    } catch (error) {
      return String(value);
    }
  }

  function isPlainObject(value) {
    if (value === null || typeof value !== 'object') return false;
    var proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every(function (item, i) { return deepEqual(item, b[i]); });
    }
    if (isPlainObject(a) && isPlainObject(b)) {
      var keys = Object.keys(a);
      return keys.length === Object.keys(b).length &&
        keys.every(function (key) { return Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]); });
    }
    return false;
  }

  /** Rejects definition objects with misspelt or unsupported keys. */
  function checkKeys(what, object, allowed) {
    var unknown = Object.keys(object).filter(function (key) { return allowed.indexOf(key) < 0; });
    if (unknown.length) {
      fail('E_DEFINITION', what + ': unknown key' + (unknown.length > 1 ? 's' : '') + ' ' +
        unknown.map(function (k) { return '"' + k + '"'; }).join(', ') + '. Allowed: ' + allowed.join(', ') + '.');
    }
  }

  /* ---- Numbers and dates as the user writes them ------------------------ */

  function twoDigits(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /** Text as a number: "1,234.5", "$ 12", "-3". Empty text is undefined; what is not a number is NaN. */
  function parseNumber(written) {
    written = String(written).trim();
    if (written === '') return undefined;
    var m = /^(-?)\s*\$?\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]*)?|[0-9]*\.?[0-9]*(?:e[+-]?[0-9]+)?)$/i.exec(written);
    if (!m || !/[0-9]/.test(m[2])) return NaN;
    return Number((m[1] + m[2]).replace(/,/g, ''));
  }

  /** "dmy", "mdy" or "ymd": the order in which the user's computer writes a date. */
  function dateOrder() {
    return new Intl.DateTimeFormat().formatToParts(new Date(2001, 10, 22))
      .filter(function (part) { return /^(day|month|year)$/.test(part.type); })
      .map(function (part) { return part.type.charAt(0); }).join('');
  }

  /** Text as a date: year-month-day, or three numbers in the order of the user's computer, optionally with a time. Empty text is undefined; what is not a date is null. */
  function parseDate(written) {
    written = String(written).trim();
    if (written === '') return undefined;
    var m = /^(\d{1,4})([-\/.])\s?(\d{1,2})\2\s?(\d{1,4})(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(written);
    if (!m) return null;
    var order = m[1].length > 2 ? 'ymd' : dateOrder();
    if (order === 'ymd' && m[1].length <= 2) order = 'mdy';
    var parts = [Number(m[1]), Number(m[3]), Number(m[4])];
    var year = parts[order.indexOf('y')], month = parts[order.indexOf('m')], day = parts[order.indexOf('d')];
    if ([m[1], m[3], m[4]][order.indexOf('y')].length <= 2) year += year < 30 ? 2000 : 1900;
    var date = new Date(2000, 0, 1, Number(m[5] || 0), Number(m[6] || 0), Number(m[7] || 0));
    date.setFullYear(year, month - 1, day);
    if (date.getHours() !== Number(m[5] || 0) || date.getMinutes() !== Number(m[6] || 0)) return null;
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }

  /** A date as 2026-12-14, with T15:30:00 after it if it has a time of day. */
  function isoDate(date) {
    var day = String(date.getFullYear()).padStart(4, '0') + '-' + twoDigits(date.getMonth() + 1) + '-' + twoDigits(date.getDate());
    var seconds = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
    return day + (seconds ? 'T' + twoDigits(date.getHours()) + ':' + twoDigits(date.getMinutes()) + ':' + twoDigits(date.getSeconds()) : '');
  }

  var dateMark = null;

  /** A date as the user's computer writes it, 14/12/2026 or 12/14/2026, with the time after it if it has one. parseDate reads it back. */
  function dateText(date) {
    if (dateMark === null) {
      var mark = new Intl.DateTimeFormat().formatToParts(new Date(2001, 10, 22)).find(function (part) { return part.type === 'literal'; });
      dateMark = mark && /^[-/.]$/.test(mark.value.trim()) ? mark.value.trim() : '/';
    }
    var parts = { y: String(date.getFullYear()).padStart(4, '0'), m: twoDigits(date.getMonth() + 1), d: twoDigits(date.getDate()) };
    var time = /T(.*)$/.exec(isoDate(date));
    return dateOrder().split('').map(function (part) { return parts[part]; }).join(dateMark) + (time ? ' ' + time[1].replace(/:00$/, '') : '');
  }

  /** What is wrong with a number or a date that has to lie between two others ("" for no limit), or "". */
  function outOfRange(value, min, max) {
    function written(limit) {
      return limit instanceof Date ? dateText(limit) : String(limit);
    }
    var low = min !== '' && value < min, high = max !== '' && value > max;
    if (!low && !high) return '';
    if (min !== '' && max !== '') return 'This must be from ' + written(min) + ' to ' + written(max) + '.';
    return low ? 'This must be ' + written(min) + (min instanceof Date ? ' or later.' : ' or more.')
      : 'This must be ' + written(max) + (max instanceof Date ? ' or earlier.' : ' or less.');
  }

  /** A control type's property for such a limit, of a kind "Number" or "Date"; "" when there is none. */
  function limitProperty(name, kindOf, description) {
    return {
      type: 'Variant', default: '', group: 'Input', description: description,
      set: function (control, value) {
        var limit = value === null || value === undefined ? '' : value;
        if (typeof limit === 'string') {
          var kind = kindOf(control);
          limit = limit.trim();
          if (limit !== '') limit = kind === 'Date' || (kind === '' && parseDate(limit)) ? parseDate(limit) : parseNumber(limit);
        }
        if (limit !== '' && !(limit instanceof Date) && !(typeof limit === 'number' && isFinite(limit))) {
          fail('E_VALUE', control.Name + '.' + name + ' must be a number or a date (got ' + describeValue(value) + ').');
        }
        control._values[name] = limit;
      }
    };
  }

  /* ---- Interfaces ------------------------------------------------------- */

  var PARAMETER = /^\s*(Optional\s+|ParamArray\s+)?([A-Za-z][A-Za-z0-9_]*)(?:\s+As\s+([A-Za-z][A-Za-z0-9_.]*))?\s*$/i;

  function parseParameter(spec, where) {
    var parameter;
    if (typeof spec === 'string') {
      var match = PARAMETER.exec(spec);
      if (!match) fail('E_INTERFACE', where + ': cannot read parameter "' + spec + '". Use "name", "name As Type", "Optional name As Type" or "ParamArray name".');
      parameter = { name: match[2], type: match[3] || 'Variant', optional: !!match[1] };
      if (/^ParamArray/i.test(match[1] || '')) parameter.list = true;   // takes any number of values
    } else if (isPlainObject(spec) && isIdentifier(spec.name)) {
      parameter = { name: spec.name, type: spec.type || 'Variant', optional: !!spec.optional };
    } else {
      fail('E_INTERFACE', where + ': a parameter must be a string or { name, type, optional }.');
    }
    return Object.freeze(parameter);
  }

  function parseParameters(list, where) {
    if (list === undefined || list === null) list = [];
    if (!Array.isArray(list)) fail('E_INTERFACE', where + ': parameters must be a list.');
    var seen = new NameMap();
    var optionalSeen = false;
    return Object.freeze(list.map(function (spec) {
      var parameter = parseParameter(spec, where);
      if (seen.has(parameter.name)) fail('E_INTERFACE', where + ': parameter "' + parameter.name + '" is listed twice.');
      seen.set(parameter.name, true);
      if (optionalSeen && !parameter.optional) fail('E_INTERFACE', where + ': required parameter "' + parameter.name + '" follows an optional one.');
      optionalSeen = optionalSeen || parameter.optional;
      return parameter;
    }));
  }

  function formatParameters(params) {
    return '(' + params.map(function (p) {
      return (p.list ? 'ParamArray ' : (p.optional ? 'Optional ' : '')) + p.name + (p.type !== 'Variant' ? ' As ' + p.type : '');
    }).join(', ') + ')';
  }

  /** Human-readable signature of a member, in BASIC style. */
  function signature(described) {
    if (described.kind === 'method') return described.name + formatParameters(described.params) + (described.returns ? ' As ' + described.returns : '');
    if (described.kind === 'event') return 'Event ' + described.name + formatParameters(described.params);
    return described.name + ' As ' + described.type + (described.readOnly ? ' (read-only)' : '');
  }

  function section(def, key, where) {
    var value = def[key];
    if (value === undefined || value === null) return {};
    if (!isPlainObject(value)) fail('E_INTERFACE', where + ': "' + key + '" must be an object of name: description pairs.');
    return value;
  }

  /** The interfaces that are known: what a control type, or anything based on one, has. */
  class InterfaceRegistry {
    constructor() {
      this._interfaces = new NameMap();
    }

    /** Validates and stores an interface description; returns the normalised, frozen form. */
    define(def) {
      if (!isPlainObject(def)) fail('E_INTERFACE', 'An interface definition must be an object.');
      var where = 'Interface "' + def.name + '"';
      if (!isIdentifier(def.name)) fail('E_INTERFACE', 'An interface needs a name that is a valid identifier (got ' + JSON.stringify(def.name) + ').');
      checkKeys(where, def, ['name', 'extends', 'description', 'methods', 'properties', 'events']);
      if (this._interfaces.has(def.name)) fail('E_DUPLICATE', where + ' is already defined.');

      var base = null;
      if (def.extends !== undefined && def.extends !== null) {
        base = this._interfaces.get(def.extends);
        if (!base) fail('E_INTERFACE', where + ' extends "' + def.extends + '", which is not defined (define the base interface first).');
      }

      var taken = new NameMap();
      if (base) this.members(base.name).forEach(function (m) { taken.set(m.name, base.name); });

      function claim(name, kind) {
        if (!isIdentifier(name)) fail('E_INTERFACE', where + ': ' + kind + ' name "' + name + '" is not a valid identifier.');
        if (taken.has(name)) {
          var owner = taken.get(name);
          fail('E_INTERFACE', where + ': member "' + name + '" is declared more than once' + (owner !== def.name ? ' (already in "' + owner + '")' : '') + '. Member names ignore case.');
        }
        taken.set(name, def.name);
      }

      var methodDefs = section(def, 'methods', where);
      var methods = Object.keys(methodDefs).map(function (name) {
        claim(name, 'method');
        var spec = methodDefs[name];
        var at = where + ', method "' + name + '"';
        if (Array.isArray(spec) || spec === null || spec === undefined) spec = { params: spec || [] };
        if (!isPlainObject(spec)) fail('E_INTERFACE', at + ': describe a method as a parameter list or { params, returns, async }.');
        checkKeys(at, spec, ['params', 'returns', 'async', 'description', 'automatable']);
        var params = parseParameters(spec.params, at);
        if (spec.automatable && (params.length || spec.returns)) fail('E_INTERFACE', at + ': a method marked automatable takes no parameters and gives nothing back.');
        return Object.freeze({
          kind: 'method', name: name, params: params,
          returns: spec.returns || null, async: !!spec.async, description: spec.description || '', automatable: !!spec.automatable
        });
      });

      var propertyDefs = section(def, 'properties', where);
      var properties = Object.keys(propertyDefs).map(function (name) {
        claim(name, 'property');
        var spec = propertyDefs[name];
        var at = where + ', property "' + name + '"';
        if (typeof spec === 'string') spec = { type: spec };
        if (spec === true || spec === null || spec === undefined) spec = {};
        if (!isPlainObject(spec)) fail('E_INTERFACE', at + ': describe a property as a type name or { type, readOnly }.');
        checkKeys(at, spec, ['type', 'readOnly', 'description']);
        return Object.freeze({
          kind: 'property', name: name, type: spec.type || 'Variant',
          readOnly: !!spec.readOnly, description: spec.description || ''
        });
      });

      var eventDefs = section(def, 'events', where);
      var events = Object.keys(eventDefs).map(function (name) {
        claim(name, 'event');
        var spec = eventDefs[name];
        var at = where + ', event "' + name + '"';
        if (Array.isArray(spec) || spec === null || spec === undefined) spec = { params: spec || [] };
        if (!isPlainObject(spec)) fail('E_INTERFACE', at + ': describe an event as a parameter list or { params }.');
        checkKeys(at, spec, ['params', 'description']);
        return Object.freeze({ kind: 'event', name: name, params: parseParameters(spec.params, at), description: spec.description || '' });
      });

      var iface = Object.freeze({
        name: def.name,
        extends: base ? base.name : null,
        description: def.description || '',
        methods: Object.freeze(methods),
        properties: Object.freeze(properties),
        events: Object.freeze(events)
      });
      this._interfaces.set(iface.name, iface);
      return iface;
    }

    has(name) {
      return this._interfaces.has(name);
    }

    /** Forgets an interface. Only for undoing a definition that could not be completed. */
    remove(name) {
      return this._interfaces.delete(name);
    }

    get(name) {
      return this._interfaces.get(name);
    }

    names() {
      return this._interfaces.names();
    }

    /** All members of an interface, inherited ones first. */
    members(name) {
      var iface = this._interfaces.get(name);
      if (!iface) fail('E_NOT_FOUND', 'Interface "' + name + '" is not defined.');
      var inherited = iface.extends ? this.members(iface.extends) : [];
      return inherited.concat(iface.methods, iface.properties, iface.events);
    }

    /** True if interface "name" is, or extends, interface "ancestor". */
    isA(name, ancestor) {
      for (var iface = this._interfaces.get(name); iface; iface = iface.extends ? this._interfaces.get(iface.extends) : null) {
        if (NameMap.key(iface.name) === NameMap.key(ancestor)) return true;
      }
      return false;
    }

    /**
     * Checks an object against an interface. Returns a list of problems, empty if it
     * conforms. Member names must match the interface's spelling exactly.
     */
    check(name, object) {
      if (object === null || (typeof object !== 'object' && typeof object !== 'function')) {
        return ['it is ' + (object === null ? 'Nothing' : 'a ' + typeof object) + ', not an object'];
      }
      var problems = [];
      var hasEvents = false;
      this.members(name).forEach(function (described) {
        if (described.kind === 'event') {
          hasEvents = true;
          return;
        }
        if (!(described.name in object)) {
          var near = member(object, described.name);
          problems.push('missing ' + described.kind + ' ' + signature(described) +
            (near ? ' (it has "' + near + '"; the spelling must match exactly)' : ''));
        } else if (described.kind === 'method' && typeof object[described.name] !== 'function') {
          problems.push('"' + described.name + '" must be a function, to serve as method ' + signature(described));
        }
      });
      if (hasEvents) {
        ['on', 'off'].forEach(function (fn) {
          if (typeof object[fn] !== 'function') problems.push('the interface declares events, so it needs ' + fn + '(event, handler)');
        });
      }
      return problems;
    }
  }

  /* ---- The place of a control ------------------------------------------- */

  /*
   * Cell, X, Y, Width and Height. Every control has these properties. They count only in a
   * container whose type has a "place" (Layout, in forms/palette.js); anywhere else they are
   * ignored.
   */

  var CELL = /^\s*([A-Z]{1,2})([1-9][0-9]{0,3})\s*(?::\s*([A-Z]{1,2})([1-9][0-9]{0,3})\s*)?$/i;
  var PERCENT = /^\s*(-?[0-9]+(?:\.[0-9]+)?)\s*%\s*$/;

  function columnNumber(letters) {
    return letters.toUpperCase().split('').reduce(function (sum, letter) { return sum * 26 + letter.charCodeAt(0) - 64; }, 0);
  }

  function columnLetters(number) {
    var letters = '';
    for (; number > 0; number = Math.floor((number - 1) / 26)) letters = String.fromCharCode(65 + (number - 1) % 26) + letters;
    return letters;
  }

  /** "B1:C3" as { left: 2, top: 1, right: 3, bottom: 3 }, all counted from 1; null if it is not a cell or a range of cells. */
  function parseCell(written) {
    var m = CELL.exec(written);
    if (!m) return null;
    var c1 = columnNumber(m[1]), r1 = Number(m[2]);
    var c2 = m[3] ? columnNumber(m[3]) : c1, r2 = m[4] ? Number(m[4]) : r1;
    return { left: Math.min(c1, c2), top: Math.min(r1, r2), right: Math.max(c1, c2), bottom: Math.max(r1, r2) };
  }

  function cellName(cell) {
    return columnLetters(cell.left) + cell.top + (cell.left === cell.right && cell.top === cell.bottom ? '' : ':' + columnLetters(cell.right) + cell.bottom);
  }

  function setCell(control, value) {
    var cell = value.trim() === '' ? null : parseCell(value);
    if (value.trim() !== '' && !cell) fail('E_VALUE', control.Name + '.Cell must be a cell such as "B2" or a range such as "B1:C3" (got ' + describeValue(value) + ').');
    var previous = control._values.Cell;
    control._values.Cell = cell ? cellName(cell) : '';
    var holder = control._container;
    if (!holder || !holder._type.place || !holder._type.place.check) return;
    try {
      holder._type.place.check(holder, control);
    } catch (error) {
      control._values.Cell = previous;
      throw error;
    }
  }

  /** X, Y, Width and Height hold a number (pixels), a text such as "50%", or "" for not given. */
  function measure(name, canBeNegative, description) {
    return {
      type: 'Variant',
      default: '',
      group: 'Place',
      description: description,
      set: function (control, value) {
        var result;
        if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
          result = '';
        } else {
          var percent = typeof value === 'string' ? PERCENT.exec(value) : null;
          var number = percent ? Number(percent[1]) : (typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN);
          if (!isFinite(number) || (number < 0 && !canBeNegative)) {
            fail('E_VALUE', control.Name + '.' + name + ' must be a number of pixels, or a percentage such as "50%" (got ' + describeValue(value) + ').');
          }
          result = percent ? number + '%' : number;
        }
        control._values[name] = result;
      }
    };
  }

  var placeProperties = {
    Cell: { type: 'String', group: 'Place', description: 'In a Layout: the cell or cells the control is in, such as "B1:C1".', set: setCell },
    X: measure('X', true, 'In a Layout: the distance from the left, in pixels or percent.'),
    Y: measure('Y', true, 'In a Layout: the distance from the top, in pixels or percent.'),
    Width: measure('Width', false, 'In a Layout: the width, in pixels or percent.'),
    Height: measure('Height', false, 'In a Layout: the height, in pixels or percent.')
  };

  /* ---- What every control, container and input has ------------------------ */

  /** The members of everything that holds controls. */
  var CONTROLS = { type: 'Array', readOnly: true, description: 'The controls directly inside.' };
  var ADD = { params: ['type As String', 'name As String', 'Optional properties'], returns: 'Control', description: 'Creates a control of that type inside this one and returns it.' };
  var REMOVE = { params: ['name As String'], description: 'Removes the control of that name from inside this one.' };
  var FIND = { params: ['name As String'], returns: 'Control', description: 'The control of that name anywhere inside this one, or Nothing.' };

  var BASE_INTERFACES = [
    {
      name: 'Control',
      description: 'Anything that appears on a form.',
      properties: {
        Name: { type: 'String', readOnly: true, description: 'The name scripts reach the control by.' },
        Type: { type: 'String', readOnly: true, description: 'The name of its control type, such as "Button".' },
        Parent: { type: 'Container', readOnly: true, description: 'The form (outermost container) the control is on.' },
        Container: { type: 'Container', readOnly: true, description: 'The control that directly holds this one.' },
        Visible: { type: 'Boolean', description: 'Whether the control is shown.' },
        Enabled: { type: 'Boolean', description: 'Whether the user can use it.' },
        InDesignTime: { type: 'Boolean', readOnly: true, description: 'True while a form designer draws the control, False in a running program.' }
      },
      methods: {
        SetFocus: { params: [], description: 'Moves the keyboard focus to the control.' },
        Refresh: { params: [], description: 'Redraws the control.' },
        ScrollIntoView: { params: [], description: 'Scrolls the form so that the control can be seen.' }
      },
      events: {
        Click: { params: [], description: 'The user clicked the control.' },
        DblClick: { params: [], description: 'The user double-clicked the control.' },
        GotFocus: { params: [], description: 'The keyboard focus came to the control.' },
        LostFocus: { params: [], description: 'The keyboard focus left the control.' },
        KeyDown: { params: ['key As String', 'modifiers As String'], description: 'A key was pressed in the control.' }
      }
    },
    {
      name: 'Container',
      extends: 'Control',
      description: 'A control that holds other controls.',
      properties: { Controls: CONTROLS },
      methods: {
        Add: ADD,
        Remove: REMOVE,
        Find: FIND,
        Validate: { params: [], returns: 'Boolean', async: true, description: 'Checks every input inside; moves the focus to the first that is wrong.' }
      }
    },
    {
      name: 'Input',
      extends: 'Control',
      description: 'A control the user enters something into.',
      properties: {},
      methods: {
        Validate: { params: [], returns: 'Boolean', async: true, description: 'Checks the content. False if Error says what is wrong with it.' },
        Reset: { params: [], description: 'Accepts the present content as the new starting point.' }
      },
      events: {
        Change: { params: [], description: 'The user changed the content.' },
        Validating: { params: [], description: 'The content is being checked. Set Error to refuse it.' }
      }
    }
  ];

  /** The events that whatever draws the controls raises for every one whose type does not raise them itself. */
  var SHARED_EVENTS = ['Click', 'DblClick', 'GotFocus', 'LostFocus', 'KeyDown'];

  var REQUIRED = 'This is required.';

  var NUMERIC = { Number: true, Double: true, Single: true, Currency: true };
  var WHOLE = { Integer: true, Long: true, Byte: true };

  var describe = describeValue;

  /** Converts a value to a property's declared type, or fails with E_VALUE. */
  function coerce(control, property, value) {
    var where = control.Name + '.' + property.name;
    var type = property.type;
    if (type === 'String') {
      value = value === null || value === undefined ? '' : String(value);
    } else if (type === 'Boolean') {
      value = !!value;
    } else if (NUMERIC[type] || WHOLE[type]) {
      var number = typeof value === 'boolean' ? (value ? -1 : 0) : (typeof value === 'string' && value.trim() === '' ? NaN : Number(value));
      if (!isFinite(number)) fail('E_VALUE', where + ' expects a number (got ' + describe(value) + ').');
      value = WHOLE[type] ? Math.round(number) : number;
    } else if (type === 'Array') {
      if (!Array.isArray(value)) fail('E_VALUE', where + ' expects a list (got ' + describe(value) + ').');
      value = Object.freeze(value.slice());
    }
    if (property.choices) {
      var wanted = String(value).toLowerCase();
      var match = property.choices.find(function (choice) { return String(choice).toLowerCase() === wanted; });
      if (match === undefined) fail('E_VALUE', where + ' must be one of ' + property.choices.join(', ') + ' (got ' + describe(value) + ').');
      value = match;
    }
    return value;
  }

  /* ---- Control ---------------------------------------------------------- */

  class Control extends Emitter {
    constructor(registry, type, name) {
      super();
      this._registry = registry;
      this._type = type;
      this._name = name;
      this._container = null;
      this._uid = ++registry._counter;
      this._values = { Visible: true, Enabled: true };
      var values = this._values;
      type.properties.values().forEach(function (property) {
        if (!property.get && !(property.name in values)) values[property.name] = property.default;
      });
    }

    get Name() {
      return this._name;
    }

    get Type() {
      return this._type.name;
    }

    /** The control that directly holds this one, or null for a form. */
    get Container() {
      return this._container;
    }

    // Assigning to what only the control itself decides fails with a message a script author can act on.
    set Name(value) {
      this._readOnly('Name');
    }

    set Type(value) {
      this._readOnly('Type');
    }

    set Container(value) {
      this._readOnly('Container');
    }

    set Parent(value) {
      this._readOnly('Parent');
    }

    get InDesignTime() {
      return this._registry.inDesignTime;
    }

    set InDesignTime(value) {
      this._readOnly('InDesignTime');
    }

    _readOnly(name) {
      fail('E_READ_ONLY', this._name + '.' + name + ' is read-only.');
    }

    /** The form this control is on (or the control made of others that it is part of); null for a control inside nothing. */
    get Parent() {
      return this._container ? this._container._top() : null;
    }

    get Visible() {
      return this._values.Visible;
    }

    set Visible(value) {
      this._store('Visible', !!value);
    }

    get Enabled() {
      return this._values.Enabled;
    }

    set Enabled(value) {
      this._store('Enabled', !!value);
    }

    /** Moves the keyboard focus to this control, once it is on screen. */
    SetFocus() {
      this._registry.emit('focus', this);
    }

    /**
     * Raises one of the control's declared events: its own handlers (control.on)
     * run, and the registry announces it for anything listening form-wide.
     */
    fire(event) {
      var declared = this._type.events.nameOf(event);
      if (declared === undefined) {
        fail('E_NOT_FOUND', this._type.name + ' "' + this._name + '" has no event "' + event + '". It has: ' + (this._type.events.names().join(', ') || 'none') + '.');
      }
      var args = Array.prototype.slice.call(arguments, 1);
      this.emit.apply(this, [declared].concat(args));
      this._registry.emit('event', { control: this, event: declared, args: args });
    }

    /** Like fire, but returns a promise that resolves when the handlers have finished: false if one of them failed. */
    fireAndWait(event) {
      var declared = this._type.events.nameOf(event);
      if (declared === undefined) return Promise.reject(new FormsError('E_NOT_FOUND', this._type.name + ' "' + this._name + '" has no event "' + event + '".'));
      var args = Array.prototype.slice.call(arguments, 1);
      var done = this.emitAndWait.apply(this, [declared].concat(args));
      this._registry.emit('event', { control: this, event: declared, args: args });
      return done;
    }

    /** Redraws the control. Setting a property does that by itself; this is for anything else that is shown. */
    Refresh() {
      this._registry.emit('change', this, null);
    }

    /** Scrolls the form so that this control can be seen, once it is on screen. */
    ScrollIntoView() {
      this._registry.emit('scroll', this);
    }

    /** Sets several properties at once; keys ignore case. "on" takes { Event: handler }. */
    set(properties) {
      var self = this;
      if (properties === undefined || properties === null) return this;
      if (!isPlainObject(properties)) fail('E_VALUE', 'Properties for "' + this._name + '" must be an object.');
      Object.keys(properties).forEach(function (key) {
        var value = properties[key];
        var lower = key.toLowerCase();
        if (lower === 'type' || lower === 'name') return; // part of a declarative definition
        if (lower === 'controls') {
          self._addAll(value);
        } else if (lower === 'on') {
          if (!isPlainObject(value)) fail('E_VALUE', '"on" for "' + self._name + '" must be an object of event: handler.');
          Object.keys(value).forEach(function (event) {
            if (!self._type.events.has(event)) fail('E_NOT_FOUND', self._type.name + ' "' + self._name + '" has no event "' + event + '".');
            self.on(event, value[event]);
          });
        } else {
          var property = self._type.properties.get(key);
          if (!property) {
            fail('E_NOT_FOUND', self._type.name + ' "' + self._name + '" has no property "' + key + '". It has: ' + self._type.properties.names().join(', ') + '.');
          }
          self[property.name] = value;
        }
      });
      return this;
    }

    _addAll() {
      fail('E_NOT_CONTAINER', this._type.name + ' "' + this._name + '" cannot hold other controls.');
    }

    /** The naming scope this control's children belong to: itself if it starts one, else the nearest above. */
    _top() {
      var control = this;
      while (control._container && !control._type.scope) control = control._container;
      return control;
    }

    _store(name, value) {
      var previous = this._values[name];
      if (previous === value) return;
      this._values[name] = value;
      this._registry.emit('change', this, name);
    }

    _describeEvent(event) {
      return 'in a handler for ' + this._name + ' ' + event;
    }

    _report(error, context) {
      this._registry.report(error, context);
    }
  }

  /** Lets a script handle the events of a control: Sub btnSave_Click(), or a WithEvents variable. */
  Control.prototype[B.hostListen] = function (event, callback) {
    var known = this._type.events;
    if (!known.has(event)) return B.noSuchMember;
    // Returning the handler's promise lets a failure in it be reported.
    return this.on(known.nameOf(event), function () { return callback.apply(null, arguments); });
  };

  /* ---- Container -------------------------------------------------------- */

  class Container extends Control {
    constructor(registry, type, name) {
      super(registry, type, name);
      this._children = [];
      this._view = Object.freeze([]);
      this._index = new NameMap(); // every control below this one, when it is the outermost
    }

    /** The controls directly inside this one. */
    get Controls() {
      return this._view;
    }

    set Controls(value) {
      this._readOnly('Controls');
    }

    /**
     * Creates a control inside this one:  form.Add('Button', 'btnSave', { Caption: 'Save' }).
     * "properties" may include "controls" (a list of { type, name, ... } to nest) and "on".
     */
    Add(typeName, name, properties) {
      var top = this._top();
      this.checkName(name);
      var control = this._registry._instantiate(typeName, name);
      control._container = this;
      this._children.push(control);
      this._view = Object.freeze(this._children.slice());
      top._index.set(name, control);
      Object.defineProperty(top, name, {
        configurable: true,
        enumerable: false,
        get: function () { return control; },
        // "txtName = value" is the Visual Basic habit of assigning to a control's default property.
        set: function () {
          var hint = ['Text', 'Caption', 'Value'].find(function (property) { return control._type.properties.has(property); });
          fail('E_READ_ONLY', '"' + name + '" is a control, so it cannot be assigned to. Assign to one of its properties' +
            (hint ? ', for example ' + name + '.' + hint : '') + '.');
        }
      });
      try {
        control._initialise(properties);
      } catch (error) {
        this.Remove(control);
        throw error;
      }
      this._registry.emit('change', this, 'Controls');
      return control;
    }

    /** Fails unless a control of this name could be added here: a valid identifier, not yet used on the form. */
    checkName(name) {
      var top = this._top();
      if (!isIdentifier(name)) fail('E_NAME', 'A control needs a name that is a valid identifier (got ' + describe(name) + ').');
      if (top._index.has(name) || NameMap.key(name) === NameMap.key(top._name)) {
        fail('E_DUPLICATE', '"' + top._name + '" already has a control named "' + (top._index.nameOf(name) || top._name) + '". Control names are unique per form.');
      }
      if (member(top, name) !== undefined || name in top) {
        fail('E_NAME', 'A control on "' + top._name + '" cannot be called "' + name + '": that is the name of one of the form\'s own members.');
      }
    }

    /** Removes a control (given by name or as an object) that is anywhere inside this one, with everything in it. */
    Remove(nameOrControl) {
      var top = this._top();
      var control = nameOrControl instanceof Control ? nameOrControl : top._index.get(String(nameOrControl));
      if (!control || !this._holds(control)) {
        fail('E_NOT_FOUND', '"' + this._name + '" has no control "' + (nameOrControl instanceof Control ? nameOrControl.Name : nameOrControl) + '".');
      }
      var parent = control._container;
      (function forget(c) {
        // What is inside a scope belongs to that scope's own index and goes with it.
        if (!c._type.scope) (c._children || []).slice().forEach(forget);
        top._index.delete(c._name);
        delete top[c._name];
      })(control);
      parent._children.splice(parent._children.indexOf(control), 1);
      parent._view = Object.freeze(parent._children.slice());
      control._container = null;
      this._registry.emit('change', parent, 'Controls');
    }

    /** The control of that name anywhere inside this one, or null. */
    Find(name) {
      var control = this._top()._index.get(String(name));
      return control && this._holds(control) ? control : null;
    }

    /**
     * Checks every input inside this one, at any depth, and moves the focus to the first
     * that is wrong. What the user cannot change (hidden, disabled or locked) is passed over.
     * Resolves to True if all are in order.
     */
    async Validate() {
      var inputs = [];
      (function collect(container) {
        container._children.forEach(function (child) {
          if (!child.Visible || !child.Enabled) return;
          if (child instanceof InputControl) {
            if (!child.Locked) inputs.push(child);
          } else if (child._children) {
            collect(child);
          }
        });
      })(this);
      var wrong = null;
      for (var i = 0; i < inputs.length; i++) {
        if (!(await inputs[i].Validate()) && !wrong) wrong = inputs[i];
      }
      if (wrong) wrong.SetFocus();
      return !wrong;
    }

    _holds(control) {
      for (var c = control._container; c; c = c._container) {
        if (c === this) return true;
        if (c._type.scope) return false;
      }
      return false;
    }

    _addAll(list) {
      var self = this;
      if (!Array.isArray(list)) fail('E_VALUE', '"controls" for "' + this._name + '" must be a list of { type, name, ... }.');
      list.forEach(function (item) {
        if (!isPlainObject(item) || typeof item.type !== 'string') fail('E_VALUE', 'Each entry in "controls" of "' + self._name + '" must look like { type, name, ... }.');
        self.Add(item.type, item.name, item);
      });
    }
  }

  /* ---- Input -------------------------------------------------------------- */

  /**
   * The base of the types that extend "Input". A type supplies Value; the rest is here.
   * A control is checked by its own rules: Required, and whatever handles Validating. One
   * that has neither keeps the Error a script gave it, and is in order if it has none.
   */
  class InputControl extends Control {
    constructor(registry, type, name) {
      super(registry, type, name);
      this._start = undefined;     // the content at the last Reset
      this._wasReset = false;
      this._edited = false;        // the user changed it since it was last checked
    }

    get Modified() {
      return !deepEqual(this._compared(), this._start);
    }

    set Modified(value) {
      this._readOnly('Modified');
    }

    Reset() {
      this._begin();
      this._wasReset = true;
      this.Error = '';
    }

    /** The present content is what Modified compares with. */
    _begin() {
      this._start = this._compared();
      this._edited = false;
    }

    /** What Modified compares; for a type that can hold something its Value does not show, such as "abc" in a number box. */
    _compared() {
      return this.Value;
    }

    _isEmpty() {
      var value = this.Value;
      return value === null || value === undefined || value === false || (typeof value === 'string' && value.trim() === '');
    }

    /**
     * For a type whose content can be wrong by itself, such as "abc" in a number box:
     * what is wrong, or "", or a promise of that.
     */
    _ownError() {
      return '';
    }

    async Validate() {
      this._edited = false;
      var own = this._ownError();
      if (own && typeof own.then === 'function') own = await own;
      if (own !== '') {
        this.Error = this._said = own;
        return false;
      }
      if (this._said && this.Error === this._said) this.Error = '';
      this._said = '';
      if (!this.Required && !this.handles('Validating')) return this.Error === '';
      this.Error = '';
      if (this.Required && this._isEmpty()) {
        this.Error = REQUIRED;
        return false;
      }
      var completed = await this.fireAndWait('Validating');
      return completed && this.Error === '';
    }

    fire(event) {
      if (String(event).toLowerCase() === 'change') this._edited = true;
      super.fire.apply(this, arguments);
    }

    /** The user has left the control: check it if they changed it. */
    _leave() {
      return this._edited ? this.Validate() : Promise.resolve(true);
    }
  }

  /* ---- Inputs that hold controls -------------------------------------------- */

  var CHILD_MEMBERS = ['Add', 'checkName', 'Remove', 'Find', '_holds', '_addAll', 'Controls'];

  /** Gives an input class the part of Container that is about children; "Validate" stays the input's own. */
  function holdChildren(Class, types) {
    CHILD_MEMBERS.forEach(function (name) {
      Object.defineProperty(Class.prototype, name, Object.getOwnPropertyDescriptor(Container.prototype, name));
    });
    Class.prototype.Add = function (typeName, name, properties) {
      var type = this._registry.type(String(typeName));
      if (type && !types.some(function (held) { return NameMap.key(held) === NameMap.key(type.name); })) {
        fail('E_VALUE', this._type.name + ' "' + this._name + '" can hold only ' + types.join(', ') + ', not ' + type.name + '.');
      }
      return Container.prototype.Add.call(this, typeName, name, properties);
    };
  }

  /** The properties every control has, besides those the Control class gives it itself. */
  var CONTROL_PROPERTIES = Object.assign({
    ToolTip: { type: 'String', group: 'Behaviour', description: 'A short text shown when the mouse rests on the control.' },
    Tag: { type: 'Variant', default: '', group: 'Behaviour', description: 'Anything the author wants to keep with the control.' },
    TabStop: { type: 'Boolean', default: true, group: 'Behaviour', description: 'Whether the Tab key stops at the control.' }
  }, placeProperties);

  /** The properties every input has. Value has no implementation here: each type supplies its own. */
  var INPUT_PROPERTIES = {
    Locked: { type: 'Boolean', group: 'Input', description: 'The user can read but not change the content.' },
    Required: { type: 'Boolean', group: 'Input', description: 'The content may not be left empty.' },
    Error: { type: 'String', group: 'Input', description: 'What is wrong with the content. Shown beside the control when not empty.' }
  };

  /* ---- Control types ---------------------------------------------------- */

  function normaliseProperty(where, name, spec) {
    if (typeof spec === 'string') spec = { type: spec };
    if (!isPlainObject(spec)) fail('E_DEFINITION', where + ', property "' + name + '": describe it as a type name or { type, default, readOnly, choices, get, set }.');
    checkKeys(where + ', property "' + name + '"', spec, ['type', 'default', 'readOnly', 'choices', 'get', 'set', 'description', 'group', 'editor']);
    var type = spec.type || 'Variant';
    var property = {
      name: name,
      type: type,
      readOnly: !!spec.readOnly,
      choices: spec.choices ? Object.freeze(spec.choices.slice()) : null,
      get: spec.get || null,
      set: spec.set || null,
      description: spec.description || '',
      /** For a designer's list of properties: the heading it is listed under, and a special editor if it needs one. */
      group: spec.group || '',
      editor: spec.editor || ''
    };
    if (property.readOnly && !property.get) fail('E_DEFINITION', where + ', property "' + name + '": a read-only property needs a "get" function.');
    if ('default' in spec) property.default = type === 'Array' ? Object.freeze(spec.default.slice()) : spec.default;
    else if (property.choices) property.default = property.choices[0];
    else if (type === 'String') property.default = '';
    else if (type === 'Boolean') property.default = false;
    else if (NUMERIC[type] || WHOLE[type]) property.default = 0;
    else if (type === 'Array') property.default = Object.freeze([]);
    else property.default = null;
    return Object.freeze(property);
  }

  function defineAccessor(prototype, property) {
    Object.defineProperty(prototype, property.name, {
      configurable: true,
      enumerable: true,
      get: property.get
        ? function () { return property.get(this); }
        : function () { return this._values[property.name]; },
      set: function (value) {
        if (property.readOnly) fail('E_READ_ONLY', this._name + '.' + property.name + ' is read-only.');
        value = coerce(this, property, value);
        if (property.set) {
          property.set(this, value);
          this._registry.emit('change', this, property.name);
        } else {
          this._store(property.name, value);
        }
      }
    });
  }

  /** Gives a core class the properties of a table above, and describes them in its interface. */
  function shared(Class, table, interfaceName) {
    var described = BASE_INTERFACES.find(function (def) { return def.name === interfaceName; }).properties;
    return Object.keys(table).map(function (name) {
      var property = normaliseProperty(interfaceName, name, table[name]);
      defineAccessor(Class.prototype, property);
      described[name] = { type: property.type, readOnly: property.readOnly, description: property.description };
      return property;
    });
  }

  var baseProperties = ['Visible', 'Enabled'].map(function (name) {
    return normaliseProperty('Control', name, {
      type: 'Boolean', default: true, group: 'Behaviour',
      description: name === 'Visible' ? 'Whether the control is shown.' : 'Whether the user can use it.'
    });
  }).concat(shared(Control, CONTROL_PROPERTIES, 'Control'));
  BASE_INTERFACES[2].properties.Value = { type: 'Variant', description: 'The content, in its natural type.' };
  var inputProperties = baseProperties.concat(shared(InputControl, INPUT_PROPERTIES, 'Input'));
  BASE_INTERFACES[2].properties.Modified = { type: 'Boolean', readOnly: true, description: 'Whether the content differs from what it was at the last Reset.' };

  var TYPE_KEYS = ['name', 'extends', 'description', 'properties', 'methods', 'events', 'init', 'scope', 'holds', 'place', 'designer'];
  var DESIGNER_KEYS = ['group', 'icon', 'prefix', 'defaultEvent', 'defaultProperty', 'contains', 'placedIn', 'atMost'];

  /** Checks what a type says about itself for a designer, and completes it with what its base type says. */
  function normaliseDesigner(where, spec, baseType, properties, events) {
    if (spec !== undefined && !isPlainObject(spec)) fail('E_DEFINITION', where + ': "designer" must be an object.');
    spec = spec || {};
    checkKeys(where + ', "designer"', spec, DESIGNER_KEYS);
    var designer = Object.assign({}, baseType ? baseType.designer : {}, spec);
    ['contains', 'placedIn'].forEach(function (key) {
      if (designer[key] === undefined || designer[key] === null) return;
      if (!Array.isArray(designer[key])) fail('E_DEFINITION', where + ', "designer": "' + key + '" must be a list of control types.');
      designer[key] = Object.freeze(designer[key].slice());
    });
    if (designer.atMost !== undefined && !(Math.floor(designer.atMost) === designer.atMost && designer.atMost > 0)) fail('E_DEFINITION', where + ', "designer": "atMost" must be a whole number above 0.');
    if (designer.defaultEvent && !events.has(designer.defaultEvent)) fail('E_DEFINITION', where + ', "designer": there is no event "' + designer.defaultEvent + '".');
    if (designer.defaultProperty && !properties.has(designer.defaultProperty)) fail('E_DEFINITION', where + ', "designer": there is no property "' + designer.defaultProperty + '".');
    return Object.freeze(designer);
  }

  /**
   * The control types that are known, and what makes controls of them.
   *
   * Events:  change (control, propertyName)       a property or the child list changed
   *          event  ({ control, event, args })    a control raised one of its events
   *          focus  (control)                     SetFocus was called
   *          scroll (control)                     ScrollIntoView was called
   *          show   (form)                        a form is to be on screen, in front
   *          close  (form)                        a form is to leave the screen
   *          error  (error, context)              a handler of a control's event failed
   */
  class ControlRegistry extends Emitter {
    constructor(interfaces) {
      super();
      /** The interfaces of the control types, and those they are based on. */
      this.interfaces = interfaces || new InterfaceRegistry();
      this._types = new NameMap();
      this._counter = 0;
      /** Whether these controls are drawn by a form designer; only what a designer draws with sets it. */
      this.inDesignTime = false;
      /**
       * Asked for a type that is not defined, before a control of it is refused: a function
       * (name) that defines the type and returns it, or returns nothing. For types that come
       * into being late, such as the Control blocks of scripts.
       */
      this.resolve = null;
      var self = this;
      BASE_INTERFACES.forEach(function (def) { self.interfaces.define(def); });
    }

    /** Defines a control type (see the top of this file). "owner" says who brought it. */
    define(def, owner) {
      var interfaces = this.interfaces;
      if (!isPlainObject(def)) fail('E_DEFINITION', 'A control type definition must be an object.');
      var where = 'Control type "' + def.name + '"';
      checkKeys(where, def, TYPE_KEYS);
      if (!isIdentifier(def.name)) fail('E_DEFINITION', 'A control type needs a "name" that is a valid identifier (got ' + describe(def.name) + ').');
      if (this._types.has(def.name)) fail('E_DUPLICATE', where + ' is already defined (by ' + this._types.get(def.name).owner + ').');
      if (interfaces.has(def.name)) fail('E_DUPLICATE', where + ': the name is already used by an interface.');
      ['properties', 'methods', 'events'].forEach(function (key) {
        if (def[key] !== undefined && !isPlainObject(def[key])) fail('E_DEFINITION', where + ': "' + key + '" must be an object.');
      });
      if (def.init !== undefined && typeof def.init !== 'function') fail('E_DEFINITION', where + ': "init" must be a function.');

      var baseName = def.extends || 'Control';
      if (!interfaces.has(baseName) || !interfaces.isA(baseName, 'Control')) {
        fail('E_DEFINITION', where + ' extends "' + baseName + '", which is not a control type or an interface based on Control.');
      }
      baseName = interfaces.get(baseName).name;

      // The nearest ancestor that is a control type supplies the implementation to build on.
      var baseType = null;
      for (var i = interfaces.get(baseName); i && !baseType; i = i.extends ? interfaces.get(i.extends) : null) {
        baseType = this._types.get(i.name) || null;
      }
      var BaseClass = baseType ? baseType.class : (interfaces.isA(baseName, 'Container') ? Container : (interfaces.isA(baseName, 'Input') ? InputControl : Control));
      var inherited = new NameMap();
      interfaces.members(baseName).forEach(function (described) { inherited.set(described.name, described); });

      var Class = class extends BaseClass {};
      Object.defineProperty(Class, 'name', { value: def.name });
      if (def.holds) {
        if (!Array.isArray(def.holds) || !interfaces.isA(baseName, 'Input')) fail('E_DEFINITION', where + ': "holds" is a list of control types, for a type based on Input.');
        holdChildren(Class, def.holds);
      }

      var properties = new NameMap();
      (baseType ? baseType.properties.values() : (BaseClass === InputControl ? inputProperties : baseProperties)).forEach(function (p) { properties.set(p.name, p); });
      var ownInterface = { name: def.name, extends: baseName, description: def.description || '', properties: {}, methods: {}, events: {} };
      if (def.holds) {
        ownInterface.properties.Controls = CONTROLS;
        ownInterface.methods.Add = ADD;
        ownInterface.methods.Remove = REMOVE;
        ownInterface.methods.Find = FIND;
      }

      // A member the base interface already declares is being implemented here, not declared again.
      function declares(name, kind) {
        var existing = inherited.get(name);
        if (!existing) return true;
        if (existing.kind !== kind) fail('E_DEFINITION', where + ': "' + name + '" is a ' + existing.kind + ' in "' + baseName + '", so it cannot be a ' + kind + ' here.');
        return false;
      }

      Object.keys(def.properties || {}).forEach(function (name) {
        if (!isIdentifier(name)) fail('E_DEFINITION', where + ': property name "' + name + '" is not a valid identifier.');
        var property = normaliseProperty(where, name, def.properties[name]);
        var declaredName = inherited.nameOf(name) || properties.nameOf(name) || name;
        if (declaredName !== name) property = Object.freeze(Object.assign({}, property, { name: declaredName }));
        if (declares(name, 'property')) ownInterface.properties[name] = { type: property.type, readOnly: property.readOnly, description: property.description };
        properties.delete(declaredName);
        properties.set(declaredName, property);
        defineAccessor(Class.prototype, property);
      });

      // The methods the type marks as meant to be called from outside, with those its base type marks.
      var marked = baseType ? baseType.automatable.slice() : [];
      Object.keys(def.methods || {}).forEach(function (name) {
        var spec = def.methods[name];
        if (typeof spec === 'function') spec = { call: spec };
        if (!isPlainObject(spec) || typeof spec.call !== 'function') {
          fail('E_DEFINITION', where + ', method "' + name + '": give a function, or { params, returns, call: function }.');
        }
        checkKeys(where + ', method "' + name + '"', spec, ['params', 'returns', 'async', 'description', 'automatable', 'call']);
        var declaredName = inherited.nameOf(name) || name;
        if (declares(name, 'method')) {
          ownInterface.methods[name] = { params: spec.params || [], returns: spec.returns, async: spec.async, description: spec.description, automatable: spec.automatable };
        } else if (spec.automatable) {
          // A method the base interface declares is marked for this type alone.
          var known = inherited.get(name);
          if (known.params.length || known.returns) fail('E_DEFINITION', where + ', method "' + name + '": a method marked automatable takes no parameters and gives nothing back.');
          if (marked.indexOf(declaredName) < 0) marked.push(declaredName);
        }
        var implementation = spec.call;
        Class.prototype[declaredName] = function () { return implementation.apply(this, arguments); };
      });

      Object.keys(def.events || {}).forEach(function (name) {
        if (declares(name, 'event')) ownInterface.events[name] = def.events[name];
      });

      // Everything the base interface asks for must now have an implementation.
      var missing = [];
      inherited.values().forEach(function (described) {
        if (described.kind === 'event') return;
        if (!(described.name in Class.prototype)) missing.push(signature(described));
        else if (described.kind === 'method' && typeof Class.prototype[described.name] !== 'function') missing.push(signature(described));
      });
      if (missing.length) fail('E_CONFORMANCE', where + ' extends "' + baseName + '" but does not implement: ' + missing.join('; ') + '.');

      var iface = interfaces.define(ownInterface);
      var events = new NameMap();
      interfaces.members(iface.name).forEach(function (described) { if (described.kind === 'event') events.set(described.name, described); });

      var raises = (baseType ? baseType.raises : []).concat(Object.keys(def.events || {}).map(function (name) { return events.nameOf(name); })
        .filter(function (name) { return SHARED_EVENTS.indexOf(name) >= 0; }));
      var designer;
      try {
        designer = normaliseDesigner(where, def.designer, baseType, properties, events);
      } catch (error) {
        interfaces.remove(iface.name);
        throw error;
      }

      var type = Object.freeze({
        name: def.name,
        base: baseName,
        owner: owner || 'forms',
        description: def.description || '',
        interface: iface,
        class: Class,
        container: interfaces.isA(iface.name, 'Container'),
        scope: !!(def.scope || (baseType && baseType.scope)),
        /** For an input that holds child controls: the types it takes. Null for all others. */
        holds: def.holds ? Object.freeze(def.holds.slice()) : (baseType ? baseType.holds : null),
        properties: properties,
        events: events,
        /** The events every control has that this type raises itself, so that what draws it must not. */
        raises: Object.freeze(raises),
        /** The methods of an interface it is built on that the type, or its base type, marks as meant to be called from outside. */
        automatable: Object.freeze(marked),
        /** For a container that uses the place of what it holds: { measures, check, ... }. */
        place: def.place || (baseType ? baseType.place : null),
        designer: designer,
        inits: Object.freeze((baseType ? baseType.inits : []).concat(def.init ? [def.init] : []))
      });
      this._types.set(type.name, type);
      return type;
    }

    /** Defines several types as one step: if any fails, none stays defined. */
    defineAll(defs, owner) {
      var done = [];
      try {
        for (var i = 0; i < defs.length; i++) done.push(this.define(defs[i], owner));
      } catch (error) {
        this.forget(done);
        throw error;
      }
      return done;
    }

    /** Undoes define() for types that turned out not to be wanted. */
    forget(types) {
      var self = this;
      types.forEach(function (type) {
        self._types.delete(type.name);
        self.interfaces.remove(type.name);
      });
    }

    type(name) {
      return this._types.get(name);
    }

    types() {
      return this._types.values();
    }

    /**
     * What a designer needs to know of a type, with plain defaults for what the type does not say:
     *   group, icon          where it is in the toolbox ("Other" when not said), and its picture
     *   prefix               how a designer begins the names of new controls of the type, or ""
     *   defaultEvent         the event a double-click opens
     *   defaultProperty      the property that typing on it changes, or ""
     *   contains, placedIn   types it may hold, and types it may be put in; null means any
     *   atMost               how many controls it can hold, or 0 for any number
     *   places               whether it uses the place of what it holds
     *   measures             the properties of what it holds that say that place, such as Cell and X
     *   properties           [{ name, type, default, choices, readOnly, description, group, editor }], in the order declared
     *   methods, events      as in the type's interface; a method has automatable where it is meant to be called from outside
     */
    describe(typeName) {
      var type = this._types.get(String(typeName));
      if (!type) fail('E_NOT_FOUND', 'There is no control type "' + typeName + '".');
      var isInput = this.interfaces.isA(type.name, 'Input');
      var members = this.interfaces.members(type.name);
      var designer = type.designer;
      return {
        name: type.name,
        description: type.description,
        container: type.container,
        group: designer.group || 'Other',
        icon: designer.icon || '',
        prefix: designer.prefix || '',
        defaultEvent: designer.defaultEvent || (isInput ? 'Change' : 'Click'),
        defaultProperty: designer.defaultProperty || '',
        contains: type.container ? designer.contains || null : type.holds || [],
        placedIn: designer.placedIn || null,
        atMost: designer.atMost || 0,
        places: !!type.place,
        measures: type.place && type.place.measures ? type.place.measures.slice() : [],
        properties: type.properties.values().map(function (p) {
          return {
            name: p.name, type: p.type, default: p.default, choices: p.choices, readOnly: p.readOnly,
            description: p.description, group: p.group || 'Other', editor: p.editor
          };
        }),
        methods: members.filter(function (m) { return m.kind === 'method'; }).map(function (m) {
          var isMarkedHere = !m.automatable && type.automatable.indexOf(m.name) >= 0;
          return isMarkedHere ? Object.freeze(Object.assign({}, m, { automatable: true })) : m;
        }),
        events: members.filter(function (m) { return m.kind === 'event'; })
      };
    }

    /** Creates a control that is not inside another, such as a form. */
    create(typeName, name, properties) {
      if (!isIdentifier(name)) fail('E_NAME', 'A control needs a name that is a valid identifier (got ' + describe(name) + ').');
      var control = this._instantiate(typeName, name);
      control._initialise(properties);
      return control;
    }

    /**
     * A form is to be on screen. The first time, it starts out as it was declared: only
     * what happens to it from here on counts as a change. It gets Load when it opens, not
     * when it is merely brought to the front.
     *
     * Shown modal, the form stands in front of the others until it is closed, and what is
     * given is a promise that is kept then: a script that shows a form modal goes on when
     * the form has closed.
     *
     * Whoever knows a reason why a form cannot be shown now says so in beforeShow(form), by failing.
     */
    show(form, modal) {
      if (typeof this.beforeShow === 'function') this.beforeShow(form);
      if (!form._shown) {
        form._shown = true;
        (function begin(container) {
          (container._children || []).forEach(function (child) {
            if (child instanceof InputControl && !child._wasReset) child._begin();
            else if (child._children) begin(child);
          });
        })(form);
      }
      if (!form._open) {
        form._open = true;
        this._fire(form, 'Load');
      }
      var isModal = modal === true;
      this.emit('show', form, isModal);
      if (!isModal) return undefined;
      var self = this;
      return new Promise(function (resolve) {
        function closed(other) {
          if (other !== form) return;
          self.off('close', closed);
          resolve();
        }
        self.on('close', closed);
      });
    }

    /** A form is to leave the screen. It gets Unload. Closing one that is not open does nothing. */
    close(form) {
      if (!form._open) return;
      this._fire(form, 'Unload');
      form._open = false;
      this.emit('close', form);
    }

    /** Whether a form is open: shown, and not closed since. */
    isOpen(form) {
      return !!form._open;
    }

    /** Hands on an error that could not be thrown to a caller: to whoever listens for "error", else to the console. */
    report(error, context) {
      if (this.handles('error')) this.emit('error', error, context || '');
      else F.report(error, context);
    }

    _fire(form, event) {
      try {
        if (form._type.events.has(event)) form.fire(event);
      } catch (error) {
        this.report(error, 'raising ' + event);
      }
    }

    _instantiate(typeName, name) {
      var type = this._types.get(String(typeName));
      if (!type && typeof this.resolve === 'function') type = this.resolve(String(typeName)) || undefined;
      if (!type) {
        fail('E_NOT_FOUND', 'There is no control type "' + typeName + '". Known: ' + (this._types.names().join(', ') || 'none') + '.');
      }
      var control = new type.class(this, type, name);
      if (type.holds) {
        control._children = [];
        control._view = Object.freeze([]);
        control._index = new NameMap();
      }
      return control;
    }
  }

  Control.prototype._initialise = function (properties) {
    var control = this;
    this._type.inits.forEach(function (init) { init(control); });
    this.set(properties);
    if (control instanceof InputControl) control._begin();
  };

  F.Error = FormsError;
  F.fail = fail;
  F.report = report;
  F.isIdentifier = isIdentifier;
  F.NameMap = NameMap;
  F.member = member;
  F.Emitter = Emitter;
  F.text = text;
  F.describeValue = describeValue;
  F.isPlainObject = isPlainObject;
  F.deepEqual = deepEqual;
  F.checkKeys = checkKeys;
  F.parseNumber = parseNumber;
  F.dateOrder = dateOrder;
  F.parseDate = parseDate;
  F.isoDate = isoDate;
  F.dateText = dateText;
  F.outOfRange = outOfRange;
  F.limitProperty = limitProperty;
  F.InterfaceRegistry = InterfaceRegistry;
  F.signature = signature;
  F.parameters = parseParameters;
  F.parseCell = parseCell;
  F.cellName = cellName;
  F.placeProperties = placeProperties;
  F.Control = Control;
  F.Container = Container;
  F.InputControl = InputControl;
  F.ControlRegistry = ControlRegistry;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
/*
 * BasicScript forms: the default palette, the control types BasicScript comes with.
 *
 *   the form     FormPage, what a Page block of a script stands on
 *   containers   Panel, Row, Column, Composite (what a Control block stands on), Layout,
 *                Tabs, Tab, SplitPane
 *   controls     Label, TextBox, NumberBox, DateBox, Button, CheckBox, ComboBox, ListBox, Tree,
 *                Alert, PropertyGrid
 *
 * Each is described as forms/model.js says: its properties, methods and events, and what it
 * tells a designer. How each is drawn is not here.
 *
 *   BasicScript.forms.PAGE       the interface every form has: Title, Show, Close, Load, Unload
 *   BasicScript.forms.palette    the types, in the order they are defined in
 *
 * These are the controls of WebStarter's plugins/page.forms.js, plugins/page.layout.js,
 * plugins/page.panes.js and plugins/page.properties.js, with their names, properties and events as they are there.
 */
(function (root) {
  'use strict';

  var F = root.BasicScript.forms;
  var fail = F.fail;

  var STYLES = ['primary', 'secondary', 'success', 'danger', 'warning', 'info', 'light', 'dark'];

  /* ---- The form ----------------------------------------------------------- */

  /** A form is itself a control: a Container that holds the controls on it. */
  var PAGE = {
    name: 'Page',
    extends: 'Container',
    description: 'A form; a container control.',
    properties: {
      Title: { type: 'String', description: 'The heading of the form.' }
    },
    methods: {
      Show: { params: ['Optional modal As Long'], description: 'Puts the form on screen, in front. With vbModal the other forms cannot be used until it is closed, and the statement after Show runs then.' },
      Close: { params: [], description: 'Takes the form off the screen.' }
    },
    events: {
      Load: { params: [], description: 'The form was opened.' },
      Unload: { params: [], description: 'The form was closed.' }
    }
  };

  var FormPage = {
    name: 'FormPage',
    extends: 'Page',
    description: 'A form built from controls.',
    properties: {
      Title: { type: 'String', default: '', group: 'Appearance', description: 'Shown at the top of the form.' },
      ShowTitle: { type: 'Boolean', default: true, group: 'Appearance', description: 'Whether the title is drawn as a heading at the top of the form.' }
    },
    methods: {
      Show: function (modal) {
        var isModal = modal === true || (typeof modal === 'number' && modal !== 0);
        return this._registry.show(this, isModal);
      },
      Close: function () { this._registry.close(this); }
    },
    events: { Load: [], Unload: [] },
    designer: { group: 'Pages', icon: 'page', defaultEvent: 'Load', defaultProperty: 'Title', placedIn: [] }
  };

  /* ---- Containers --------------------------------------------------------- */

  var Panel = {
    name: 'Panel',
    extends: 'Container',
    description: 'Groups controls, optionally in a bordered box with a caption.',
    properties: {
      Caption: { type: 'String', default: '', group: 'Appearance', description: 'A heading for the group. A panel with a caption is drawn as a box.' },
      Border: { type: 'Boolean', default: false, group: 'Appearance', description: 'Draws the box even without a caption.' }
    },
    designer: { group: 'Containers', icon: 'panel', defaultProperty: 'Caption' }
  };

  var Row = {
    name: 'Row',
    extends: 'Container',
    description: 'Lays its controls out side by side; they wrap on narrow screens.',
    designer: { group: 'Containers', icon: 'row', prefix: 'row' }
  };

  var Column = {
    name: 'Column',
    extends: 'Container',
    description: 'A column in a Row. Width is in twelfths of the row; 0 shares the space evenly.',
    properties: {
      Width: { type: 'Integer', default: 0, group: 'Place', description: 'In twelfths of the row, 1 to 12; 0 shares the space evenly.' }
    },
    designer: { group: 'Containers', icon: 'column', prefix: 'col', placedIn: ['Row'] }
  };

  var Composite = {
    name: 'Composite',
    extends: 'Container',
    scope: true,
    description: 'A control made of other controls, which are its own members. The base for controls defined in scripts.',
    designer: { group: 'Containers', icon: 'composite' }
  };

  /* ---- Layout: columns and rows ------------------------------------------- */

  /*
   * The container Layout: columns and rows, whose controls fill cells or have an exact place.
   *
   *   Layout layMain
   *       Columns = "200, *"
   *       ListBox lstNotes
   *           Cell = "A1:A2"
   *       End ListBox
   *       Button btnHelp
   *           X = "90%"
   *           Y = 5
   *       End Button
   *   End Layout
   */

  function columnLetter(number) {
    return String.fromCharCode(64 + number);
  }

  /**
   * "200, *, 2*, 25%, Auto" as a list of sizes, each { kind, value }: kind is "pixels",
   * "percent", "share" or "auto", and value the number that goes with it (none for auto).
   */
  function tracks(where, written) {
    if (written.trim() === '') return [];
    var items = written.split(',').map(function (item) { return item.trim(); });
    return items.map(function (item) {
      var m;
      if ((m = /^([0-9]+(?:\.[0-9]+)?)$/.exec(item))) return { kind: 'pixels', value: Number(m[1]) };
      if ((m = /^([0-9]+(?:\.[0-9]+)?)\s*%$/.exec(item))) return { kind: 'percent', value: Number(m[1]) };
      if ((m = /^([0-9]+(?:\.[0-9]+)?)?\s*\*$/.exec(item)) && m[1] !== '0') return { kind: 'share', value: Number(m[1] || 1) };
      if (/^auto$/i.test(item)) return { kind: 'auto' };
      return fail('E_VALUE', where + ': "' + item + '" is not a size. Use pixels (200), a percentage (25%), Auto, or a share (* or 2*), separated by commas.');
    });
  }

  function isExact(child) {
    return child.X !== '' || child.Y !== '';
  }

  function columnCount(layout) {
    var declared = tracks(layout.Name + '.Columns', layout.Columns).length;
    return declared || layout.Controls.reduce(function (most, child) {
      return child.Cell ? Math.max(most, F.parseCell(child.Cell).right) : most;
    }, 1);
  }

  function checkCell(layout, child, columns) {
    if (!child.Cell || !columns) return;
    if (F.parseCell(child.Cell).right > columns) {
      fail('E_VALUE', child.Name + '.Cell is ' + child.Cell + ', but ' + layout.Name + ' has ' +
        (columns === 1 ? 'only column A' : 'only the columns A to ' + columnLetter(columns)) + '.');
    }
  }

  /**
   * Where every child of a layout goes: uid -> { cell, exact, line }.
   * Children without a Cell take the next free one. "line" is the child's line when a
   * narrow screen stacks the cells; an exact place in a cell shares the line of the
   * control that fills the cell, and has no line if it is in no cell.
   */
  function arrange(layout) {
    var columns = columnCount(layout);
    var taken = {};
    var places = {};
    var children = layout.Controls.filter(function (child) { return child.Visible; });
    children.forEach(function (child) {
      var cell = child.Cell ? F.parseCell(child.Cell) : null;
      places[child._uid] = { cell: cell, exact: isExact(child), line: 0 };
      if (!cell || isExact(child)) return;
      for (var r = cell.top; r <= cell.bottom; r++) for (var c = cell.left; c <= cell.right; c++) taken[r + ':' + c] = true;
    });
    var next = 0;
    children.forEach(function (child) {
      var place = places[child._uid];
      if (place.cell || place.exact) return;
      while (taken[(Math.floor(next / columns) + 1) + ':' + (next % columns + 1)]) next++;
      var row = Math.floor(next / columns) + 1;
      var column = next % columns + 1;
      place.cell = { left: column, top: row, right: column, bottom: row };
      next++;
    });

    function holds(outer, inner) {
      return outer.left <= inner.left && outer.right >= inner.left && outer.top <= inner.top && outer.bottom >= inner.top;
    }
    var inCells = children.map(function (child) { return places[child._uid]; }).filter(function (place) { return place.cell; });
    inCells.forEach(function (place) {
      place.host = place.exact ? inCells.find(function (other) { return !other.exact && holds(other.cell, place.cell); }) || null : null;
    });
    inCells.filter(function (place) { return !place.host; })
      .sort(function (a, b) { return a.cell.top - b.cell.top || a.cell.left - b.cell.left; })
      .forEach(function (place, index) { place.line = index + 1; });
    inCells.forEach(function (place) { if (place.host) place.line = place.host.line; });
    return places;
  }

  var Layout = {
    name: 'Layout',
    extends: 'Container',
    description: 'Columns and rows. Its controls fill cells (Cell), or have an exact place (X, Y, Width, Height).',
    properties: {
      Columns: {
        type: 'String',
        default: '',
        group: 'Layout',
        description: 'The columns\' widths: pixels, percent, Auto or shares, as in "200, *, 2*". Empty: as many equal columns as the cells in use need.',
        set: function (control, value) {
          var count = tracks(control.Name + '.Columns', value).length;
          if (count > 26) fail('E_VALUE', control.Name + '.Columns: a layout can have up to 26 columns (got ' + count + ').');
          control.Controls.forEach(function (child) { checkCell(control, child, count); });
          control._values.Columns = value;
        }
      },
      Rows: {
        type: 'String',
        default: '',
        group: 'Layout',
        description: 'The rows\' heights, written like Columns. Rows beyond these are as high as their content.',
        set: function (control, value) {
          tracks(control.Name + '.Rows', value);
          control._values.Rows = value;
        }
      },
      Stack: { type: 'Boolean', default: true, group: 'Layout', description: 'Whether the cells are put one below the other on a narrow screen.' }
    },
    designer: { group: 'Containers', icon: 'layout', prefix: 'lay', defaultProperty: 'Columns' },
    place: {
      /** The properties of a control in a Layout that say where it is. */
      measures: ['Cell', 'X', 'Y', 'Width', 'Height'],
      check: function (layout, child) { checkCell(layout, child, tracks(layout.Name + '.Columns', layout.Columns).length); },
      /** The sizes of the columns or rows as written ("200, *"), read; see tracks above. */
      tracks: tracks,
      /** How many columns the layout has: those declared, or as many as the cells in use need. */
      columns: columnCount,
      arrange: arrange
    }
  };

  /* ---- Tabs and split panes ----------------------------------------------- */

  /*
   * Tabs: sheets one behind the other, each a Tab with a caption to choose it by.
   * SplitPane: two controls with a divider between them that the user can move.
   *
   *   Tabs tabsMain
   *       Tab tabFirst
   *           Caption = "First"
   *       End Tab
   *   End Tabs
   */

  /** Makes a container refuse what it is not meant to hold; "check" gets the type and fails if it must. */
  function checkAdd(control, check) {
    var add = control.Add;
    control.Add = function (typeName) {
      var registry = control._registry;
      var type = registry.type(String(typeName));
      if (!type && typeof registry.resolve === 'function') type = registry.resolve(String(typeName));
      if (type) check(type);
      return add.apply(control, arguments);
    };
  }

  function tabsShown(tabs) {
    return tabs.Controls.filter(function (tab) { return tab.Visible; });
  }

  /** The tab in front, or null. If the one that was is gone, the one that took its place. */
  function currentTab(tabs) {
    var shown = tabsShown(tabs);
    var at = shown.findIndex(function (tab) { return tab.Name === tabs._front; });
    if (at < 0) at = Math.min(tabs._at, shown.length - 1);
    if (at < 0) return null;
    tabs._at = at;
    tabs._front = shown[at].Name;
    return shown[at];
  }

  var Tabs = {
    name: 'Tabs',
    extends: 'Container',
    description: 'Sheets one behind the other, with a row of captions to choose from.',
    properties: {
      Current: {
        type: 'String',
        group: 'Content',
        description: 'The name of the tab in front, or "" if there is none.',
        get: function (control) {
          var tab = currentTab(control);
          return tab ? tab.Name : '';
        },
        set: function (control, value) {
          var tab = tabsShown(control).find(function (t) { return t.Name.toLowerCase() === value.toLowerCase(); });
          if (!tab) fail('E_VALUE', control.Name + '.Current must be the name of one of its visible tabs (got "' + value + '").');
          control._front = tab.Name;
          control._at = tabsShown(control).indexOf(tab);
        }
      }
    },
    events: {
      TabChanged: { params: [], description: 'The user chose another tab.' },
      TabClose: { params: ['tab As String'], description: 'The user pressed a tab\'s close button. The tab stays until a script removes it.' }
    },
    designer: { group: 'Containers', icon: 'tabs', prefix: 'tabs', defaultEvent: 'TabChanged', contains: ['Tab'] },
    init: function (control) {
      control._front = '';
      control._at = 0;
      checkAdd(control, function (type) {
        if (!control._registry.interfaces.isA(type.name, 'Tab')) {
          fail('E_VALUE', 'Tabs "' + control.Name + '" can hold only tabs, not ' + type.name + '. Put it in a Tab.');
        }
      });
    }
  };

  var Tab = {
    name: 'Tab',
    extends: 'Container',
    description: 'One sheet of a Tabs control.',
    properties: {
      Caption: { type: 'String', default: '', group: 'Appearance', description: 'The text to choose the tab by. When empty, its name.' },
      Marked: { type: 'Boolean', default: false, group: 'Appearance', description: 'Shows a dot after the caption, for example for unsaved changes.' },
      CanClose: { type: 'Boolean', default: false, group: 'Behaviour', description: 'Shows a close button, which raises TabClose.' }
    },
    designer: { group: 'Containers', icon: 'tab', prefix: 'tab', defaultProperty: 'Caption', placedIn: ['Tabs'] },
    init: function (control) {
      var holder = control._container;
      if (holder && control._registry.interfaces.isA(holder.Type, 'Tabs')) return;
      fail('E_VALUE', 'Tab "' + control.Name + '" belongs in a Tabs control, not in ' + (holder ? holder.Type + ' "' + holder.Name + '"' : 'a place of its own') + '.');
    }
  };

  var PERCENT = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/;

  var SplitPane = {
    name: 'SplitPane',
    extends: 'Container',
    description: 'Two controls with a divider between them that the user can move.',
    properties: {
      Direction: { type: 'String', default: 'Horizontal', choices: ['Horizontal', 'Vertical'], group: 'Layout', description: 'Horizontal: side by side. Vertical: one above the other.' },
      Sized: { type: 'String', default: 'First', choices: ['First', 'Second'], group: 'Layout', description: 'Which of the two has the size in Position. The other takes the rest.' },
      Position: {
        type: 'Variant',
        default: '50%',
        group: 'Layout',
        description: 'The size of that pane: pixels, or a percentage such as "30%".',
        set: function (control, value) {
          var percent = typeof value === 'string' ? PERCENT.exec(value) : null;
          var written = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
          var size = percent ? Number(percent[1]) : written;
          var most = percent ? 100 : 100000;
          if (typeof value === 'boolean' || value === null || !(size >= 0 && size <= most)) {
            fail('E_VALUE', control.Name + '.Position must be a number of pixels, or a percentage such as "30%" (got ' + F.describeValue(value) + ').');
          }
          control._values.Position = percent ? size + '%' : size;
        }
      },
      MinSize: { type: 'Integer', default: 60, group: 'Layout', description: 'How small, in pixels, the user can make a pane.' }
    },
    events: {
      Resized: { params: [], description: 'The user moved the divider. Position has the new size.' }
    },
    designer: { group: 'Containers', icon: 'splitpane', prefix: 'spl', defaultEvent: 'Resized', atMost: 2 },
    init: function (control) {
      checkAdd(control, function () {
        if (control.Controls.length >= 2) {
          fail('E_VALUE', 'SplitPane "' + control.Name + '" holds two controls and is full. To put more in a pane, put a container there.');
        }
      });
    }
  };

  /* ---- Controls ----------------------------------------------------------- */

  var Label = {
    name: 'Label',
    description: 'Text.',
    properties: {
      Caption: { type: 'String', default: '', group: 'Appearance', editor: 'multiline', description: 'The text.' },
      Style: { type: 'String', default: 'text', group: 'Appearance', choices: ['text', 'heading', 'subheading', 'muted'], description: 'How the text looks.' }
    },
    designer: { group: 'Standard', icon: 'label', defaultProperty: 'Caption' }
  };

  /** An input whose Value is its Text. */
  var TEXT_VALUE = {
    type: 'String',
    group: 'Content',
    description: 'The same as Text.',
    get: function (control) { return control.Text; },
    set: function (control, value) { control.Text = value; }
  };

  var TextBox = {
    name: 'TextBox',
    extends: 'Input',
    description: 'A box the user types into.',
    properties: {
      Text: { type: 'String', default: '', group: 'Content', editor: 'multiline', description: 'What the box holds.' },
      Value: TEXT_VALUE,
      Label: { type: 'String', default: '', group: 'Appearance', description: 'A caption above the box.' },
      Placeholder: { type: 'String', default: '', group: 'Appearance', description: 'Greyed text shown while the box is empty.' },
      Multiline: { type: 'Boolean', default: false, group: 'Behaviour', description: 'Several lines instead of one.' },
      Rows: { type: 'Integer', default: 4, group: 'Appearance', description: 'Height in lines, when Multiline.' },
      Password: { type: 'Boolean', default: false, group: 'Behaviour', description: 'Shows dots instead of the characters.' }
    },
    events: { Enter: { params: [], description: 'The user pressed Enter.' } },
    designer: { group: 'Standard', icon: 'textbox', defaultProperty: 'Text' }
  };

  /* ---- Numbers and dates ---------------------------------------------------- */

  function roundTo(number, decimals) {
    return decimals === '' ? number : Number(number.toFixed(decimals));
  }

  var NumberBox = {
    name: 'NumberBox',
    extends: 'Input',
    description: 'A box for a number.',
    properties: {
      Value: {
        type: 'Variant',
        default: null,
        group: 'Content',
        description: 'The number, or Empty.',
        get: function (control) { return control._number; },
        set: function (control, value) {
          var number = value === null || value === undefined ? undefined : (typeof value === 'string' ? F.parseNumber(value) : value);
          if (number !== undefined && !(typeof number === 'number' && isFinite(number))) fail('E_VALUE', control.Name + '.Value must be a number (got ' + F.describeValue(value) + ').');
          control._number = number;
          control._entry = number === undefined ? '' : String(number);
        }
      },
      Label: { type: 'String', default: '', group: 'Appearance', description: 'A caption above the box.' },
      Placeholder: { type: 'String', default: '', group: 'Appearance', description: 'Greyed text shown while the box is empty.' },
      Min: F.limitProperty('Min', function () { return 'Number'; }, 'The lowest number allowed; "" for no limit.'),
      Max: F.limitProperty('Max', function () { return 'Number'; }, 'The highest number allowed; "" for no limit.'),
      Decimals: {
        type: 'Variant', default: '', group: 'Input', description: 'What is typed is rounded to this many decimals; "" to keep all.',
        set: function (control, value) {
          var number = value === null || value === undefined || value === '' ? '' : Number(value);
          if (number !== '' && !(number >= 0 && number <= 15 && Math.floor(number) === number)) fail('E_VALUE', control.Name + '.Decimals must be a whole number from 0 to 15, or "" (got ' + F.describeValue(value) + ').');
          control._values.Decimals = number;
        }
      },
      Increment: { type: 'Double', default: 1, group: 'Input', description: 'What the arrow keys add or take off.' },
      NumberFormat: { type: 'String', default: '', group: 'Appearance', description: 'How the number is shown when the user is not in the box, in the patterns of the function Format, such as "#,##0.00".' }
    },
    designer: { group: 'Standard', icon: 'numberbox', prefix: 'num', defaultProperty: 'Value' },
    init: function (control) {
      control._number = undefined;
      control._entry = '';          // as typed
      /** What the user typed: called by what draws the box. */
      control._enter = function (typed) {
        var number = F.parseNumber(typed);
        control._entry = String(typed);
        control._number = number === undefined || number !== number ? undefined : roundTo(number, control.Decimals);
        control.fire('Change');
      };
      control._compared = function () { return control._number === undefined ? control._entry.trim() : control._number; };
      control._ownError = function () {
        if (control._number === undefined) return control._entry.trim() === '' ? '' : 'Enter a number.';
        return F.outOfRange(control._number, control.Min, control.Max);
      };
    }
  };

  var DateBox = {
    name: 'DateBox',
    extends: 'Input',
    description: 'A box for a date, with a calendar.',
    properties: {
      Value: {
        type: 'Variant',
        default: null,
        group: 'Content',
        description: 'The date, or Empty.',
        get: function (control) { return control._date; },
        set: function (control, value) {
          var date = value === null || value === undefined ? undefined : (typeof value === 'string' ? F.parseDate(value) : value);
          if (date !== undefined && !(date instanceof Date && !isNaN(date))) fail('E_VALUE', control.Name + '.Value must be a date (got ' + F.describeValue(value) + ').');
          if (date && /T/.test(F.isoDate(date))) date = new Date(date.getFullYear(), date.getMonth(), date.getDate());
          control._date = date;
          control._unfinished = false;
        }
      },
      Label: { type: 'String', default: '', group: 'Appearance', description: 'A caption above the box.' },
      Min: F.limitProperty('Min', function () { return 'Date'; }, 'The first date allowed; "" for no limit.'),
      Max: F.limitProperty('Max', function () { return 'Date'; }, 'The last date allowed; "" for no limit.')
    },
    designer: { group: 'Standard', icon: 'datebox', prefix: 'dat', defaultProperty: 'Value' },
    init: function (control) {
      control._date = undefined;
      control._unfinished = false;  // the user has filled in only a part of the date
      /** What the user entered: called by what draws the box. */
      control._enter = function (typed, unfinished) {
        var date = F.parseDate(typed);
        control._date = date || undefined;
        control._unfinished = !!unfinished || date === null;
        control.fire('Change');
      };
      control._compared = function () { return control._unfinished ? 'unfinished' : control._date; };
      control._ownError = function () {
        if (control._unfinished) return 'Enter a date.';
        return control._date ? F.outOfRange(control._date, control.Min, control.Max) : '';
      };
    }
  };

  var Button = {
    name: 'Button',
    description: 'A command button.',
    properties: {
      Caption: { type: 'String', default: '', group: 'Appearance', description: 'The text on the button.' },
      Style: { type: 'String', default: 'primary', group: 'Appearance', choices: STYLES.concat(STYLES.map(function (s) { return 'outline-' + s; }), ['link']), description: 'The look of the button.' }
    },
    designer: { group: 'Standard', icon: 'button', defaultProperty: 'Caption' }
  };

  var CheckBox = {
    name: 'CheckBox',
    extends: 'Input',
    description: 'A box the user ticks.',
    properties: {
      Caption: { type: 'String', default: '', group: 'Appearance', description: 'The text beside the box.' },
      Value: { type: 'Boolean', default: false, group: 'Content', description: 'True when ticked.' }
    },
    events: { Click: [] },
    designer: { group: 'Standard', icon: 'checkbox', prefix: 'chk', defaultEvent: 'Click', defaultProperty: 'Caption' }
  };

  /** The members a ComboBox and a ListBox share, named as in Visual Basic. */
  function listMembers() {
    function select(control, index) {
      control._values.ListIndex = index;
    }
    return {
      properties: {
        List: {
          type: 'Array',
          default: [],
          group: 'Content',
          editor: 'list',
          description: 'The items, as a list of text.',
          set: function (control, value) {
            control._values.List = Object.freeze(value.map(String));
            if (control._values.ListIndex >= value.length) select(control, -1);
          }
        },
        ListIndex: {
          type: 'Integer',
          default: -1,
          group: 'Content',
          description: 'Position of the selected item, from 0; -1 when nothing is selected.',
          set: function (control, value) {
            if (value < -1 || value >= control._values.List.length) {
              fail('E_VALUE', control.Name + '.ListIndex must be from -1 to ' + (control._values.List.length - 1) + ' (got ' + value + ').');
            }
            select(control, value);
          }
        },
        ListCount: { type: 'Integer', readOnly: true, group: 'Content', description: 'The number of items.', get: function (control) { return control._values.List.length; } },
        Value: TEXT_VALUE,
        Text: {
          type: 'String',
          group: 'Content',
          description: 'The selected item\'s text, or "" when nothing is selected. Setting it selects the first item with that text.',
          get: function (control) {
            var index = control._values.ListIndex;
            return index < 0 ? '' : control._values.List[index];
          },
          set: function (control, value) {
            select(control, control._values.List.indexOf(value));
          }
        }
      },
      methods: {
        AddItem: {
          params: ['item As String', 'Optional index As Integer'],
          description: 'Adds an item at the end, or before the item at an index.',
          call: function (item, index) {
            var list = this._values.List.slice();
            var at = index === undefined || index === null ? list.length : Number(index);
            if (!(at >= 0 && at <= list.length)) fail('E_VALUE', this.Name + '.AddItem: index must be from 0 to ' + list.length + '.');
            list.splice(at, 0, String(item));
            var selected = this._values.ListIndex;
            this._values.List = Object.freeze(list);
            if (selected >= at) select(this, selected + 1);
            this._registry.emit('change', this, 'List');
          }
        },
        RemoveItem: {
          params: ['index As Integer'],
          description: 'Takes out the item at an index, counted from 0.',
          call: function (index) {
            var list = this._values.List.slice();
            var at = Number(index);
            if (!(at >= 0 && at < list.length)) fail('E_VALUE', this.Name + '.RemoveItem: there is no item ' + index + '.');
            list.splice(at, 1);
            var selected = this._values.ListIndex;
            this._values.List = Object.freeze(list);
            if (selected === at) select(this, -1);
            else if (selected > at) select(this, selected - 1);
            this._registry.emit('change', this, 'List');
          }
        },
        Clear: { description: 'Removes all items.', call: function () { this.List = []; } }
      },
      events: { Click: [] }
    };
  }

  var comboMembers = listMembers();
  var ComboBox = {
    name: 'ComboBox',
    extends: 'Input',
    description: 'A drop-down list to choose one item from.',
    properties: Object.assign({ Label: { type: 'String', default: '', group: 'Appearance', description: 'A caption above the list.' } }, comboMembers.properties),
    methods: comboMembers.methods,
    events: comboMembers.events,
    designer: { group: 'Standard', icon: 'combobox', defaultEvent: 'Click', defaultProperty: 'List' }
  };

  var listBoxMembers = listMembers();
  var ListBox = {
    name: 'ListBox',
    extends: 'Input',
    description: 'A list to choose one item from.',
    properties: listBoxMembers.properties,
    methods: listBoxMembers.methods,
    events: Object.assign({ DblClick: [] }, listBoxMembers.events),
    designer: { group: 'Standard', icon: 'listbox', defaultEvent: 'Click', defaultProperty: 'List' }
  };

  /* ---- Tree --------------------------------------------------------------- */

  function parentPath(path) {
    return path.indexOf('/') < 0 ? '' : path.slice(0, path.lastIndexOf('/'));
  }

  /** A path as the tree keeps it, without "/" at its ends. */
  function plainPath(path) {
    return String(path).replace(/^\/+|\/+$/g, '');
  }

  /** The items of a tree by path, in their order: { path, text, branch, children }. "" is the root. */
  function buildNodes(items) {
    var nodes = new Map([['', { path: '', branch: true, children: [] }]]);
    function node(path, branch) {
      var found = nodes.get(path);
      if (!found) {
        found = { path: path, text: path.slice(path.lastIndexOf('/') + 1), branch: false, children: [] };
        nodes.set(path, found);
        node(parentPath(path), true).children.push(found);
      }
      if (branch) found.branch = true;
      return found;
    }
    items.forEach(function (item) {
      if (plainPath(item)) node(plainPath(item), /\/$/.test(item));
    });
    return nodes;
  }

  /** What a tree keeps besides its properties: its items by path, the open branches, the selected path. */
  function treeState(tree) {
    if (!tree._tree) tree._tree = { nodes: buildNodes([]), open: new Set(), selected: '', rows: null };
    return tree._tree;
  }

  function treeNode(tree, path) {
    var found = treeState(tree).nodes.get(plainPath(path));
    if (!found || !found.path) fail('E_NOT_FOUND', tree.Name + ' has no item "' + path + '".');
    return found;
  }

  /** Opens or closes a branch. Returns whether that changed anything. */
  function setOpen(tree, node, open) {
    var state = treeState(tree);
    if (!node.branch || state.open.has(node.path) === open) return false;
    if (open) state.open.add(node.path);
    else state.open.delete(node.path);
    // What is selected does not disappear into a closed branch.
    if (!open && state.selected.indexOf(node.path + '/') === 0) state.selected = node.path;
    state.rows = null;
    return true;
  }

  /** Opens the branches that lead to an item. */
  function revealItem(tree, path) {
    var state = treeState(tree);
    for (var at = parentPath(path); at; at = parentPath(at)) setOpen(tree, state.nodes.get(at), true);
  }

  /**
   * The items of a tree that are on screen, top to bottom: those whose branches are all open.
   * Each is { path, text, level, branch, open, filled }; "filled" says a branch has items in it.
   * For whoever draws a tree.
   */
  F.treeRows = function (tree) {
    var state = treeState(tree);
    if (!state.rows) {
      state.rows = [];
      (function walk(node, level) {
        node.children.forEach(function (child) {
          var open = state.open.has(child.path);
          state.rows.push({ path: child.path, text: child.text, level: level, branch: child.branch, open: open, filled: child.children.length > 0 });
          if (open) walk(child, level + 1);
        });
      })(state.nodes.get(''), 1);
    }
    return state.rows;
  };

  var Tree = {
    name: 'Tree',
    description: 'Items in branches that open and close, such as the files of a folder.',
    properties: {
      Items: {
        type: 'Array',
        default: [],
        group: 'Content',
        editor: 'list',
        description: 'The items as paths, such as "pages/about.html". One that ends in "/" is a branch even with nothing in it.',
        set: function (control, value) {
          var state = treeState(control);
          control._values.Items = Object.freeze(value.map(String));
          state.nodes = buildNodes(control._values.Items);
          state.rows = null;
          // A branch that was open and is still there stays open, and so does what was selected.
          Array.from(state.open).forEach(function (path) {
            var node = state.nodes.get(path);
            if (!node || !node.branch) state.open.delete(path);
          });
          if (!state.nodes.has(state.selected)) state.selected = '';
        }
      },
      Selected: {
        type: 'String',
        group: 'Content',
        description: 'The path of the selected item, or "". Setting it opens the branches that lead to it.',
        get: function (control) { return treeState(control).selected; },
        set: function (control, value) {
          var path = value === '' ? '' : treeNode(control, value).path;
          revealItem(control, path);
          treeState(control).selected = path;
        }
      }
    },
    methods: {
      Expand: {
        params: ['path As String'],
        description: 'Opens a branch, and those that lead to it.',
        call: function (path) {
          var node = treeNode(this, path);
          revealItem(this, node.path);
          setOpen(this, node, true);
          this._registry.emit('change', this, 'Items');
        }
      },
      Collapse: {
        params: ['path As String'],
        description: 'Closes a branch.',
        call: function (path) {
          if (setOpen(this, treeNode(this, path), false)) this._registry.emit('change', this, 'Items');
        }
      },
      IsBranch: {
        params: ['path As String'],
        returns: 'Boolean',
        description: 'Whether the item can hold others.',
        call: function (path) { return treeNode(this, path).branch; }
      }
    },
    events: {
      ItemSelected: { params: ['path As String'], description: 'The user went to another item.' },
      ItemOpened: { params: ['path As String'], description: 'The user double-clicked an item that is not a branch, or pressed Enter on it.' }
    },
    designer: { group: 'Standard', icon: 'tree', prefix: 'tre', defaultEvent: 'ItemOpened', defaultProperty: 'Items' }
  };

  var Alert = {
    name: 'Alert',
    description: 'A message in a coloured box.',
    properties: {
      Text: { type: 'String', default: '', group: 'Content', editor: 'multiline', description: 'The message.' },
      Style: { type: 'String', default: 'info', group: 'Appearance', choices: STYLES, description: 'The colour.' }
    },
    designer: { group: 'Standard', icon: 'alert', prefix: 'alt', defaultProperty: 'Text' }
  };

  /* ---- The property grid ------------------------------------------------------ */

  /* The types of the language a line of the list can show; a member of any other type is an object, and is left out. */
  var LISTED_TYPES = /^(Variant|Byte|Integer|Long|Single|Double|Currency|Boolean|String|Date)$/;

  /** Whether a value fits a line: text, a number, a date, True or False, nothing, or a list of those. */
  function isListed(value) {
    if (Array.isArray(value)) return value.every(function (item) { return !Array.isArray(item) && isListed(item); });
    return value === null || value === undefined || typeof value !== 'object' || value instanceof Date;
  }

  /** The Runtime of the program, which knows the objects of the script. */
  function runtimeOf(grid) {
    var runtime = typeof grid._registry.runtime === 'function' ? grid._registry.runtime() : null;
    if (!runtime) fail('E_FORMS', 'An object of the script is read by the Runtime of the program, and this forms runtime has not made one yet.');
    return runtime;
  }

  function isScriptObject(value) {
    return value instanceof root.BasicScript.Instance;
  }

  /** The type of the language a value of a host has. */
  function typeOfValue(value) {
    if (Array.isArray(value)) return 'Array';
    if (value instanceof Date) return 'Date';
    if (typeof value === 'boolean') return 'Boolean';
    if (typeof value === 'number') return 'Double';
    return typeof value === 'string' ? 'String' : 'Variant';
  }

  /**
   * What a PropertyGrid lists: the entries of its Target, or what Properties holds.
   *
   *   entries()             the entries as they are now: objects with Name, Value, Type and more
   *   change(name, value)   the user gave a property another value; a promise
   *   reset(name)           the user set a property back to its usual value; a promise
   *   read()                reads again what only the script can say; a promise
   *   methods()             the methods of the target that are meant to be called from outside
   *   call(name)            the user called one of them; a promise
   *
   * A property of an object of the script is read and assigned by running the script, which
   * takes a moment: read() keeps what it found, and entries() shows that.
   */
  class Listing {
    constructor(grid) {
      this.grid = grid;
      this.errors = new Map();      // name -> why the last value was refused
      this.found = new Map();       // name -> what Property Get of the script gave
      this.reading = 0;             // counts the readings, so that an old one does not overwrite a new one
      this.failed = new Map();      // name of a method -> why its last call ended in an error
      this.running = new Set();     // the names of the methods that are being called now
    }

    /** Another target: nothing said of the last one counts. */
    begin() {
      this.errors = new Map();
      this.found = new Map();
      this.failed = new Map();
      this.running = new Set();
      this.reading++;
    }

    entries() {
      var target = this.grid._values.Target;
      if (!target) return this.given();
      if (target instanceof F.Control) return this.ofControl(target);
      return isScriptObject(target) ? this.ofScript(target) : this.ofHost(target);
    }

    /**
     * What Properties holds: plain objects as they are, objects of the script by their public
     * variables. A script cannot name a variable Type, so there the type is that of the value.
     */
    given() {
      var grid = this.grid;
      return grid._values.Properties.map(function (item) {
        if (!isScriptObject(item)) return item;
        var runtime = runtimeOf(grid);
        var entry = {};
        runtime.fieldNames(item).forEach(function (name) { entry[name] = runtime.peek(item, name); });
        if (entry.Type === undefined) entry.Type = typeOfValue(entry.Value);
        return entry;
      });
    }

    ofControl(control) {
      var errors = this.errors;
      var about = control._registry.describe(control.Type);
      var entries = [];
      about.properties.forEach(function (p) {
        if (p.readOnly || p.type === 'Object') return;
        var value = control[p.name];
        if (!isListed(value)) return;
        entries.push({
          Name: p.name, Group: p.group, Type: p.type, Value: value, Choices: p.choices, Editor: p.editor, Description: p.description,
          IsSet: p.default !== undefined && !F.deepEqual(value, p.default), CanReset: p.default !== undefined, Error: errors.get(p.name) || ''
        });
      });
      return entries;
    }

    /** The members of a script's object that are shown: public variables, and properties that take no arguments. */
    listed(target) {
      return runtimeOf(this.grid).members(target).filter(function (member) {
        if (member.kind !== 'field' && member.kind !== 'property') return false;
        if (member.parameters !== 0 || !member.canRead) return false;
        return /\(\)$/.test(member.type) || LISTED_TYPES.test(member.type);
      });
    }

    ofScript(target) {
      var self = this;
      var runtime = runtimeOf(this.grid);
      var entries = [];
      this.listed(target).forEach(function (member) {
        var value;
        var error = self.errors.get(member.name) || '';
        if (member.kind === 'field') {
          value = runtime.peek(target, member.name);
        } else {
          var found = self.found.get(member.name) || {};
          value = found.value;
          error = error || found.error || '';
        }
        if (!isListed(value)) return;
        var entry = { Name: member.name, Type: /\(\)$/.test(member.type) ? 'Array' : member.type, Value: value, Error: error };
        if (!member.canWrite) {
          entry.IsFixed = true;
          entry.Text = Array.isArray(value) ? value.join(', ') : F.text(value instanceof Date ? F.isoDate(value) : value);
        }
        entries.push(entry);
      });
      return entries;
    }

    ofHost(target) {
      var errors = this.errors;
      var entries = [];
      for (var name in target) {
        if (name.charAt(0) === '_') continue;
        var value = target[name];
        if (typeof value === 'function' || !isListed(value)) continue;
        entries.push({ Name: name, Type: typeOfValue(value), Value: value, Error: errors.get(name) || '' });
      }
      return entries;
    }

    /** Runs each Property Get of a script's object, and says when the list has more to show. */
    read() {
      var self = this;
      var grid = this.grid;
      var target = grid._values.Target;
      if (!isScriptObject(target)) return Promise.resolve();
      var runtime = runtimeOf(grid);
      var reading = ++this.reading;
      var found = new Map();
      var properties = this.listed(target).filter(function (member) { return member.kind === 'property'; });
      var chain = Promise.resolve();
      properties.forEach(function (member) {
        chain = chain.then(function () {
          return runtime.get(target, member.name);
        }).then(function (value) {
          found.set(member.name, { value: value });
        }, function (error) {
          found.set(member.name, { error: error.message });
        });
      });
      return chain.then(function () {
        if (reading !== self.reading) return;
        self.found = found;
        if (properties.length) grid._registry.emit('change', grid, 'Target');
      });
    }

    /** Gives the target the value. Resolves to whether it took it; why not is the entry's Error. */
    assign(name, value) {
      var self = this;
      var grid = this.grid;
      var target = grid._values.Target;
      this.errors.delete(name);
      var done;
      try {
        if (!isScriptObject(target)) {
          target[name] = value;
          done = Promise.resolve();
        } else {
          var member = this.listed(target).find(function (m) { return m.name === name; });
          if (member && member.kind === 'field') done = Promise.resolve(runtimeOf(grid).poke(target, name, value));
          else done = runtimeOf(grid).set(target, name, value);
        }
      } catch (error) {
        done = Promise.reject(error);
      }
      return done.then(function () {
        return true;
      }, function (error) {
        self.errors.set(name, error.message);
        return false;
      }).then(function (isTaken) {
        // One property of a script's object may follow from another.
        return self.read().then(function () {
          grid._registry.emit('change', grid, 'Target');
          return isTaken;
        });
      });
    }

    /**
     * The methods of the target that are meant to be called from outside: objects with Name,
     * Description, Error and IsRunning. A control has those its type marks; an object of the
     * script its Automatable Subs, whatever their access. An object of a host has none: it
     * cannot say which of its functions takes no arguments and gives nothing back.
     */
    methods() {
      var self = this;
      var target = this.grid._values.Target;
      var found = [];
      if (target instanceof F.Control) {
        target._registry.describe(target.Type).methods.forEach(function (method) {
          if (method.automatable) found.push({ Name: method.name, Description: method.description });
        });
      } else if (isScriptObject(target)) {
        runtimeOf(this.grid).members(target).forEach(function (member) {
          if (member.kind === 'method' && member.isAutomatable) found.push({ Name: member.name, Description: '' });
        });
      }
      found.forEach(function (entry) {
        entry.Error = self.failed.get(entry.Name) || '';
        entry.IsRunning = self.running.has(entry.Name);
      });
      return found;
    }

    /** Calls a method of the list. Resolves to whether it ended well; why not is the entry's Error. */
    call(name) {
      var self = this;
      var grid = this.grid;
      var target = grid._values.Target;
      var entry = this.methods().find(function (method) { return method.Name === name; });
      if (!entry || entry.IsRunning) return Promise.resolve(false);
      this.failed.delete(name);
      this.running.add(name);
      grid._registry.emit('change', grid, 'Target');
      var done;
      try {
        done = Promise.resolve(isScriptObject(target) ? runtimeOf(grid).invoke(target, name, []) : target[name]());
      } catch (error) {
        done = Promise.reject(error);
      }
      return done.then(function () {
        return true;
      }, function (error) {
        if (grid._values.Target === target) self.failed.set(name, error.message);
        return false;
      }).then(function (isDone) {
        self.running.delete(name);
        // What the method changed is read again, and seen.
        return self.read().then(function () {
          grid._registry.emit('change', grid, 'Target');
          if (isDone) return grid.fire('MethodCalled', name);
        }).then(function () {
          return isDone;
        });
      });
    }

    change(name, value) {
      var grid = this.grid;
      if (!grid._values.Target) return grid.fire('PropertyChanged', name, value);
      return this.assign(name, value).then(function (isTaken) {
        if (isTaken) return grid.fire('PropertyChanged', name, value);
      });
    }

    reset(name) {
      var grid = this.grid;
      var target = grid._values.Target;
      if (!target) return grid.fire('PropertyReset', name);
      if (!(target instanceof F.Control)) return Promise.resolve();
      var property = target._type.properties.get(name);
      return this.assign(name, property.default).then(function (isTaken) {
        if (isTaken) return grid.fire('PropertyReset', name);
      });
    }
  }

  var PropertyGrid = {
    name: 'PropertyGrid',
    description: 'Names and values in a list, each with the editor that fits it.',
    properties: {
      Target: {
        type: 'Object',
        group: 'Content',
        description: 'The object whose properties are shown and changed: a control, an object of the script, or one the program hands over. Nothing: what Properties holds.',
        set: function (grid, value) {
          var isObject = value !== null && value !== undefined && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date);
          if (value !== null && value !== undefined && !isObject) fail('E_VALUE', grid.Name + '.Target must be an object (got ' + F.describeValue(value) + ').');
          if (isScriptObject(value)) runtimeOf(grid);
          grid._values.Target = value || null;
          grid._listing.begin();
          grid._listing.read();
        }
      },
      Properties: {
        type: 'Array',
        default: [],
        group: 'Content',
        description: 'What to show when there is no Target: objects with Name, Value, Type and more.',
        set: function (grid, value) {
          value.forEach(function (entry) {
            var name = isScriptObject(entry) && runtimeOf(grid).hasMember(entry, 'Name') ? runtimeOf(grid).peek(entry, 'Name') : (entry ? entry.Name : undefined);
            if (typeof name !== 'string') fail('E_VALUE', grid.Name + '.Properties takes objects that have a Name.');
          });
          grid._values.Properties = value;
        }
      }
    },
    events: {
      PropertyChanged: { params: ['name As String', 'value'], description: 'The user gave a property another value. The Target, if there is one, already has it.' },
      PropertyReset: { params: ['name As String'], description: 'The user set a property back to its usual value.' },
      PropertyOpened: { params: ['name As String'], description: 'The user clicked a value that cannot be changed here.' },
      MethodCalled: { params: ['name As String'], description: 'A method the user called from the list has finished without an error.' }
    },
    designer: { group: 'Standard', icon: 'propertygrid', prefix: 'prg', defaultEvent: 'PropertyChanged' },
    init: function (grid) {
      grid._values.Target = null;
      grid._listing = new Listing(grid);
    }
  };

  F.PAGE = PAGE;
  F.palette = [FormPage, Panel, Row, Column, Composite, Layout, Tabs, Tab, SplitPane, Label, TextBox, NumberBox, DateBox, Button, CheckBox, ComboBox, ListBox, Tree, Alert, PropertyGrid];
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
/*
 * BasicScript forms: the grid and the table, control types of the default palette.
 *
 *   Grid          cells by row and column number, holding whatever is put in them
 *   Table         records in named columns: kinds, checks, formulas, totals, sorting
 *   TableColumn   a column of a Table, written inside it
 *
 *   Table tblOrders
 *       TableColumn colQty
 *           Kind = "Number"
 *       End TableColumn
 *   End Table
 *
 * This file is what a grid holds and everything that can be done to it. It knows nothing of
 * the screen, so it works and is tested without one; forms/view.js draws it and turns keys,
 * mouse and clipboard into calls on it.
 *
 * In Content a "record" is one row: { cells, marks, failed }, each by the column's slot (a
 * number that never changes). Records are in the order of their row numbers; "view" is the
 * order on screen when the user has sorted. A "pos" is a position on screen, from 0; a row
 * number, as scripts see it, counts from 1. A mark says what is wrong with a cell:
 * { text, problem, note }.
 *
 *   BasicScript.forms.Indexed    something a script reads and assigns by place: grid.Cells(row, column)
 *   BasicScript.forms.Content    what a grid holds
 *
 * A column's width is the Width every control has: a number of pixels, or nothing to share
 * what is left.
 *
 * A formula of a column is worked out by whoever the controls belong to: the forms runtime
 * gives its ControlRegistry "formula" and "format" (forms/forms.js), which use the program's
 * own Runtime.
 *
 * This is the first half of WebStarter's plugins/page.grid.js, with the names, properties,
 * methods and events of its Grid, Table and TableColumn as they are there.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var F = B.forms;
  var fail = F.fail;

  var REQUIRED = 'This is required.';
  var KINDS = ['Text', 'Number', 'Money', 'Date', 'Check', 'Choice'];
  var TOTALS = ['', 'Sum', 'Average', 'Count', 'Min', 'Max'];
  var UNDO_LIMIT = 200;
  var money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

  function isNumeric(kind) {
    return kind === 'Number' || kind === 'Money';
  }

  /** fn() now, or when the promise before it resolves. */
  function after(promise, fn) {
    return promise ? promise.then(fn) : fn();
  }

  /* ---- Indexed: what a script reaches by place ---------------------------------- */

  /**
   * Something reached by place, which scripts write as obj.Cells(row, column), both to read
   * and to assign. read(...places) and write([...places], value) do the work. A program in
   * JavaScript calls Get(...places) and Set(...places, value).
   */
  function Indexed(read, write) {
    this.Get = read;
    this.Set = function () {
      var places = Array.prototype.slice.call(arguments);
      return write(places.slice(0, -1), places[places.length - 1]);
    };
    // The engine asks a value from outside by these when a script writes parentheses after it.
    this[B.hostCall] = function (places) { return read.apply(null, places); };
    this[B.hostLet] = function (places, value) { return write(places, value); };
    Object.freeze(this);
  }

  /* ---- Text: the form cells have in Value and on the clipboard ------------------- */

  /** Text that is a number, a date or True or False as that value; any other text as it is. */
  function guess(text) {
    if (/^-?(0|[1-9][0-9]*)(\.[0-9]+)?(e[+-]?[0-9]+)?$/i.test(text)) return Number(text);
    if (text === 'True' || text === 'False') return text === 'True';
    if (/^[0-9]{1,4}[-/.][0-9]{1,2}[-/.][0-9]{1,4}/.test(text) && /[0-9]{4}/.test(text)) {
      var date = F.parseDate(text);
      if (date) return date;
    }
    return text;
  }

  /** A value as plain text that reads back as the same value. */
  function plain(value) {
    if (value === undefined) return '';
    if (value instanceof Date) return F.isoDate(value);
    if (typeof value === 'boolean') return value ? 'True' : 'False';
    return String(value);
  }

  function quote(text) {
    return '"' + text.replace(/"/g, '""') + '"';
  }

  /** One cell for Value or the clipboard, as a spreadsheet writes it: in quotes if it would break the lines. */
  function field(text) {
    return /^"|[\t\r\n]/.test(text) ? quote(text) : text;
  }

  /** The reverse: rows of { text, quoted }. */
  function readFields(text) {
    if (text.indexOf('"') < 0) {
      return text.split(/\r\n|\r|\n/).map(function (line) {
        return line.split('\t').map(function (cell) { return { text: cell, quoted: false }; });
      });
    }
    var rows = [[]];
    var pattern = /(?:"((?:[^"]|"")*)"(?=[\t\r\n]|$)|([^\t\r\n]*))(\t|\r\n|\r|\n|$)/g;
    for (;;) {
      var m = pattern.exec(text);
      var quoted = m[1] !== undefined;
      rows[rows.length - 1].push({ text: quoted ? m[1].replace(/""/g, '"') : m[2], quoted: quoted });
      if (m[3] === '') return rows;
      if (m[3] !== '\t') rows.push([]);
      if (pattern.lastIndex === text.length) {       // ends in a tab or a new line: one more, empty cell
        rows[rows.length - 1].push({ text: '', quoted: false });
        return rows;
      }
    }
  }

  /** A last line with nothing in it is only the end of the line before. */
  function dropLastLine(rows) {
    var last = rows[rows.length - 1];
    if (rows.length > 1 && last.length === 1 && last[0].text === '' && !last[0].quoted) rows.pop();
    return rows;
  }

  /* ---- Cells: what a column takes ------------------------------------------------- */

  /**
   * What the user typed as { value } or, if it cannot be a value of the column's kind,
   * { value: undefined, text, problem }. A column of a Grid has the kind "".
   */
  function fromText(column, text) {
    function wrong(problem) {
      return { value: undefined, text: text, problem: problem };
    }
    var trimmed = text.trim();
    if (trimmed === '') return { value: undefined };
    var value;
    switch (column.Kind) {
      case 'Number': case 'Money':
        value = F.parseNumber(trimmed);
        return isFinite(value) ? { value: value } : wrong('Enter a number.');
      case 'Date':
        value = F.parseDate(trimmed);
        return value ? { value: value } : wrong('Enter a date.');
      case 'Check':
        if (/^(true|yes|1|-1)$/i.test(trimmed)) return { value: true };
        return /^(false|no|0)$/i.test(trimmed) ? { value: false } : wrong('Enter True or False.');
      case 'Choice':
        return { value: column.Choices.find(function (choice) { return choice.toLowerCase() === trimmed.toLowerCase(); }) || text };
      case 'Text':
        return { value: text };
      default:
        return { value: guess(text) };
    }
  }

  /** A cell of Value or the clipboard. In a Grid, quotes say that it is text, whatever it looks like. */
  function fromField(column, cell) {
    return cell.quoted && column.Kind === '' ? { value: cell.text || undefined } : fromText(column, cell.text);
  }

  /** What a script assigned, as { value }. What cannot be turned into the column's kind is an error in the script. */
  function fromScript(column, value, where) {
    var kind = column.Kind;
    function refuse() {
      fail('E_VALUE', where + ' holds cells of the kind ' + kind + ', and ' + (value instanceof Date ? F.dateText(value) : F.describeValue(value)) + ' cannot be one.');
    }
    if (value === null || value === undefined || value === '') return { value: undefined };
    if (typeof value === 'object' && !(value instanceof Date)) fail('E_VALUE', where + ' cannot hold ' + F.describeValue(value) + '.');
    if (typeof value === 'function') fail('E_VALUE', where + ' cannot hold a procedure.');
    if (kind === '') return { value: value };
    if (kind === 'Text' || kind === 'Choice') return typeof value === 'string' ? fromText(column, value) : { value: plain(value) };
    if (typeof value === 'string') {
      var read = fromText(column, value);
      if (read.problem) refuse();
      return read;
    }
    if ((kind === 'Date') !== (value instanceof Date)) refuse();
    if (kind === 'Check') return { value: !!value };
    return { value: typeof value === 'boolean' ? (value ? -1 : 0) : value };
  }

  /** What is wrong with a value of the right kind by the rules of its column, or "". */
  function problemOf(column, value) {
    if (value === undefined) return '';
    if (column.Kind === 'Choice' && column.Choices.indexOf(value) < 0) return 'Choose one of: ' + column.Choices.join(', ') + '.';
    return isNumeric(column.Kind) || column.Kind === 'Date' ? F.outOfRange(value, column.Min, column.Max) : '';
  }

  /* ---- Content ---------------------------------------------------------------------- */

  class Content {
    constructor(control, isTable) {
      this.control = control;
      this.isTable = !!isTable;
      this.rows = [];
      this.view = null;                 // the records in the order on screen; null when that is the order of "rows"
      this.sorted = null;               // { column, descending }
      this.at = { pos: 0, col: 0 };     // the current cell; col counts the visible columns
      this.anchor = { pos: 0, col: 0 }; // the other corner of the selected range
      this.reveal = false;              // the current cell should be scrolled into view
      this.own = [];                    // the columns of a plain Grid
      this.slots = 0;                   // given out to the columns of a Table
      this.done = [];
      this.undone = [];
      this.text = null;                 // Value, until something changes
      this.textSlots = '';
      this.sums = new Map();
      this.stale = new Set();           // records whose formulas have to be worked out again
      this.formulas = { key: '', order: [] };
      this.running = null;              // promise of formulas being worked out
      this.executing = false;           // a formula that calls scripts is running
      this.work = Promise.resolve();    // events being raised, in order
      this.asking = false;              // a script is being asked about a cell
      this.leaving = false;
      this.told = false;
      var self = this;
      this.cells = new Indexed(function (row, column) { return self.getCell(row, column, arguments.length); }, function (places, value) { self.setCell(places, value); });
      this.errors = new Indexed(function (row, column) { return self.getError(row, column, arguments.length); }, function (places, value) { self.setError(places, value); });
    }

    fail(message) {
      fail('E_ARGUMENT', this.control.Name + ': ' + message);
    }

    /** Something changed (in one record, or anywhere). */
    changed(record) {
      if (record) this.stale.add(record);
      this.text = null;
      this.sums.clear();
      this.announce();
    }

    /**
     * Tells the screen, once for all that is done in one go: when what is running now has
     * finished, so that a script that fills a thousand cells has them drawn once.
     */
    announce() {
      if (this.told) return;
      this.told = true;
      var self = this;
      Promise.resolve().then(function () {
        self.told = false;
        self.control._registry.emit('change', self.control, null);
      });
    }

    /* ---- columns ---- */

    columns() {
      if (!this.isTable) return this.own;
      var self = this;
      this.control._children.forEach(function (column) { if (column._slot === undefined) column._slot = self.slots++; });
      return this.control._children;
    }

    visible() {
      return this.columns().filter(function (column) { return column.Visible; });
    }

    /** A column given by number or, in a Table, by name. */
    column(name) {
      var columns = this.columns();
      var found;
      if (typeof name === 'string' && !/^\s*[0-9]+\s*$/.test(name)) {
        found = columns.find(function (column) { return String(column.Name).toLowerCase() === name.trim().toLowerCase(); });
      } else if (typeof name === 'number' || typeof name === 'string') {
        found = columns[Number(name) - 1];
      }
      if (!found) {
        var has = this.isTable ? 'It has: ' + (columns.map(function (c) { return c.Name; }).join(', ') || 'none') + '.' : 'It has ' + columns.length + '.';
        this.fail('there is no column ' + F.describeValue(name) + '. ' + has);
      }
      return found;
    }

    setColumnCount(count) {
      if (count < 0 || count > 1000) this.fail('ColumnCount must be from 0 to 1000.');
      while (this.own.length < count) {
        this.own.push({
          Name: this.own.length + 1, _slot: this.own.length, Caption: '', Kind: '', Width: 0, Align: '', Visible: true, Locked: false,
          Required: false, Min: '', Max: '', Choices: [], NumberFormat: '', Formula: '', Total: ''
        });
      }
      if (this.own.length > count) {
        this.own.length = count;
        this.rows.forEach(function (record) {
          record.cells.length = Math.min(record.cells.length, count);
          Object.keys(record.marks).forEach(function (slot) { if (slot >= count) delete record.marks[slot]; });
        });
        this.forget();
      }
      this.headings();
      this.changed();
      this.clamp();
    }

    /** The texts above the columns of a Grid, from the property Headings. */
    headings() {
      var texts = String(this.control._values.Headings || '').split(',');
      this.own.forEach(function (column, i) { column.Caption = (texts[i] || '').trim(); });
    }

    canEdit(column) {
      return !this.control.Locked && !column.Locked && !column.Formula;
    }

    /* ---- rows ---- */

    newRecord() {
      return { cells: [], marks: {}, failed: {} };
    }

    /** The records in the order on screen. */
    shown() {
      return this.view || this.rows;
    }

    /** The empty row at the end, which becomes a record when the user types in it. */
    hasBlank() {
      return this.isTable && this.control.AllowAddRows && !this.control.Locked;
    }

    /** How many lines there are on screen. */
    lines() {
      return this.shown().length + (this.hasBlank() ? 1 : 0);
    }

    record(row) {
      var record = this.rows[Number(row) - 1];
      if (!record) this.fail('there is no row ' + F.describeValue(row) + '; it has ' + this.rows.length + '.');
      return record;
    }

    /** The row number of what is at a position on screen. */
    numberAt(pos) {
      if (!this.view || pos >= this.view.length) return Math.min(pos, this.rows.length) + 1;
      return this.rows.indexOf(this.view[pos]) + 1;
    }

    setRowCount(count) {
      if (count < 0 || count > 1000000) this.fail('RowCount must be from 0 to 1000000.');
      if (count < this.rows.length) {
        this.remove(this.rows.slice(count));
        this.forget();
      } else {
        var added = [];
        while (this.rows.length + added.length < count) added.push(this.newRecord());
        this.add(added);
      }
      this.clamp();
    }

    add(records) {
      var self = this;
      records.forEach(function (record) {
        self.rows.push(record);
        if (self.view) self.view.push(record);
        self.stale.add(record);
      });
      this.changed();
    }

    remove(records) {
      var gone = new Set(records);
      function stays(record) { return !gone.has(record); }
      var self = this;
      this.rows = this.rows.filter(stays);
      if (this.view) this.view = this.view.filter(stays);
      records.forEach(function (record) { self.stale.delete(record); });
      this.changed();
      this.clamp();
    }

    /** AddRow: the values are for the columns in order, without those that have a formula. */
    addRow(values) {
      var columns = this.columns().filter(function (column) { return !column.Formula; });
      if (values.length > columns.length) this.fail('AddRow was given ' + values.length + ' values, but there are only ' + columns.length + ' columns to fill.');
      var record = this.newRecord();
      var self = this;
      values.forEach(function (value, i) { self.put(record, columns[i], fromScript(columns[i], value, self.placeName(columns[i]))); });
      this.add([record]);
    }

    /** Empties a Grid, or takes all records out of a Table. */
    clear() {
      var self = this;
      this.stale.clear();
      this.rows = this.isTable ? [] : this.rows.map(function () { return self.newRecord(); });
      this.arrange();
      this.forget();
      this.changed();
      this.clamp();
    }

    /** What was undone or done no longer fits what is there. */
    forget() {
      this.done = [];
      this.undone = [];
    }

    /* ---- one cell ---- */

    placeName(column) {
      return this.isTable ? this.control.Name + '.' + column.Name : this.control.Name + ', column ' + column.Name + ',';
    }

    /**
     * A cell is a value and, if something is wrong with it, a mark: { text, problem, note }.
     * "text" is what was typed when that is no value of the column's kind, "problem" what the
     * column's rules say of it, "note" what a script said (CellErrors).
     */
    put(record, column, read) {
      record.cells[column._slot] = read.value;
      this.mark(record, column._slot, read.text, read.problem || problemOf(column, read.value), '');
    }

    mark(record, slot, text, problem, note) {
      if (problem || note) record.marks[slot] = { text: text, problem: problem, note: note };
      else delete record.marks[slot];
    }

    state(record, slot) {
      return { value: record.cells[slot], mark: record.marks[slot] };
    }

    restore(record, slot, state) {
      record.cells[slot] = state.value;
      if (state.mark) record.marks[slot] = state.mark;
      else delete record.marks[slot];
    }

    errorOf(record, column) {
      if (column.Formula) return record.failed[column._slot] || '';
      var mark = record.marks[column._slot];
      return mark ? mark.problem || mark.note : '';
    }

    /** What formulas and totals see: a cell that is marked counts as empty. */
    counted(record, column) {
      return this.errorOf(record, column) ? undefined : record.cells[column._slot];
    }

    /** What the cell holds as text, its value written by "write". */
    textOf(record, column, write) {
      if (column.Formula && record.failed[column._slot]) return '#Error';
      var mark = record.marks[column._slot];
      return mark && mark.text !== undefined ? mark.text : write(record.cells[column._slot]);
    }

    /** ... as it goes to the clipboard and into Value. */
    plainText(record, column) {
      return this.textOf(record, column, plain);
    }

    /** ... as the user starts from when changing it. */
    editText(record, column) {
      return record ? this.textOf(record, column, function (value) { return value instanceof Date ? F.dateText(value) : plain(value); }) : '';
    }

    /** ... as the cell shows it. */
    shownText(record, column) {
      var self = this;
      return this.textOf(record, column, function (value) { return self.format(column, value); });
    }

    format(column, value) {
      if (value === undefined) return '';
      var format = this.control._registry.format;
      if (column.NumberFormat && typeof format === 'function' && typeof value !== 'boolean') {
        try {
          return format(value, column.NumberFormat);
        } catch (error) {
          return plain(value);
        }
      }
      if (column.Kind === 'Money' && typeof value === 'number') return money.format(value);
      if (typeof value === 'number') return String(Number(value.toPrecision(15)));     // 0.3, not 0.30000000000000004
      return value instanceof Date ? F.dateText(value) : plain(value);
    }

    /* ---- what scripts do with cells ---- */

    /** The record and the column of Cells(row, column); for a change, not one with a formula. */
    place(places, member, toChange) {
      if (places.length !== 2) {
        var example = this.isTable ? '"' + ((this.columns()[0] || {}).Name || 'colName') + '"' : '1';
        this.fail(member + ' needs a row and a column, as in ' + member + '(1, ' + example + ').');
      }
      var place = { record: this.record(places[0]), column: this.column(places[1]) };
      if (toChange && place.column.Formula) fail('E_READ_ONLY', this.placeName(place.column) + ' has a formula, so its cells cannot be assigned to.');
      return place;
    }

    getCell(row, name, count) {
      var place = this.place([row, name].slice(0, count), 'Cells');
      var slot = place.column._slot;
      if (!place.column.Formula) return place.record.cells[slot];
      return after(this.calculated(), function () { return place.record.failed[slot] ? undefined : place.record.cells[slot]; });
    }

    setCell(places, value) {
      var place = this.place(places, 'Cells', true);
      this.put(place.record, place.column, fromScript(place.column, value, this.placeName(place.column)));
      this.changed(place.record);
    }

    getError(row, name, count) {
      var self = this;
      var place = this.place([row, name].slice(0, count), 'CellErrors');
      return after(place.column.Formula ? this.calculated() : null, function () { return self.errorOf(place.record, place.column); });
    }

    setError(places, value) {
      var place = this.place(places, 'CellErrors', true);
      var slot = place.column._slot;
      var mark = place.record.marks[slot] || {};
      this.mark(place.record, slot, mark.text, mark.problem || '', value === null || value === undefined ? '' : String(value));
      this.changed(place.record);
    }

    /* ---- formulas and totals ---- */

    /** The columns with a formula in the order to work them out, each with what it uses. Made again when a column or a formula changed. */
    plan() {
      var columns = this.columns();
      var key = columns.map(function (c) { return c.Name + '\t' + c.Formula; }).join('\n');
      if (key === this.formulas.key) return this.formulas;
      var self = this;
      var steps = new Map();
      columns.filter(function (c) { return c.Formula; }).forEach(function (column) {
        var words = (column.Formula.replace(/"[^"]*"/g, ' ').match(/\.?[A-Za-z][A-Za-z0-9_]*/g) || []).map(function (word) { return word.toLowerCase(); });
        var uses = columns.filter(function (c) { return words.indexOf(String(c.Name).toLowerCase()) >= 0; });
        steps.set(column, { column: column, uses: uses, run: null, error: '', reported: false });
      });

      var order = [];
      var left = Array.from(steps.keys());
      while (left.length) {
        var next = left.filter(function (column) { return !steps.get(column).uses.some(function (used) { return left.indexOf(used) >= 0; }); });
        if (!next.length) {
          // Only those that lead back to themselves are named, not what merely uses them.
          var round = left.filter(function (column) {
            var seen = new Set();
            return (function reaches(from) {
              return steps.get(from).uses.some(function (used) {
                if (used === column) return true;
                if (!steps.has(used) || seen.has(used)) return false;
                seen.add(used);
                return reaches(used);
              });
            })(column);
          }).map(function (c) { return c.Name; });
          var circle = round.length === 1 ? 'the formula of ' + round[0] + ' uses its own column' : 'the formulas of ' + round.join(', ') + ' need each other';
          var message = this.control.Name + ': ' + circle + ', so they cannot be worked out.';
          left.forEach(function (column) { steps.get(column).error = message; });
          next = left;
        }
        next.forEach(function (column) { order.push(steps.get(column)); });
        left = left.filter(function (column) { return next.indexOf(column) < 0; });
      }

      var compile = this.control._registry.formula;
      order.forEach(function (step) {
        if (step.error) return;
        try {
          if (typeof compile !== 'function') fail('E_FORMS', 'a formula is worked out by the Runtime of the program, and these controls have none.');
          step.run = compile(step.uses.map(function (c) { return c.Name; }), step.column.Formula);
        } catch (error) {
          step.error = self.control.Name + '.' + step.column.Name + ': ' + error.message;
        }
      });
      this.formulas = { key: key, order: order };
      this.rows.forEach(function (record) { self.stale.add(record); });
      return this.formulas;
    }

    /** Null when everything is worked out, or a promise of it. */
    calculated() {
      // A formula that calls a script which looks at this very table gets what is there, or it would wait for itself.
      if (this.executing) return null;
      if (!this.plan().order.length) {
        this.stale.clear();
        return null;
      }
      if (!this.running) {
        if (!this.stale.size) return null;
        var self = this;
        this.running = Promise.resolve().then(function () { return self.calculate(); }).finally(function () { self.running = null; });
      }
      return this.running;
    }

    async calculate() {
      while (this.stale.size) {
        var records = Array.from(this.stale);
        this.stale.clear();
        var order = this.formulas.order;
        for (var i = 0; i < order.length; i++) await this.calculateColumn(order[i], records);
        this.sums.clear();
        this.announce();
      }
    }

    async calculateColumn(step, records) {
      var self = this;
      var slot = step.column._slot;
      var results = null;
      if (!step.error) {
        var lists = step.uses.map(function (column) { return records.map(function (record) { return self.counted(record, column); }); });
        this.executing = step.run.callsScripts;
        try {
          results = await step.run(lists, records.length);
        } catch (error) {
          step.error = this.control.Name + '.' + step.column.Name + ': ' + error.message;
        } finally {
          this.executing = false;
        }
      }
      // A formula that cannot be used at all is said once; its cells show #Error.
      if (step.error && !step.reported) {
        step.reported = true;
        this.control._report(new F.Error('E_VALUE', step.error), 'working out a formula');
      }
      records.forEach(function (record, r) {
        var result = results ? results[r] : { error: step.error };
        record.cells[slot] = result.value === '' ? undefined : result.value;
        if (result.error) record.failed[slot] = result.error;
        else delete record.failed[slot];
      });
    }

    /** The total of a column as it is now; the caller has waited for calculated(). */
    total(column) {
      if (this.sums.has(column)) return this.sums.get(column);
      var self = this;
      var kind = column.Total || 'Sum';
      var values = this.rows.map(function (record) { return self.counted(record, column); }).filter(function (value) { return value !== undefined; });
      var result;
      if (kind === 'Count') {
        result = values.length;
      } else if (kind === 'Min' || kind === 'Max') {
        values.filter(function (value) { return typeof value === 'number' || value instanceof Date; }).forEach(function (value) {
          if (result === undefined || (kind === 'Min' ? value < result : value > result)) result = value;
        });
      } else {
        values = values.filter(function (value) { return typeof value === 'number'; });
        result = values.reduce(function (sum, value) { return sum + value; }, 0);
        if (kind === 'Average') result = values.length ? result / values.length : undefined;
        if (result !== undefined) result = Number(result.toPrecision(15));    // so that 0.1 + 0.2 is 0.3
      }
      this.sums.set(column, result);
      return result;
    }

    totalOf(name) {
      var self = this;
      var column = this.column(name);
      return after(this.calculated(), function () { return self.total(column); });
    }

    /* ---- sorting ---- */

    sort(column, descending) {
      var self = this;
      return after(column && column.Formula ? this.calculated() : null, function () {
        var current = self.shown()[self.at.pos];
        self.sorted = column ? { column: column, descending: !!descending } : null;
        self.arrange();
        if (current) {
          self.at = { pos: self.shown().indexOf(current), col: self.at.col };
          self.anchor = { pos: self.at.pos, col: self.at.col };
        }
        self.announce();
      });
    }

    /** Puts the records in the order asked for. */
    arrange() {
      if (!this.sorted) {
        this.view = null;
        return;
      }
      var slot = this.sorted.column._slot;
      var way = this.sorted.descending ? -1 : 1;
      function rank(value) {
        return typeof value === 'number' ? 0 : (value instanceof Date ? 1 : (typeof value === 'boolean' ? 2 : 3));
      }
      this.view = this.rows.slice().sort(function (first, second) {
        var a = first.cells[slot];
        var b = second.cells[slot];
        if (a === undefined || b === undefined) return (a === undefined ? 1 : 0) - (b === undefined ? 1 : 0);   // empty cells last, either way
        if (rank(a) !== rank(b)) return way * (rank(a) - rank(b));
        return way * (typeof a === 'string' ? collator.compare(a, b) : a - b);
      });
    }

    /** A click on a heading: sort by it, then the other way round, then not at all. */
    sortNext(column) {
      var now = this.sorted && this.sorted.column === column ? this.sorted : null;
      return this.sort(now && now.descending ? null : column, !!now);
    }

    /* ---- the current cell and the selected range ---- */

    clamp() {
      var lines = this.lines();
      var cols = this.visible().length;
      [this.at, this.anchor].forEach(function (place) {
        place.pos = Math.max(0, Math.min(place.pos, lines - 1));
        place.col = Math.max(0, Math.min(place.col, cols - 1));
      });
    }

    /** The column of the current cell, or null when there is none. */
    current() {
      return this.visible()[this.at.col] || null;
    }

    select(pos, col, extend, byUser) {
      var before = this.at;
      this.at = { pos: pos, col: col };
      if (!extend) this.anchor = { pos: pos, col: col };
      this.clamp();
      this.reveal = true;
      this.announce();
      var column = this.current();
      if (byUser && column && this.lines() && (before.pos !== this.at.pos || before.col !== this.at.col)) {
        this.control.fire('CurrentCellChanged', this.numberAt(this.at.pos), column.Name);
      }
    }

    selectCell(row, name) {
      var column = this.column(name);
      var col = this.visible().indexOf(column);
      if (col < 0) this.fail('the column ' + column.Name + ' is hidden, so its cells cannot be selected.');
      var blank = Number(row) === this.rows.length + 1 && this.hasBlank();
      this.select(blank ? this.lines() - 1 : this.shown().indexOf(this.record(row)), col);
    }

    range() {
      var a = this.at;
      var b = this.anchor;
      return { top: Math.min(a.pos, b.pos), bottom: Math.max(a.pos, b.pos), left: Math.min(a.col, b.col), right: Math.max(a.col, b.col) };
    }

    /** One cell on, or back, going on to the next line at the end. False when there is none. */
    step(way) {
      var pos = this.at.pos;
      var col = this.at.col + way;
      var last = this.visible().length - 1;
      if (col > last) { pos++; col = 0; }
      if (col < 0) { pos--; col = last; }
      if (pos < 0 || pos >= this.lines() || last < 0) return false;
      this.select(pos, col, false, true);
      return true;
    }

    /* ---- what the user changes ---- */

    /**
     * Puts typed or pasted texts in cells: [{ pos, column, text, quoted }]. Cells the user
     * may not change are passed over. A position past the last record is the empty row of a
     * Table, and what is typed there makes records.
     */
    enter(edits) {
      var self = this;
      var entry = { cells: [], added: [], removed: [] };
      var count = this.shown().length;
      edits.forEach(function (edit) {
        if (!self.canEdit(edit.column)) return;
        var record = edit.pos < count ? self.shown()[edit.pos] : entry.added[edit.pos - count];
        if (!record) {
          if (!self.hasBlank() || edit.text.trim() === '') return;
          while (entry.added.length <= edit.pos - count) entry.added.push(self.newRecord());
          record = entry.added[edit.pos - count];
        }
        var slot = edit.column._slot;
        if (self.editText(record, edit.column) === edit.text && !edit.quoted) return;
        var old = self.state(record, slot);
        self.put(record, edit.column, fromField(edit.column, edit));
        if (edit.column.Required && record.cells[slot] === undefined && !record.marks[slot]) self.mark(record, slot, undefined, REQUIRED, '');
        if (!old.mark && !record.marks[slot] && F.deepEqual(old.value, record.cells[slot])) return;   // "1.50" for 1.5
        entry.cells.push({ record: record, column: edit.column, before: old, after: self.state(record, slot) });
      });
      if (!entry.cells.length) return;
      if (entry.added.length) this.add(entry.added);
      this.remember(entry);
      this.raise(entry.cells, true);
    }

    remember(entry) {
      this.done.push(entry);
      if (this.done.length > UNDO_LIMIT) this.done.shift();
      this.undone = [];
    }

    /** After a change by the user: redraws, and raises the events, one cell after the other. */
    raise(cells, check) {
      var self = this;
      var control = this.control;
      cells.forEach(function (cell) { self.stale.add(cell.record); });
      this.changed();
      control.fire('Change');
      this.work = this.work.then(async function () {
        // Looking up one row is quick; for many it is better to number them all first.
        var numbers = cells.length > 20 ? self.numbers() : null;
        for (var i = 0; i < cells.length; i++) {
          var cell = cells[i];
          var row = numbers ? numbers.get(cell.record) || 0 : self.rows.indexOf(cell.record) + 1;
          if (!row) continue;
          if (check) {
            await self.ask(cell.record, row, cell.column);
            cell.after = self.state(cell.record, cell.column._slot);
          }
          control.fire('CellChanged', row, cell.column.Name);
        }
        self.refreshError();
      }).catch(function (error) {
        control._report(error, 'in ' + control.Name);
      });
    }

    numbers() {
      var numbers = new Map();
      this.rows.forEach(function (record, i) { numbers.set(record, i + 1); });
      return numbers;
    }

    /** Lets a script refuse a cell that is otherwise in order. */
    async ask(record, row, column) {
      var slot = column._slot;
      var mark = record.marks[slot];
      if ((mark && mark.problem) || !this.control.handles('CellValidating')) return;
      if (mark) {
        delete record.marks[slot];
        this.changed(record);
      }
      this.asking = true;
      var answered;
      try {
        answered = await this.control.fireAndWait('CellValidating', row, column.Name);
      } finally {
        this.asking = false;
      }
      if (!answered && !record.marks[slot]) {
        this.mark(record, slot, undefined, '', 'This could not be checked.');
        this.changed(record);
      }
    }

    /** The Delete key. */
    empty() {
      var range = this.range();
      var columns = this.visible();
      var edits = [];
      for (var pos = range.top; pos <= Math.min(range.bottom, this.shown().length - 1); pos++) {
        for (var col = range.left; col <= range.right; col++) edits.push({ pos: pos, column: columns[col], text: '' });
      }
      this.enter(edits);
    }

    /** The selected cells as text, for the clipboard. */
    copy() {
      var range = this.range();
      var columns = this.visible().slice(range.left, range.right + 1);
      var self = this;
      return this.shown().slice(range.top, range.bottom + 1).map(function (record) {
        return columns.map(function (column) { return field(self.plainText(record, column)); }).join('\t');
      }).join('\n');
    }

    /** Text from the clipboard goes into the cells from the top left of what is selected. */
    paste(text) {
      var range = this.range();
      var columns = this.visible();
      var rows = dropLastLine(readFields(text));
      var edits = [];
      // One value fills everything that is selected.
      var fills = rows.length === 1 && rows[0].length === 1;
      var widest = rows.reduce(function (most, cells) { return Math.max(most, cells.length); }, 0);
      var bottom = fills ? range.bottom : range.top + rows.length - 1;
      var right = fills ? range.right : range.left + widest - 1;
      // Lines pasted past the end of a Table that takes new rows become records.
      if (fills || !this.hasBlank()) bottom = Math.min(bottom, this.lines() - 1);
      right = Math.min(right, columns.length - 1);
      for (var pos = range.top; pos <= bottom; pos++) {
        for (var col = range.left; col <= right; col++) {
          var cell = fills ? rows[0][0] : rows[pos - range.top][col - range.left];
          if (cell) edits.push({ pos: pos, column: columns[col], text: cell.text, quoted: cell.quoted });
        }
      }
      this.enter(edits);
      this.anchor = { pos: range.top, col: range.left };
      this.at = { pos: bottom, col: right };
      this.clamp();
      this.announce();
    }

    /** Ctrl+Delete in a Table that allows it: the selected rows go. */
    deleteRows() {
      if (!this.isTable || !this.control.AllowDeleteRows || this.control.Locked) return;
      var range = this.range();
      var numbers = this.numbers();
      var records = this.shown().slice(range.top, range.bottom + 1);
      if (!records.length) return;
      this.remove(records);
      this.select(range.top, this.at.col);
      this.remember({ cells: [], added: [], removed: records.map(function (record) { return { record: record, index: numbers.get(record) - 1 }; }) });
      this.raise([], false);
    }

    /** Takes back the last thing the user did, or does it again. */
    travel(from, to, back) {
      var entry = from.pop();
      if (!entry) return;
      to.push(entry);
      var self = this;
      var added = (entry.added || []).map(function (record) { return { record: record, index: Infinity }; });
      var removed = entry.removed || [];
      var comes = back ? removed : added;
      var goes = back ? added : removed;
      if (goes.length) this.remove(goes.map(function (item) { return item.record; }));
      comes.slice().sort(function (a, b) { return a.index === b.index ? 0 : a.index - b.index; }).forEach(function (item) {
        self.rows.splice(Math.min(item.index, self.rows.length), 0, item.record);
        self.stale.add(item.record);
      });
      if (comes.length) this.arrange();
      var here = new Set(this.rows);
      var cells = entry.cells.filter(function (cell) { return here.has(cell.record); });
      cells.forEach(function (cell) { self.restore(cell.record, cell.column._slot, back ? cell.before : cell.after); });
      var first = cells.length ? cells[0].record : (comes.length ? comes[0].record : null);
      if (first) this.select(this.shown().indexOf(first), cells.length ? Math.max(0, this.visible().indexOf(cells[0].column)) : this.at.col);
      this.clamp();
      this.raise(cells, false);
    }

    undo() {
      this.travel(this.done, this.undone, true);
    }

    redo() {
      this.travel(this.undone, this.done, false);
    }

    /* ---- checking ---- */

    /** The columns that count for Validate: those the user can change. */
    checkable() {
      return this.columns().filter(function (column) { return column.Visible && !column.Locked && !column.Formula; });
    }

    /** Checks all cells. Returns what to say of the first that is wrong, or "". */
    async check() {
      var full = !this.leaving;        // on leaving, a script has been asked about each changed cell already
      if (!this.asking) await this.work;
      var columns = this.checkable();
      var rows = this.rows.slice();
      var asks = full && this.control.handles('CellValidating');
      // A Grid has no rules of its own, so without a script there is nothing to look at.
      var looks = this.isTable || asks;
      for (var i = 0; looks && i < rows.length; i++) {
        for (var c = 0; c < columns.length; c++) {
          var record = rows[i];
          var column = columns[c];
          var slot = column._slot;
          var mark = record.marks[slot];
          var value = record.cells[slot];
          if (!mark || mark.text === undefined) {
            var problem = problemOf(column, value) || (column.Required && value === undefined ? REQUIRED : '');
            if (problem !== (mark ? mark.problem : '')) {
              this.mark(record, slot, undefined, problem, mark ? mark.note : '');
              this.changed(record);
            }
          }
          if (asks) await this.ask(record, this.rows[i] === record ? i + 1 : this.rows.indexOf(record) + 1, column);
        }
      }
      var wrong = this.firstMarked();
      if (wrong && full) this.select(this.shown().indexOf(wrong.record), this.visible().indexOf(wrong.column));
      return this.sayError(wrong);
    }

    /** The first marked cell in the order on screen, as { record, column }, or null. */
    firstMarked() {
      var rows = this.shown();
      var columns = this.checkable();
      for (var i = 0; i < rows.length; i++) {
        for (var c = 0; c < columns.length; c++) if (this.errorOf(rows[i], columns[c])) return { record: rows[i], column: columns[c] };
      }
      return null;
    }

    sayError(wrong) {
      if (!wrong) return '';
      var column = wrong.column;
      var name = column.Caption || (this.isTable ? column.Name : 'column ' + column.Name);
      return 'Row ' + (this.rows.indexOf(wrong.record) + 1) + ', ' + name + ': ' + this.errorOf(wrong.record, column);
    }

    /** The text under the grid names the first wrong cell; it follows when that one is put right. */
    refreshError() {
      var control = this.control;
      if (control.Error && control.Error === control._said) control.Error = control._said = this.sayError(this.firstMarked());
    }

    isEmpty() {
      return !this.rows.some(function (record) {
        if (record.cells.some(function (value) { return value !== undefined; })) return true;
        return Object.keys(record.marks).some(function (slot) { return record.marks[slot].text !== undefined; });
      });
    }

    /* ---- Value ---- */

    /** The whole content as text. Columns with a formula are left out: they are worked out again. */
    getValue() {
      var self = this;
      var columns = this.columns().filter(function (column) { return !column.Formula; });
      // Adding or removing a column changes the text too, without passing through changed().
      var slots = columns.map(function (column) { return column._slot; }).join();
      if (this.text !== null && this.textSlots === slots) return this.text;
      this.textSlots = slots;
      var lines = this.rows.map(function (record) {
        return columns.map(function (column) {
          var text = self.plainText(record, column);
          // In a Grid, text that looks like a number is told from a number by its quotes.
          return column.Kind === '' && typeof record.cells[column._slot] === 'string' && guess(text) !== text ? quote(text) : field(text);
        }).join('\t');
      });
      if (this.isTable) lines.unshift(columns.map(function (column) { return column.Name; }).join('\t'));
      this.text = lines.join('\n');
      return this.text;
    }

    setValue(text) {
      var self = this;
      if (text === '') {
        this.clear();
        return;
      }
      var lines = readFields(text.charAt(0) === '\uFEFF' ? text.slice(1) : text);
      var width = lines.reduce(function (most, cells) { return Math.max(most, cells.length); }, 0);
      if (width > 1) dropLastLine(lines);
      var columns = this.columns();
      if (this.isTable) {
        // The first line says which column each field is for.
        columns = lines.shift().map(function (cell) {
          var name = cell.text.trim().toLowerCase();
          return self.columns().find(function (column) { return column.Name.toLowerCase() === name && !column.Formula; }) || null;
        });
        if (!columns.some(Boolean)) this.fail('the first line of Value must hold the names of the columns; none of them was found.');
      } else if (width > columns.length) {
        this.setColumnCount(width);
        columns = this.columns();
      }
      this.rows = lines.map(function (cells) {
        var record = self.newRecord();
        cells.forEach(function (cell, i) { if (columns[i]) self.put(record, columns[i], fromField(columns[i], cell)); });
        return record;
      });
      this.stale = new Set(this.rows);
      this.arrange();
      this.forget();
      this.changed();
      this.clamp();
    }
  }

  /* ---- The control types ---------------------------------------------------------------- */

  var CELL = ['row As Long', 'column As Variant'];

  var Grid = {
    name: 'Grid',
    extends: 'Input',
    description: 'Cells by row and column number, as in a spreadsheet.',
    properties: {
      Cells: { type: 'Object', readOnly: true, group: 'Content', description: 'What is in a cell: Cells(row, column), counted from 1.', get: function (control) { return control._content.cells; } },
      CellErrors: { type: 'Object', readOnly: true, group: 'Content', description: 'What is wrong with a cell, or "": CellErrors(row, column).', get: function (control) { return control._content.errors; } },
      Value: {
        type: 'String',
        group: 'Content',
        editor: 'multiline',
        description: 'The whole content as text: a line for each row, the cells separated by tabs.',
        get: function (control) { return control._content.getValue(); },
        set: function (control, value) { control._content.setValue(value); }
      },
      RowCount: {
        type: 'Long',
        default: 10,
        group: 'Content',
        description: 'The number of rows.',
        get: function (control) { return control._content.rows.length; },
        set: function (control, value) { control._content.setRowCount(value); }
      },
      ColumnCount: {
        type: 'Long',
        default: 5,
        group: 'Content',
        description: 'The number of columns.',
        get: function (control) { return control._content.columns().length; },
        set: function (control, value) { control._content.setColumnCount(value); }
      },
      Headings: {
        type: 'String',
        default: '',
        group: 'Appearance',
        description: 'The texts above the columns, separated by commas.',
        set: function (control, value) {
          control._values.Headings = value;
          control._content.headings();
        }
      },
      CurrentRow: {
        type: 'Long',
        default: 1,
        group: 'Behaviour',
        description: 'The row of the current cell; 0 when there are no rows.',
        get: function (control) { return control._content.lines() ? control._content.numberAt(control._content.at.pos) : 0; },
        set: function (control, value) { control._content.selectCell(value, control.CurrentColumn); }
      },
      CurrentColumn: {
        type: 'Variant',
        default: 1,
        group: 'Behaviour',
        description: 'The column of the current cell; 0 when there are no columns.',
        get: function (control) {
          var column = control._content.current();
          return column ? column.Name : 0;
        },
        set: function (control, value) { control._content.selectCell(control.CurrentRow, value); }
      },
      VisibleRows: { type: 'Integer', default: 10, group: 'Appearance', description: 'How many rows are shown at most, outside a Layout; more are scrolled.' },
      FrozenColumns: { type: 'Integer', default: 0, group: 'Appearance', description: 'How many columns stay in place when the rest is scrolled sideways.' }
    },
    methods: {
      Clear: { description: 'Empties it.', call: function () { this._content.clear(); } },
      SelectCell: { params: CELL, description: 'Makes a cell the current one.', call: function (row, column) { this._content.selectCell(row, column); } },
      Undo: { description: 'Takes back the last change by the user.', call: function () { this._content.undo(); } },
      Redo: { description: 'Does again what was taken back.', call: function () { this._content.redo(); } }
    },
    events: {
      CellChanged: { params: CELL, description: 'The user changed a cell.' },
      CellValidating: { params: CELL, description: 'A cell is being checked. Set CellErrors(row, column) to refuse it.' },
      CurrentCellChanged: { params: CELL, description: 'The user went to another cell.' }
    },
    designer: { group: 'Tables', icon: 'grid', prefix: 'grd', defaultEvent: 'CellChanged' },
    init: function (control) {
      // A type that holds columns is a Table.
      var content = control._content = new Content(control, !!control._type.holds);
      control._ownError = function () { return content.check(); };
      control._isEmpty = function () { return content.isEmpty(); };
      // Modified looks at the records of a Table, not at which columns it has: the text after the line of names.
      control._compared = function () {
        var text = content.getValue();
        if (!content.isTable) return text;
        var end = text.indexOf('\n');
        return end < 0 ? '' : text.slice(end + 1);
      };
      control._leave = async function () {
        if (!control._edited) return true;
        content.leaving = true;
        try {
          return await control.Validate();
        } finally {
          content.leaving = false;
        }
      };
      if (!content.isTable) {
        content.setColumnCount(5);
        content.setRowCount(10);
      }
    }
  };

  var Table = {
    name: 'Table',
    extends: 'Grid',
    description: 'Records in named columns, with calculated columns and totals.',
    holds: ['TableColumn'],
    properties: {
      RowCount: Object.assign({}, Grid.properties.RowCount, { default: 0, description: 'The number of records.' }),
      ColumnCount: { type: 'Long', readOnly: true, group: 'Content', description: 'The number of columns.', get: Grid.properties.ColumnCount.get },
      Headings: {
        type: 'String',
        readOnly: true,
        group: 'Appearance',
        description: 'The captions of the columns, separated by commas.',
        get: function (control) { return control._content.columns().map(function (column) { return column.Caption || column.Name; }).join(', '); }
      },
      AllowAddRows: { type: 'Boolean', default: false, group: 'Behaviour', description: 'An empty row at the end becomes a record when the user types in it.' },
      AllowDeleteRows: { type: 'Boolean', default: false, group: 'Behaviour', description: 'Ctrl+Delete removes the selected rows.' }
    },
    methods: {
      AddRow: {
        params: ['ParamArray values'],
        description: 'Adds a record; the values are for the columns in order, without those that have a formula.',
        call: function () { this._content.addRow(Array.prototype.slice.call(arguments)); }
      },
      RemoveRow: {
        params: ['row As Long'],
        description: 'Removes a record.',
        call: function (row) { this._content.remove([this._content.record(row)]); }
      },
      SortBy: {
        params: ['column As Variant', 'Optional descending As Boolean'],
        description: 'Shows the records in the order of a column; "" for the order of their row numbers.',
        call: function (column, descending) {
          var none = column === '' || column === null || column === undefined;
          return this._content.sort(none ? null : this._content.column(column), descending);
        }
      },
      TotalOf: {
        params: ['column As Variant'],
        returns: 'Variant',
        description: 'The total of a column, as its Total says; the sum if that is empty.',
        call: function (column) { return this._content.totalOf(column); }
      }
    },
    designer: { group: 'Tables', icon: 'table', prefix: 'tbl', defaultEvent: 'CellChanged', contains: ['TableColumn'] }
  };

  /** The properties of a column; the table around it is drawn again when one changes. */
  function columnProperties(specs) {
    Object.keys(specs).forEach(function (name) {
      var store = specs[name].set || function (column, value) { column._values[name] = value; };
      specs[name].set = function (column, value) {
        store(column, value);
        if (column._container && column._container._content) column._container._content.changed();
      };
    });
    return specs;
  }

  function columnLimit(name, description) {
    return F.limitProperty(name, function (column) { return column.Kind === 'Date' || isNumeric(column.Kind) ? column.Kind : ''; }, description);
  }

  var TableColumn = {
    name: 'TableColumn',
    description: 'A column of a Table.',
    properties: columnProperties({
      Caption: { type: 'String', default: '', group: 'Appearance', description: 'The heading; the column\'s name if empty.' },
      Kind: { type: 'String', default: 'Text', choices: KINDS, group: 'Content', description: 'What the cells hold.' },
      Choices: {
        type: 'Variant',
        default: Object.freeze([]),
        group: 'Content',
        editor: 'list',
        description: 'For the kind Choice: a list of texts, or one text with commas.',
        set: function (column, value) {
          var list = Array.isArray(value) ? value.map(String) : (value === null || value === undefined ? [] : String(value).split(','));
          column._values.Choices = Object.freeze(list.map(function (text) { return text.trim(); }).filter(function (text) { return text !== ''; }));
        }
      },
      NumberFormat: { type: 'String', default: '', group: 'Appearance', description: 'How numbers and dates are shown, in the patterns of the function Format.' },
      Align: { type: 'String', default: '', choices: ['', 'Left', 'Center', 'Right'], group: 'Appearance', description: 'Left, Center or Right; if empty, numbers are on the right and the rest on the left.' },
      Locked: { type: 'Boolean', default: false, group: 'Input', description: 'The user can read but not change the cells.' },
      Required: { type: 'Boolean', default: false, group: 'Input', description: 'The cells may not be left empty.' },
      Min: columnLimit('Min', 'The lowest number or first date allowed; "" for no limit.'),
      Max: columnLimit('Max', 'The highest number or last date allowed; "" for no limit.'),
      Formula: {
        type: 'String',
        default: '',
        group: 'Content',
        description: 'A BASIC expression over the other columns of the row, such as "colQty * colPrice".',
        set: function (column, value) { column._values.Formula = value.trim(); }
      },
      Total: { type: 'String', default: '', choices: TOTALS, group: 'Content', description: 'What the row at the bottom shows for the column.' }
    }),
    designer: { group: 'Tables', icon: 'tablecolumn', prefix: 'col', defaultProperty: 'Caption', placedIn: ['Table'] },
    init: function (control) {
      var holder = control._container;
      if (holder && control._registry.interfaces.isA(holder.Type, 'Table')) return;
      fail('E_VALUE', 'TableColumn "' + control.Name + '" belongs in a Table, not in ' + (holder ? holder.Type + ' "' + holder.Name + '"' : 'a place of its own') + '.');
    }
  };

  F.Indexed = Indexed;
  F.Content = Content;
  F.palette.push(Grid, Table, TableColumn);
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
/*
 * BasicScript forms: what puts a form on screen.
 *
 *   var view = BasicScript.forms.draw(form, place);        // place: an element of a page
 *   view.remove();
 *
 * A view draws a form and everything on it with plain HTML inside the place it is given, and
 * keeps the two in step: a property a script sets is seen at once, and what a person does
 * (typing, clicking, keys, the focus) goes to the control and raises its events. The look is
 * the stylesheet forms.css, which the page links; every rule of it is under the class of the
 * form's element, "bs-form".
 *
 *   view.element               the form's element
 *   view.elementOf(control)    the element of a control on the form, or null
 *   view.controlAt(node)       the control a node of the page belongs to, or null
 *   view.rectOf(control)       where a control is on the screen: { left, top, width, height }, or null
 *
 *   BasicScript.forms.draw(form, place, { design: true })
 *
 * draws the form for a designer: nothing on it can be used, and no event is raised.
 *
 * A forms runtime that is given a place for its forms does this by itself when a form is
 * shown (forms/forms.js). How each control type is drawn is said with
 *
 *   BasicScript.forms.drawers.define('Button', function (control, view) { return part; });
 *
 * where a part is { element, body, focus, update, arrange }: the control's element; the
 * element its controls go into, for a container; the element that takes the keyboard focus;
 * update(), which sets the elements from the control's properties; and arrange(), for a
 * container that gives its controls a place. A type that has no drawer is drawn as the
 * type it is based on.
 *
 * Nothing here runs until a view is made, and a view uses only the document of its place:
 * the file can be loaded where there is no screen.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var F = B.forms;

  /** The events a view raises for every control whose type does not raise them itself. */
  var SHARED_EVENTS = ['Click', 'DblClick', 'GotFocus', 'LostFocus', 'KeyDown'];

  var drawers = new F.NameMap();
  var views = 0;

  /* ---- Small helpers ------------------------------------------------------ */

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function setValue(input, value) {
    if (input.value !== value) input.value = value;
  }

  function setAttribute(node, name, value) {
    if (value === '' || value === null || value === undefined || value === false) node.removeAttribute(name);
    else if (node.getAttribute(name) !== String(value)) node.setAttribute(name, String(value));
  }

  /** A measure of a control (a number of pixels, a text such as "50%", or "") as CSS writes it. */
  function size(value) {
    if (value === '') return '';
    return typeof value === 'number' ? value + 'px' : String(value);
  }

  /** One size of a column or row of a Layout, { kind, value }, as CSS writes it. */
  function trackText(track) {
    if (track.kind === 'pixels') return track.value + 'px';
    if (track.kind === 'percent') return track.value + '%';
    if (track.kind === 'share') return 'minmax(0, ' + track.value + 'fr)';
    return 'auto';
  }

  /** The modifier keys held with a key, as "Ctrl+Shift". */
  function modifiersOf(event) {
    var held = [];
    if (event.ctrlKey) held.push('Ctrl');
    if (event.altKey) held.push('Alt');
    if (event.shiftKey) held.push('Shift');
    if (event.metaKey) held.push('Meta');
    return held.join('+');
  }

  /** Whether a node is in the caption of a box (a label element), inside the form. */
  function inCaption(node, form) {
    for (var current = node; current && current !== form; current = current.parentNode) {
      if (current.localName === 'label') return true;
    }
    return false;
  }

  /** The drawer of a type: its own, or that of the nearest type it is based on. */
  function drawerOf(type, registry) {
    var current = type;
    while (current) {
      if (drawers.has(current.name)) return drawers.get(current.name);
      current = current.base ? registry.type(current.base) : null;
    }
    return null;
  }

  /* ---- The view ------------------------------------------------------------- */

  class View {
    constructor(form, place, options) {
      if (!(form instanceof F.Control)) F.fail('E_ARGUMENT', 'draw: the first argument must be a form or a control.');
      if (!place || !place.ownerDocument) F.fail('E_ARGUMENT', 'draw: the second argument must be an element of a page.');
      this.form = form;
      this.place = place;
      this.registry = form._registry;
      this.document = place.ownerDocument;
      this.design = !!(options && options.design);
      this._serial = ++views;
      this._parts = new Map();           // control -> part
      this._controls = new WeakMap();    // element -> control
      this._focused = null;              // the control that has the keyboard focus
      this._offs = [];
      this._listeners = [];
      var part = this._make(form);
      this.element = part.element;
      if (this.design) {
        this.element.classList.add('bs-design');
        this.element.inert = true;
      } else {
        this._listen();
      }
      this._follow();
      place.appendChild(this.element);
    }

    /* ---- for whoever made the view ---- */

    elementOf(control) {
      var part = this._parts.get(control);
      return part ? part.element : null;
    }

    controlAt(node) {
      var current = node;
      while (current && current !== this.place) {
        var control = this._controls.get(current);
        if (control) return control;
        current = current.parentNode;
      }
      return null;
    }

    rectOf(control) {
      var element = this.elementOf(control);
      if (!element) return null;
      var rect = element.getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }

    /** Takes the form off the page. The form itself stays as it is. */
    remove() {
      this._offs.forEach(function (off) { off(); });
      this._offs = [];
      var element = this.element;
      this._listeners.forEach(function (listener) { element.removeEventListener(listener.name, listener.handler); });
      this._listeners = [];
      if (element.parentNode) element.parentNode.removeChild(element);
      this._parts.clear();
      this._focused = null;
    }

    /* ---- for the drawers ---- */

    /** A new element of the view's page. */
    make(tag, className) {
      var element = this.document.createElement(tag);
      if (className) element.className = className;
      return element;
    }

    /** A name for an element of a control that no other element of the page has. */
    id(control) {
      return 'bs-' + this._serial + '-' + control._uid;
    }

    /** Whether a person can use a control: it and everything that holds it is enabled. */
    enabled(control) {
      for (var current = control; current; current = current._container) {
        if (!current.Enabled) return false;
      }
      return true;
    }

    /** Does what a person did to a control; what goes wrong is reported, not thrown into the page. */
    apply(control, action) {
      try {
        action();
      } catch (error) {
        this.registry.report(error, 'in ' + control.Name);
      }
    }

    /** Raises an event of a control for what a person did, if the control can be used and has the event. */
    raise(control, event, args) {
      if (!this.enabled(control) || !control._type.events.has(event)) return;
      this.apply(control, function () { control.fire.apply(control, [event].concat(args || [])); });
    }

    /**
     * For a drawer whose control draws the controls it holds itself, as a table draws its
     * columns: says which element stands for one of them, so that elementOf, rectOf and
     * controlAt know it. With no element, the word is taken back.
     */
    stand(control, element) {
      if (!element) {
        this._parts.delete(control);
        return;
      }
      element.setAttribute('data-name', control.Name);
      element.setAttribute('data-type', control.Type);
      this._parts.set(control, { control: control, element: element, children: [], update: function () {} });
      this._controls.set(element, control);
    }

    /* ---- drawing ---- */

    _make(control) {
      var drawer = drawerOf(control._type, this.registry) || (control._children ? drawContainer : drawUnknown);
      var part = drawer(control, this);
      part.control = control;
      part.children = [];
      part.element.classList.add('bs-control');
      part.element.setAttribute('data-name', control.Name);
      part.element.setAttribute('data-type', control.Type);
      this._parts.set(control, part);
      this._controls.set(part.element, control);
      this._update(part);
      if (part.body) this._children(part);
      return part;
    }

    /** Sets the elements of one control from its properties. */
    _update(part) {
      var control = part.control;
      part.element.hidden = !control.Visible;
      setAttribute(part.element, 'title', control.ToolTip);
      part.element.classList.toggle('bs-disabled', !this.enabled(control));
      part.update();
      if (part.focus) part.focus.tabIndex = control.TabStop ? 0 : -1;
    }

    /** The same for everything inside a control: what holds a control decides with it whether it can be used. */
    _updateInside(part) {
      var self = this;
      part.children.forEach(function (child) {
        self._update(child);
        self._updateInside(child);
      });
    }

    /** Makes the elements inside a container those of its controls, in their order. */
    _children(part) {
      var self = this;
      var kept = part.control.Controls.map(function (child) {
        return self._parts.get(child) || self._make(child);
      });
      part.children.forEach(function (old) {
        if (kept.indexOf(old) < 0) self._drop(old);
      });
      part.children = kept;
      var body = part.body;
      var inOrder = body.children.length === kept.length && kept.every(function (child, index) { return body.children[index] === child.element; });
      if (!inOrder) kept.forEach(function (child) { body.appendChild(child.element); });
      if (part.arrange) part.arrange();
    }

    _drop(part) {
      var self = this;
      part.children.forEach(function (child) { self._drop(child); });
      if (part.element.parentNode) part.element.parentNode.removeChild(part.element);
      this._parts.delete(part.control);
      if (this._focused === part.control) this._focused = null;
    }

    /* ---- keeping in step with the controls ---- */

    _follow() {
      var self = this;
      this._offs.push(this.registry.on('change', function (control, property) { self._changed(control, property); }));
      this._offs.push(this.registry.on('focus', function (control) {
        var part = self._parts.get(control);
        if (part && part.focus) part.focus.focus();
      }));
      this._offs.push(this.registry.on('scroll', function (control) {
        var part = self._parts.get(control);
        if (part) part.element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }));
    }

    /** A property of a control changed; no property means the whole control is to be drawn again. */
    _changed(control, property) {
      var part = this._parts.get(control);
      if (!part) return;
      var whole = property === null || property === undefined;
      if (property !== 'Controls') this._update(part);
      if (part.body && (whole || property === 'Controls')) this._children(part);
      if (whole || property === 'Enabled') this._updateInside(part);
      var holder = control._container ? this._parts.get(control._container) : null;
      if (holder && holder.arrange) holder.arrange();
    }

    /* ---- what a person does ---- */

    _on(name, handler) {
      this.element.addEventListener(name, handler);
      this._listeners.push({ name: name, handler: handler });
    }

    /** An event every control has, unless the control's type raises it itself. */
    _shared(control, event, args) {
      if (!control || control._type.raises.indexOf(event) >= 0) return;
      this.raise(control, event, args);
    }

    _listen() {
      var self = this;
      this._on('click', function (event) {
        // A click on the caption of a box is handed on to the box by the browser, as a click of its own: that one counts.
        if (inCaption(event.target, self.element)) return;
        self._shared(self.controlAt(event.target), 'Click');
      });
      this._on('dblclick', function (event) { self._shared(self.controlAt(event.target), 'DblClick'); });
      this._on('keydown', function (event) { self._shared(self.controlAt(event.target), 'KeyDown', [event.key, modifiersOf(event)]); });
      this._on('focusin', function (event) {
        var control = self.controlAt(event.target);
        if (!control || control === self._focused) return;
        self._focused = control;
        self._shared(control, 'GotFocus');
      });
      this._on('focusout', function (event) {
        var control = self.controlAt(event.target);
        var next = event.relatedTarget ? self.controlAt(event.relatedTarget) : null;
        if (!control || next === control) return;
        if (self._focused === control) self._focused = null;
        self._shared(control, 'LostFocus');
        // An input that the person changed is checked when they leave it.
        if (typeof control._leave === 'function' && self._parts.has(control)) {
          control._leave().catch(function (error) { self.registry.report(error, 'checking ' + control.Name); });
        }
      });
    }
  }

  /* ---- Drawers: the form and the containers ----------------------------------- */

  /** A container of a type that says nothing of how it is drawn: its controls, one after the other. */
  function drawContainer(control, view) {
    var element = view.make('div', 'bs-container');
    return { element: element, body: element, update: function () {} };
  }

  /** A control of a type that says nothing of how it is drawn: a box with its type and name. */
  function drawUnknown(control, view) {
    var element = view.make('div', 'bs-unknown');
    return { element: element, update: function () { setText(element, control.Type + ' ' + control.Name); } };
  }

  function drawForm(control, view) {
    var element = view.make('div', 'bs-form');
    var title = view.make('h1', 'bs-title');
    var body = view.make('div', 'bs-body');
    element.appendChild(title);
    element.appendChild(body);
    return {
      element: element,
      body: body,
      update: function () {
        setText(title, control.Title);
        title.hidden = !control.ShowTitle || control.Title === '';
      }
    };
  }

  function drawPanel(control, view) {
    var element = view.make('div', 'bs-panel');
    var caption = view.make('div', 'bs-caption');
    var body = view.make('div', 'bs-body');
    element.appendChild(caption);
    element.appendChild(body);
    return {
      element: element,
      body: body,
      update: function () {
        setText(caption, control.Caption);
        caption.hidden = control.Caption === '';
        element.classList.toggle('bs-boxed', control.Caption !== '' || control.Border);
      }
    };
  }

  function drawRow(control, view) {
    var element = view.make('div', 'bs-row');
    return { element: element, body: element, update: function () {} };
  }

  function drawColumn(control, view) {
    var element = view.make('div', 'bs-column');
    return {
      element: element,
      body: element,
      update: function () {
        // Width is in twelfths of the row; the gaps between the columns come off each in proportion.
        var twelfths = Math.max(0, Math.min(12, Number(control.Width) || 0));
        if (!twelfths) {
          element.style.flex = '1 1 0';
          return;
        }
        var share = twelfths / 12;
        element.style.flex = '0 0 calc(' + (share * 100) + '% - ' + (1 - share) + ' * var(--bs-gap))';
      }
    };
  }

  function drawComposite(control, view) {
    var element = view.make('div', 'bs-composite');
    return { element: element, body: element, update: function () {} };
  }

  function drawLayout(control, view) {
    var element = view.make('div', 'bs-layout');
    var part = { element: element, body: element };

    /** The columns and rows, and the place of every control in them. */
    part.arrange = function () {
      var place = control._type.place;
      var columns = place.tracks(control.Name + '.Columns', control.Columns);
      var rows = place.tracks(control.Name + '.Rows', control.Rows);
      element.style.gridTemplateColumns = columns.length ? columns.map(trackText).join(' ') : 'repeat(' + place.columns(control) + ', minmax(0, 1fr))';
      element.style.gridTemplateRows = rows.map(trackText).join(' ');
      element.classList.toggle('bs-stack', control.Stack);
      var places = place.arrange(control);
      (part.children || []).forEach(function (child) {
        var where = places[child.control._uid];
        var style = child.element.style;
        var cell = where ? where.cell : null;
        var exact = where ? where.exact : false;
        style.gridArea = cell ? cell.top + ' / ' + cell.left + ' / ' + (cell.bottom + 1) + ' / ' + (cell.right + 1) : '';
        // An exact place is measured from the corner of its cell, or of the layout if it is in no cell.
        style.position = exact ? 'absolute' : '';
        style.left = exact ? size(child.control.X === '' ? 0 : child.control.X) : '';
        style.top = exact ? size(child.control.Y === '' ? 0 : child.control.Y) : '';
        style.width = size(child.control.Width);
        style.height = size(child.control.Height);
        style.order = where && where.line ? String(where.line) : '';
      });
    };
    part.update = part.arrange;
    return part;
  }

  /* ---- Drawers: tabs and split panes ------------------------------------------------ */

  /** Tabs: a row of captions, one for each Tab, and under it the sheets, of which the one in front is seen. */
  function drawTabs(control, view) {
    var element = view.make('div', 'bs-tabs');
    var list = view.make('div', 'bs-tab-list');
    var body = view.make('div', 'bs-tab-sheets');
    var captions = new Map();      // tab -> { item, button, label, mark, close }
    list.setAttribute('role', 'tablist');
    element.appendChild(list);
    element.appendChild(body);

    function usable(tab) {
      return view.enabled(control) && tab.Enabled;
    }

    function choose(tab) {
      if (!usable(tab) || control.Current === tab.Name) return;
      view.apply(control, function () {
        control.Current = tab.Name;
        control.fire('TabChanged');
      });
    }

    function close(tab) {
      view.raise(control, 'TabClose', [tab.Name]);
    }

    /** The arrows, Home and End go to another tab; Delete asks to close one that can close. */
    function key(event, tab) {
      if (event.key === 'Delete') {
        if (tab.CanClose) close(tab);
        return;
      }
      var tabs = control.Controls.filter(function (other) { return other.Visible && usable(other); });
      var at = tabs.indexOf(tab);
      var steps = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 };
      if (!Object.prototype.hasOwnProperty.call(steps, event.key) || !tabs.length) return;
      event.preventDefault();
      var chosen = tabs[(steps[event.key] + tabs.length) % tabs.length];
      choose(chosen);
      // At once, so that the next key already goes to the chosen tab.
      var caption = captions.get(chosen);
      if (caption) caption.button.focus();
    }

    function captionOf(tab) {
      var made = captions.get(tab);
      if (made) return made;
      made = {
        item: view.make('div', 'bs-tab-caption'),
        button: view.make('button', 'bs-tab-button'),
        label: view.make('span'),
        mark: view.make('span', 'bs-tab-mark'),
        close: view.make('button', 'bs-tab-close')
      };
      made.button.type = 'button';
      made.button.setAttribute('role', 'tab');
      made.mark.textContent = '\u25CF';
      made.mark.setAttribute('role', 'img');
      made.mark.setAttribute('aria-label', 'changed');
      made.close.type = 'button';
      made.close.tabIndex = -1;
      made.close.textContent = '\u00D7';
      made.button.appendChild(made.label);
      made.button.appendChild(made.mark);
      made.item.appendChild(made.button);
      made.item.appendChild(made.close);
      made.button.addEventListener('click', function () { choose(tab); });
      made.button.addEventListener('keydown', function (event) { key(event, tab); });
      made.close.addEventListener('click', function () { close(tab); });
      captions.set(tab, made);
      return made;
    }

    /** The captions as the tabs are now, and which sheet is in front. */
    function arrange() {
      var tabs = control.Controls;
      var front = control.Current;
      captions.forEach(function (caption, tab) {
        if (tabs.indexOf(tab) >= 0) return;
        if (caption.item.parentNode) caption.item.parentNode.removeChild(caption.item);
        captions.delete(tab);
      });
      tabs.forEach(function (tab, index) {
        var caption = captionOf(tab);
        if (list.children[index] !== caption.item) list.insertBefore(caption.item, list.children[index] || null);
        var isFront = tab.Name === front;
        var text = tab.Caption || tab.Name;
        caption.item.hidden = !tab.Visible;
        caption.item.classList.toggle('bs-front', isFront);
        setAttribute(caption.item, 'data-tab', tab.Name);
        setText(caption.label, text);
        setAttribute(caption.button, 'title', tab.ToolTip);
        caption.button.setAttribute('aria-selected', String(isFront));
        caption.button.tabIndex = isFront ? 0 : -1;
        caption.button.disabled = !usable(tab);
        caption.mark.hidden = !tab.Marked;
        caption.close.hidden = !tab.CanClose;
        caption.close.disabled = !view.enabled(control);
        setAttribute(caption.close, 'aria-label', 'Close ' + text);
        // A tab behind the others stays drawn, so that it is as the user left it when it comes back.
        var sheet = view.elementOf(tab);
        if (sheet) sheet.classList.toggle('bs-behind', !isFront);
      });
    }

    return { element: element, body: body, update: arrange, arrange: arrange };
  }

  function drawTab(control, view) {
    var element = view.make('div', 'bs-tab-sheet');
    element.setAttribute('role', 'tabpanel');
    return { element: element, body: element, update: function () {} };
  }

  /**
   * SplitPane: its two controls with a divider between them. The controls are in an element that
   * makes no box of its own, so that they and the divider lie in one line, the divider in the middle.
   */
  function drawSplitPane(control, view) {
    var element = view.make('div', 'bs-split');
    var body = view.make('div', 'bs-split-panes');
    var divider = view.make('div', 'bs-split-divider');
    var drag = null;      // while the divider is dragged: where it was taken hold of
    divider.setAttribute('role', 'separator');
    divider.setAttribute('aria-label', 'Size of the panes');
    element.appendChild(body);
    element.appendChild(divider);

    function isVertical() {
      return control.Direction === 'Vertical';
    }

    function both() {
      var panes = control.Controls;
      return panes.length === 2 && panes[0].Visible && panes[1].Visible;
    }

    function arrange() {
      var vertical = isVertical();
      var two = both();
      var sized = control.Sized === 'First' ? 0 : 1;
      element.classList.toggle('bs-vertical', vertical);
      // In a Layout the cell says how high it is; elsewhere its Height does, or it has a height to start with.
      var inLayout = control._container && control._container._type.place;
      if (!inLayout) element.style.height = size(control.Height) || '240px';
      divider.hidden = !two;
      divider.tabIndex = view.enabled(control) ? 0 : -1;
      divider.setAttribute('aria-orientation', vertical ? 'horizontal' : 'vertical');
      control.Controls.forEach(function (child, index) {
        var pane = view.elementOf(child);
        if (!pane) return;
        var hasSize = two && index === sized;
        pane.style.order = index === 0 ? '0' : '2';
        pane.style.flex = hasSize ? '0 1 ' + size(control.Position) : '1 1 0';
      });
    }

    /** Where the divider is now, from the start of the split pane. */
    function offsetNow() {
      var box = element.getBoundingClientRect();
      var own = divider.getBoundingClientRect();
      return isVertical() ? own.top - box.top : own.left - box.left;
    }

    /** Puts the divider at an offset, within what MinSize leaves, and says so in Position. */
    function moveTo(offset) {
      var box = element.getBoundingClientRect();
      var own = divider.getBoundingClientRect();
      var vertical = isVertical();
      var whole = vertical ? box.height - own.height : box.width - own.width;
      if (whole <= 0) return;
      var least = Math.min(control.MinSize, whole / 2);
      var wanted = control.Sized === 'First' ? offset : whole - offset;
      var pixels = Math.max(least, Math.min(wanted, whole - least));
      var all = vertical ? box.height : box.width;
      // Who wrote a percentage gets one back, so that the panes go on following the window.
      var position = typeof control.Position === 'string' ? Math.round(pixels / all * 1000) / 10 + '%' : Math.round(pixels);
      view.apply(control, function () { control.Position = position; });
    }

    function finish() {
      if (!drag) return;
      var moved = drag.moved;
      drag = null;
      if (moved) view.raise(control, 'Resized');
    }

    divider.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 || !view.enabled(control)) return;
      event.preventDefault();
      divider.focus();
      divider.setPointerCapture(event.pointerId);
      drag = { from: isVertical() ? event.clientY : event.clientX, offset: offsetNow(), moved: false };
    });
    divider.addEventListener('pointermove', function (event) {
      if (!drag) return;
      var by = (isVertical() ? event.clientY : event.clientX) - drag.from;
      if (!by && !drag.moved) return;
      drag.moved = true;
      moveTo(drag.offset + by);
    });
    divider.addEventListener('pointerup', finish);
    divider.addEventListener('lostpointercapture', finish);
    divider.addEventListener('keydown', function (event) {
      var ways = isVertical() ? { ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1 };
      var way = ways[event.key];
      if (!way || !view.enabled(control)) return;
      event.preventDefault();
      moveTo(offsetNow() + way * 20);
      view.raise(control, 'Resized');
    });

    return { element: element, body: body, update: arrange, arrange: arrange };
  }

  /* ---- Drawers: the controls ------------------------------------------------------ */

  function drawLabel(control, view) {
    var element = view.make('div', 'bs-text');
    return {
      element: element,
      update: function () {
        setText(element, control.Caption);
        setAttribute(element, 'data-style', control.Style);
      }
    };
  }

  function drawAlert(control, view) {
    var element = view.make('div', 'bs-alert');
    element.setAttribute('role', 'alert');
    return {
      element: element,
      update: function () {
        setText(element, control.Text);
        setAttribute(element, 'data-style', control.Style);
      }
    };
  }

  function drawButton(control, view) {
    var element = view.make('button', 'bs-button');
    element.type = 'button';
    return {
      element: element,
      focus: element,
      update: function () {
        setText(element, control.Caption);
        setAttribute(element, 'data-style', control.Style);
        element.disabled = !view.enabled(control);
      }
    };
  }

  /**
   * What the inputs share: a caption above, the box, and what is wrong with it below.
   * field.set(box) puts a box in, or another in its place; field.update() sets the rest.
   */
  function makeField(control, view, hasLabel) {
    var field = { element: view.make('div', 'bs-field'), box: null };
    var label = view.make('label', 'bs-label');
    var error = view.make('div', 'bs-error');
    label.htmlFor = view.id(control);
    error.id = view.id(control) + '-error';
    field.element.appendChild(label);
    field.element.appendChild(error);

    field.set = function (box) {
      box.id = view.id(control);
      box.setAttribute('aria-describedby', error.id);
      if (field.box) field.element.replaceChild(box, field.box);
      else field.element.insertBefore(box, error);
      field.box = box;
    };

    field.update = function () {
      var caption = hasLabel ? control.Label : '';
      setText(label, caption);
      label.hidden = caption === '';
      label.classList.toggle('bs-required', control.Required);
      setText(error, control.Error);
      error.hidden = control.Error === '';
      field.box.classList.toggle('bs-invalid', control.Error !== '');
      setAttribute(field.box, 'aria-invalid', control.Error !== '' ? 'true' : '');
      setAttribute(field.box, 'aria-required', control.Required ? 'true' : '');
    };
    return field;
  }

  function drawTextBox(control, view) {
    var field = makeField(control, view, true);
    var part = { element: field.element, focus: null };

    /** The box for one line, or the one for several: made when first needed, and when Multiline changes. */
    function box() {
      var wanted = control.Multiline ? 'textarea' : 'input';
      if (field.box && field.box.localName === wanted) return field.box;
      var made = view.make(wanted, 'bs-input');
      made.addEventListener('input', function () {
        view.apply(control, function () { control.Text = made.value; });
        view.raise(control, 'Change');
      });
      made.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && !control.Multiline) view.raise(control, 'Enter');
      });
      field.set(made);
      part.focus = made;
      return made;
    }

    part.update = function () {
      var input = box();
      if (control.Multiline) input.rows = Math.max(1, control.Rows);
      else input.type = control.Password ? 'password' : 'text';
      setAttribute(input, 'placeholder', control.Placeholder);
      setValue(input, control.Text);
      input.readOnly = control.Locked;
      input.disabled = !view.enabled(control);
      field.update();
    };
    box();
    return part;
  }

  /** A number as its box shows it while the person is elsewhere: by NumberFormat, in the patterns of the function Format. */
  function formatted(control) {
    var number = control._number;
    if (control.NumberFormat === '') return String(number);
    try {
      return String(B.builtins.functions.get('format').fn([number, control.NumberFormat], null, {}));
    } catch (error) {
      return String(number);
    }
  }

  function drawNumberBox(control, view) {
    var field = makeField(control, view, true);
    var input = view.make('input', 'bs-input bs-number');
    input.type = 'text';
    input.setAttribute('inputmode', 'decimal');
    field.set(input);

    /** While the person is in the box it shows what they typed; otherwise the number, formatted. */
    function show() {
      var isIn = view.document.activeElement === input;
      setValue(input, isIn || control._number === undefined ? control._entry : formatted(control));
    }

    /** The arrow keys add the increment, or take it off. */
    function step(direction) {
      var from = control._number === undefined ? 0 : control._number;
      var next = Number((from + direction * control.Increment).toPrecision(12));
      view.apply(control, function () { control._enter(String(next)); });
      show();
    }

    input.addEventListener('input', function () {
      if (!view.enabled(control)) return;
      view.apply(control, function () { control._enter(input.value); });
    });
    input.addEventListener('keydown', function (event) {
      if (control.Locked || !view.enabled(control)) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      step(event.key === 'ArrowUp' ? 1 : -1);
    });
    input.addEventListener('focus', show);
    input.addEventListener('blur', show);

    return {
      element: field.element,
      focus: input,
      update: function () {
        setAttribute(input, 'placeholder', control.Placeholder);
        show();
        input.readOnly = control.Locked;
        input.disabled = !view.enabled(control);
        field.update();
      }
    };
  }

  function drawDateBox(control, view) {
    var field = makeField(control, view, true);
    var input = view.make('input', 'bs-input bs-date');
    input.type = 'date';
    field.set(input);

    function day(limit) {
      return limit instanceof Date ? F.isoDate(limit).slice(0, 10) : '';
    }

    input.addEventListener('input', function () {
      if (!view.enabled(control)) return;
      view.apply(control, function () { control._enter(input.value, input.validity.badInput); });
    });

    // A date that is half typed changes nothing in the box as the browser sees it, so the control hears of it when the person leaves.
    input.addEventListener('blur', function () {
      if (!input.validity.badInput || control._unfinished) return;
      view.apply(control, function () { control._enter('', true); });
    });

    return {
      element: field.element,
      focus: input,
      update: function () {
        // A date the person has half typed is theirs: the box is left as it is until it is a date or empty.
        if (!control._unfinished) setValue(input, control._date ? day(control._date) : '');
        setAttribute(input, 'min', day(control.Min));
        setAttribute(input, 'max', day(control.Max));
        input.readOnly = control.Locked;
        input.disabled = !view.enabled(control);
        field.update();
      }
    };
  }

  function drawCheckBox(control, view) {
    var field = makeField(control, view, false);
    var line = view.make('label', 'bs-check');
    var input = view.make('input', '');
    var caption = view.make('span', '');
    input.type = 'checkbox';
    line.appendChild(input);
    line.appendChild(caption);
    field.set(line);
    field.element.classList.add('bs-checkfield');

    // The tick is taken here, before the form hears the click, so that a Click procedure reads the new Value.
    input.addEventListener('click', function () {
      view.apply(control, function () { control.Value = input.checked; });
      view.raise(control, 'Change');
      view.raise(control, 'Click');
    });

    return {
      element: field.element,
      focus: input,
      update: function () {
        setText(caption, control.Caption);
        if (input.checked !== control.Value) input.checked = control.Value;
        input.disabled = control.Locked || !view.enabled(control);
        field.update();
      }
    };
  }

  /** Makes the items of a list control those given, leaving them alone if they are the same already. */
  function fillOptions(select, items, view) {
    var same = select.options.length === items.length && items.every(function (item, index) { return select.options[index].text === item; });
    if (same) return;
    while (select.options.length) select.remove(0);
    items.forEach(function (item) {
      var option = view.make('option', '');
      option.text = item;
      select.add(option);
    });
  }

  /**
   * A ComboBox or a ListBox. "blank" is how many empty items come before those of the list:
   * a drop-down needs one to show that nothing is chosen.
   */
  function drawList(control, view, hasLabel, blank, rows) {
    var field = makeField(control, view, hasLabel);
    var select = view.make('select', 'bs-input bs-list');
    if (rows) select.size = rows;
    field.set(select);

    select.addEventListener('change', function () {
      view.apply(control, function () { control.ListIndex = select.selectedIndex - blank; });
      view.raise(control, 'Change');
      view.raise(control, 'Click');
    });
    select.addEventListener('dblclick', function () {
      if (control._type.raises.indexOf('DblClick') >= 0) view.raise(control, 'DblClick');
    });

    return {
      element: field.element,
      focus: select,
      update: function () {
        var items = blank ? [''].concat(control.List) : control.List.slice();
        fillOptions(select, items, view);
        var wanted = control.ListIndex + blank;
        if (select.selectedIndex !== wanted) select.selectedIndex = wanted;
        select.disabled = control.Locked || !view.enabled(control);
        field.update();
      }
    };
  }

  function drawComboBox(control, view) {
    return drawList(control, view, true, 1, 0);
  }

  function drawListBox(control, view) {
    return drawList(control, view, false, 0, 6);
  }

  /**
   * A Tree: one line for each item whose branches are open, indented by its depth. One line takes
   * the Tab key, the selected one or the first; the arrow keys go on from there.
   */
  function drawTree(control, view) {
    var element = view.make('div', 'bs-tree');
    var takeFocus = false;      // after a key: the line gone to takes the focus when it is drawn
    element.setAttribute('role', 'tree');

    function rowOf(node) {
      for (var current = node; current && current !== element; current = current.parentNode) {
        if (current.classList && current.classList.contains('bs-tree-item')) return current;
      }
      return null;
    }

    function select(path) {
      if (path === control.Selected) return;
      view.apply(control, function () { control.Selected = path; });
      view.raise(control, 'ItemSelected', [path]);
    }

    function toggle(row) {
      view.apply(control, function () {
        if (row.open) control.Collapse(row.path);
        else control.Expand(row.path);
      });
    }

    /** A double click or Enter: a branch opens or closes, any other item is opened by the program. */
    function open(row) {
      if (row.branch) toggle(row);
      else view.raise(control, 'ItemOpened', [row.path]);
    }

    function find(line) {
      var rows = F.treeRows(control);
      var at = rows.findIndex(function (row) { return row.path === line.dataset.path; });
      return { rows: rows, at: at, row: rows[at] };
    }

    element.addEventListener('click', function (event) {
      var line = rowOf(event.target);
      if (!line || !view.enabled(control)) return;
      var found = find(line);
      if (!found.row) return;
      select(found.row.path);
      if (event.target.classList.contains('bs-tree-arrow') && found.row.branch) toggle(found.row);
    });

    element.addEventListener('dblclick', function (event) {
      var line = rowOf(event.target);
      if (!line || !view.enabled(control) || event.target.classList.contains('bs-tree-arrow')) return;
      var found = find(line);
      if (found.row) open(found.row);
    });

    element.addEventListener('keydown', function (event) {
      var line = rowOf(event.target);
      if (!line || !view.enabled(control) || event.ctrlKey || event.altKey || event.metaKey) return;
      var found = find(line);
      var rows = found.rows;
      var row = found.row;
      if (!row) return;
      var to = found.at;
      if (event.key === 'ArrowDown') to = found.at + 1;
      else if (event.key === 'ArrowUp') to = found.at - 1;
      else if (event.key === 'Home') to = 0;
      else if (event.key === 'End') to = rows.length - 1;
      else if (event.key === 'ArrowRight') {
        if (row.branch && !row.open) toggle(row);
        else if (row.filled) to = found.at + 1;
      } else if (event.key === 'ArrowLeft') {
        if (row.open) {
          toggle(row);
        } else if (row.level > 1) {
          var around = row.path.slice(0, row.path.lastIndexOf('/'));
          to = rows.findIndex(function (other) { return other.path === around; });
        }
      } else if (event.key === 'Enter') open(row);
      else return;
      event.preventDefault();
      takeFocus = true;
      if (to !== found.at && rows[to]) select(rows[to].path);
      // What a key did not draw anew still has the focus where it was.
      takeFocus = false;
    });

    return {
      element: element,
      update: function () {
        var rows = F.treeRows(control);
        var enabled = view.enabled(control);
        var selected = control.Selected;
        var hadFocus = takeFocus || element.contains(document.activeElement);
        var stop = null;
        // In a Layout the cell says how high it is; elsewhere its Height does, or it has a height to start with.
        var inLayout = control._container && control._container._type.place;
        if (!inLayout) element.style.height = size(control.Height) || '200px';
        element.classList.toggle('bs-disabled', !enabled);
        setAttribute(element, 'aria-disabled', enabled ? '' : 'true');
        var lines = rows.map(function (row, index) {
          var line = view.make('div', 'bs-tree-item');
          var arrow = view.make('span', 'bs-tree-arrow');
          var text = view.make('span', 'bs-tree-text');
          var isStop = selected ? row.path === selected : index === 0;
          line.setAttribute('role', 'treeitem');
          line.dataset.path = row.path;
          line.setAttribute('aria-level', String(row.level));
          line.setAttribute('aria-selected', row.path === selected ? 'true' : 'false');
          if (row.branch) line.setAttribute('aria-expanded', row.open ? 'true' : 'false');
          line.style.paddingLeft = (4 + (row.level - 1) * 16) + 'px';
          // A tree that cannot be used takes no focus, not from a click either.
          if (enabled) line.tabIndex = isStop ? 0 : -1;
          text.textContent = row.text;
          line.appendChild(arrow);
          line.appendChild(text);
          if (isStop) stop = line;
          return line;
        });
        element.replaceChildren.apply(element, lines);
        if (hadFocus && stop && enabled) stop.focus();
      }
    };
  }

  /* ---- Drawers: the grid ------------------------------------------------------------- */

  var GRID_ROW = 28;          // the height of a line of a grid, in pixels
  var GRID_MARGIN = 6;        // rows drawn above and below what can be seen
  var GRID_SHARE = 128;       // the least width of a column that has none of its own, in pixels

  /** The nearest element around a node, the node included, that a selector fits and that is inside "within". */
  function closestIn(node, selector, within) {
    var found = node && node.closest ? node.closest(selector) : null;
    return found && within.contains(found) ? found : null;
  }

  /**
   * Draws what a grid or a table holds (forms/grid.js) and turns keys, mouse and clipboard into calls on it.
   * It draws only the rows on screen, and changes elements in place rather than making new ones.
   */
  class GridView {
    constructor(host, control, view) {
      this.host = host;
      this.control = control;
      this.content = control._content;
      this.view = view;
      this.rowHeight = GRID_ROW;
      this.rows = new Map();              // pos -> { node, cells: [{ node, text, classes, error }] }
      this.columns = null;                // the columns on screen, once drawn
      this.columnKey = null;
      this.heads = [];
      this.lefts = [];
      this.frozenWidth = 0;
      this.hasHead = false;
      this.hasFoot = false;
      this.stood = [];                    // the columns of a Table that a heading stands for
      this.resized = false;               // a column is being made wider: the click that ends it is not one on the heading
      this.enabled = null;
      this.edit = null;                   // while a cell is open: { pos, column, cell, node, input, original }
      this.dragging = null;

      host.style.setProperty('--bs-grid-row', this.rowHeight + 'px');
      host.setAttribute('role', 'grid');
      host.setAttribute('aria-multiselectable', 'true');
      this.scroller = this.make('div', 'bs-grid-scroll', host, 'presentation');
      this.inner = this.make('div', 'bs-grid-inner', this.scroller, 'presentation');
      this.head = this.make('div', 'bs-grid-line bs-grid-head', this.inner, 'row');
      this.body = this.make('div', 'bs-grid-body', this.inner, 'rowgroup');
      this.foot = this.make('div', 'bs-grid-line bs-grid-foot bs-grid-none', this.inner, 'row');

      var self = this;
      this.scroller.addEventListener('scroll', function () { self.drawRows(); }, { passive: true });
      this.listen();
      // A column of a Table changed, came or went: the table is drawn again.
      view._offs.push(view.registry.on('change', function (changed) {
        if (changed === control || changed._container === control) self.draw();
      }));
      // It is drawn when it comes on screen, and again when it gets another size.
      var Observer = view.document.defaultView.ResizeObserver;
      if (Observer) new Observer(function () { self.draw(); }).observe(host);
    }

    make(tag, classes, parent, role) {
      var node = this.view.make(tag, classes);
      if (role) node.setAttribute('role', role);
      if (parent) parent.appendChild(node);
      return node;
    }

    /** Does what the user did, and lets what goes wrong be reported. */
    apply(action) {
      this.view.apply(this.control, action);
    }

    /* ---- drawing ---- */

    draw() {
      var content = this.content;
      var enabled = this.view.enabled(this.control);
      if (this.enabled !== enabled) {
        this.enabled = enabled;
        setAttribute(this.host, 'aria-disabled', enabled ? '' : 'true');
        if (!enabled) this.finish(false);
      }
      if (!this.scroller.offsetWidth) return;        // not on screen yet
      content.clamp();
      content.calculated();                          // what is still to be worked out announces itself
      this.columns = content.visible();
      this.drawColumns();
      this.drawFoot();
      this.setHeight();
      setAttribute(this.host, 'aria-label', this.control.ToolTip || this.control.Name);
      setAttribute(this.host, 'aria-readonly', this.control.Locked ? 'true' : '');
      setAttribute(this.host, 'aria-rowcount', content.lines() + 1);
      setAttribute(this.host, 'aria-colcount', this.columns.length);
      if (content.reveal) {
        content.reveal = false;
        this.scrollToCurrent();
      }
      this.drawRows();
    }

    /** The headings, and everything that depends on which columns there are and how wide. */
    drawColumns() {
      var self = this;
      var content = this.content;
      var columns = this.columns;
      var sorted = content.sorted;
      var frozen = this.control.FrozenColumns;
      var key = JSON.stringify([frozen, this.scroller.clientWidth, columns.map(function (column) {
        var way = sorted && sorted.column === column ? sorted.descending : null;
        return [column._slot, column.Name, column.Caption, column.Kind, column.Width, column.Align, way];
      })]);
      if (key === this.columnKey) return;
      this.columnKey = key;

      var widths = columns.map(function (column) { return column.Width > 0 ? column.Width + 'px' : 'minmax(' + GRID_SHARE + 'px, 1fr)'; });
      var least = columns.reduce(function (sum, column) { return sum + (column.Width > 0 ? column.Width : GRID_SHARE); }, 0);
      this.inner.style.setProperty('--bs-grid-columns', widths.join(' ') || '1fr');
      this.inner.style.minWidth = least + 'px';
      this.hasHead = content.isTable || columns.some(function (column) { return column.Caption; });
      this.head.classList.toggle('bs-grid-none', !this.hasHead);
      this.head.textContent = '';
      // In a Table a heading stands for its column, so that a designer finds the column by it.
      this.stood.forEach(function (column) { self.view.stand(column, null); });
      this.stood = content.isTable ? columns.slice() : [];
      this.heads = columns.map(function (column, i) {
        var node = self.make('div', 'bs-grid-cell' + self.alignment(column), self.head, 'columnheader');
        var text = self.make('span', 'bs-grid-text', node);
        text.textContent = column.Caption || (content.isTable ? column.Name : '');
        if (!content.isTable) node.title = column.Caption;
        node.setAttribute('aria-colindex', i + 1);
        node.setAttribute('data-col', i);
        if (sorted && sorted.column === column) {
          node.setAttribute('aria-sort', sorted.descending ? 'descending' : 'ascending');
          self.make('span', 'bs-grid-sign', node).textContent = sorted.descending ? '\u25BC' : '\u25B2';
        }
        self.make('span', 'bs-grid-grip', node).setAttribute('data-grip', i);
        if (content.isTable) self.view.stand(column, node);
        return node;
      });
      if (content.isTable && !columns.length) this.make('div', 'bs-grid-cell bs-grid-fixed', this.head).textContent = 'No columns';
      var left = 0;
      this.lefts = this.heads.map(function (node, i) {
        var mine = i < frozen ? left : null;
        left += node.getBoundingClientRect().width;
        self.freeze(node, mine);
        return mine;
      });
      this.frozenWidth = this.heads.slice(0, frozen).reduce(function (sum, node) { return sum + node.getBoundingClientRect().width; }, 0);

      if (this.edit) this.finish(true);              // the cell it stands in is about to go
      this.rows.forEach(function (row) { row.node.remove(); });
      this.rows.clear();
    }

    /** A cell of a column that stays in place when the rest is scrolled sideways. */
    freeze(node, left) {
      if (left === null || left === undefined) return;
      node.classList.add('bs-grid-frozen');
      node.style.left = left + 'px';
    }

    /** Where the cells of a column stand: as its Align says, else numbers on the right and ticks in the middle. */
    alignment(column) {
      var align = column.Align;
      if (!align) align = column.Kind === 'Number' || column.Kind === 'Money' ? 'Right' : (column.Kind === 'Check' ? 'Center' : 'Left');
      return { Left: '', Center: ' bs-grid-center', Right: ' bs-grid-right' }[align];
    }

    /** The line of totals at the bottom, when a column has a Total. */
    drawFoot() {
      var self = this;
      var content = this.content;
      var has = this.columns.some(function (column) { return column.Total; });
      this.hasFoot = has;
      this.foot.classList.toggle('bs-grid-none', !has);
      this.foot.textContent = '';
      if (!has) return;
      this.columns.forEach(function (column, i) {
        var node = self.make('div', 'bs-grid-cell' + self.alignment(column), self.foot, 'gridcell');
        self.freeze(node, self.lefts[i]);
        if (!column.Total) return;
        var value = content.total(column);
        var text = column.Total === 'Count' ? String(value) : content.format(column, value);
        self.make('span', 'bs-grid-text', node).textContent = text;
        node.title = column.Total;
      });
    }

    setHeight() {
      var lines = this.content.lines();
      this.body.style.height = lines * this.rowHeight + 'px';
      var shown = Math.max(1, Math.min(lines, this.control.VisibleRows)) + (this.hasHead ? 1 : 0) + (this.hasFoot ? 1 : 0);
      // In a Layout a rule of the stylesheet takes the place of this height.
      this.scroller.style.height = shown * this.rowHeight + (this.scroller.offsetHeight - this.scroller.clientHeight) + 'px';
    }

    drawRows() {
      if (!this.columns || !this.scroller.offsetWidth) return;
      var self = this;
      var height = this.rowHeight;
      var lines = this.content.lines();
      var first = Math.max(0, Math.floor(this.scroller.scrollTop / height) - GRID_MARGIN);
      var last = Math.min(lines - 1, Math.ceil((this.scroller.scrollTop + this.scroller.clientHeight) / height) + GRID_MARGIN);
      this.rows.forEach(function (row, pos) {
        if ((pos < first || pos > last) && !(self.edit && self.edit.pos === pos && pos < lines)) {
          row.node.remove();
          self.rows.delete(pos);
        }
      });
      var added = this.view.document.createDocumentFragment();
      for (var pos = first; pos <= last; pos++) {
        var row = this.rows.get(pos);
        if (!row) {
          row = this.makeRow(pos);
          added.appendChild(row.node);
          this.rows.set(pos, row);
        }
      }
      this.body.appendChild(added);
      var range = this.content.range();
      this.rows.forEach(function (row, pos) { self.paintRow(row, pos, range); });
      var current = this.rows.get(this.content.at.pos);
      var cell = current ? current.cells[this.content.at.col] : null;
      setAttribute(this.host, 'aria-activedescendant', cell ? cell.node.id : '');
    }

    makeRow(pos) {
      var self = this;
      var node = this.make('div', 'bs-grid-line', null, 'row');
      node.style.top = pos * this.rowHeight + 'px';
      node.setAttribute('aria-rowindex', pos + 2);
      return {
        node: node,
        cells: this.columns.map(function (column, i) {
          var cell = self.make('div', '', node, 'gridcell');
          cell.id = self.host.id + '-' + pos + '-' + i;
          cell.setAttribute('data-pos', pos);
          cell.setAttribute('data-col', i);
          cell.setAttribute('aria-colindex', i + 1);
          if (i < self.control.FrozenColumns) cell.style.left = self.lefts[i] + 'px';
          var text = self.make('span', 'bs-grid-text', cell);
          // A tick box that is only a picture, and the sign that a cell opens a list or a calendar.
          var sign = null;
          if (column.Kind === 'Check') sign = self.make('span', 'bs-grid-check', cell);
          if (column.Kind === 'Choice' || column.Kind === 'Date') {
            sign = self.make('span', 'bs-grid-open', cell);
            sign.textContent = '\u25BE';
          }
          return { node: cell, text: text, sign: sign, classes: null, error: '' };
        })
      };
    }

    paintRow(row, pos, range) {
      var content = this.content;
      var record = content.shown()[pos];
      for (var i = 0; i < this.columns.length; i++) {
        var column = this.columns[i];
        var cell = row.cells[i];
        var error = record ? content.errorOf(record, column) : '';
        var text = record ? content.shownText(record, column) : '';
        var current = pos === content.at.pos && i === content.at.col;
        var selected = pos >= range.top && pos <= range.bottom && i >= range.left && i <= range.right;
        var editable = content.canEdit(column);
        // A Check cell shows a tick box; one that holds what is no tick shows that text.
        var ticked = null;
        if (column.Kind === 'Check' && !error) {
          ticked = !!record && record.cells[column._slot] === true;
          text = '';
        }
        var classes = 'bs-grid-cell' + this.alignment(column) + (ticked === null && column.Kind === 'Check' ? ' bs-grid-unticked' : '') +
          (i < this.control.FrozenColumns ? ' bs-grid-frozen' : '') + (current ? ' bs-grid-current' : '') +
          (selected ? ' bs-grid-selected' : '') + (error ? ' bs-grid-bad' : '') + (editable ? '' : ' bs-grid-fixed') +
          (this.edit && this.edit.cell === cell ? ' bs-grid-editing' : '');
        if (cell.classes !== classes) {
          cell.classes = classes;
          cell.node.className = classes;
          setAttribute(cell.node, 'aria-selected', selected ? 'true' : 'false');
          setAttribute(cell.node, 'aria-invalid', error ? 'true' : '');
          setAttribute(cell.node, 'aria-readonly', editable ? '' : 'true');
        }
        if (cell.text.textContent !== text) cell.text.textContent = text;
        if (column.Kind === 'Check') {
          cell.sign.classList.toggle('bs-grid-ticked', !!ticked);
          setAttribute(cell.node, 'aria-label', ticked === null ? '' : (ticked ? 'ticked' : 'not ticked'));
        }
        if (cell.error !== error) {
          cell.error = error;
          cell.node.title = error;
        }
      }
    }

    scrollToCurrent() {
      var at = this.content.at;
      var scroller = this.scroller;
      var height = this.rowHeight;
      var top = at.pos * height;
      var room = scroller.clientHeight - (this.hasHead ? height : 0) - (this.hasFoot ? height : 0);
      if (top < scroller.scrollTop) scroller.scrollTop = top;
      else if (top + height > scroller.scrollTop + room) scroller.scrollTop = top + height - room;
      if (at.col < this.control.FrozenColumns || !this.heads[at.col]) return;
      var left = this.heads.slice(0, at.col).reduce(function (sum, node) { return sum + node.offsetWidth; }, 0);
      var width = this.heads[at.col].offsetWidth;
      if (left - this.frozenWidth < scroller.scrollLeft) scroller.scrollLeft = left - this.frozenWidth;
      else if (left + width > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = left + width - scroller.clientWidth;
    }

    /* ---- typing in a cell ---- */

    /**
     * Opens the current cell: with what is in it, or empty because the user started typing.
     * A Choice cell opens as a list, a Date cell with the browser's calendar beside the text;
     * "showList" opens the list or the calendar at once. A Check cell is ticked, not opened.
     */
    open(replace, showList) {
      var self = this;
      var content = this.content;
      var column = content.current();
      var pos = content.at.pos;
      if (this.edit || !column || pos >= content.lines() || !content.canEdit(column) || column.Kind === 'Check') return false;
      this.scrollToCurrent();
      this.drawRows();
      var cell = this.rows.get(pos).cells[content.at.col];
      var original = content.editText(content.shown()[pos], column);
      var node = this.make('div', 'bs-grid-editor', cell.node);
      var input;
      if (column.Kind === 'Choice') {
        input = this.make('select', '', node);
        var choices = [''].concat(column.Choices);
        if (original !== '' && column.Choices.indexOf(original) < 0) choices.push(original);
        choices.forEach(function (choice) { self.make('option', '', input).textContent = choice; });
        input.value = original;
      } else {
        input = this.make('input', '', node);
        input.type = 'text';
        input.autocomplete = 'off';
        if (column.Kind === 'Number' || column.Kind === 'Money') input.inputMode = 'decimal';
        input.value = replace ? '' : original;
      }
      input.setAttribute('aria-label', column.Caption || (content.isTable ? column.Name : 'Column ' + column.Name));
      this.edit = { pos: pos, column: column, cell: cell, node: node, input: input, original: original, calendar: null };
      if (column.Kind === 'Date') this.addCalendar(node, input, column);
      cell.node.classList.add('bs-grid-editing');
      input.focus({ preventScroll: true });
      if (input.setSelectionRange) input.setSelectionRange(input.value.length, input.value.length);
      node.addEventListener('focusout', function (event) {
        var to = event.relatedTarget;
        // Going to another window and back is not leaving the cell.
        if (!self.edit || self.edit.node !== node || (to && node.contains(to)) || self.view.document.activeElement === event.target) return;
        self.apply(function () { self.finish(true, !!to && self.host.contains(to)); });
      });
      if (showList) this.showList();
      return true;
    }

    /** The browser's own calendar, beside the text: it belongs to a date field that is not itself seen. */
    addCalendar(node, input, column) {
      var self = this;
      var field = this.make('input', 'bs-grid-date', node);
      field.type = 'date';
      field.tabIndex = -1;
      field.setAttribute('aria-hidden', 'true');
      if (column.Min instanceof Date) field.min = F.isoDate(column.Min).slice(0, 10);
      if (column.Max instanceof Date) field.max = F.isoDate(column.Max).slice(0, 10);
      var button = this.make('button', 'bs-grid-calendar', node);
      button.type = 'button';
      button.tabIndex = -1;
      button.textContent = '\u25BE';
      button.setAttribute('aria-label', 'Calendar');
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        self.showList();
      });
      field.addEventListener('change', function () {
        var date = F.parseDate(field.value);
        if (!date) return;
        input.value = F.dateText(date);
        input.focus({ preventScroll: true });
      });
      this.edit.calendar = field;
    }

    /** Opens the list of choices or the calendar. Not every browser lets a page do that; the user then opens it. */
    showList() {
      var edit = this.edit;
      var target = edit.calendar || (edit.column.Kind === 'Choice' ? edit.input : null);
      if (!target || typeof target.showPicker !== 'function') return;
      if (edit.calendar) {
        var date = F.parseDate(edit.input.value);
        edit.calendar.value = date ? F.isoDate(date).slice(0, 10) : '';
      }
      try {
        target.showPicker();
      } catch (error) {
        if (error.name !== 'NotAllowedError' && error.name !== 'InvalidStateError' && error.name !== 'SecurityError') throw error;
      }
    }

    /** Closes the cell, taking over what was typed or not. "refocus": the grid keeps the keyboard. */
    finish(accept, refocus) {
      var edit = this.edit;
      if (!edit) return;
      this.edit = null;
      var text = edit.input.value;
      edit.cell.node.classList.remove('bs-grid-editing');
      edit.cell.classes = null;
      if (refocus) this.host.focus({ preventScroll: true });
      edit.node.remove();
      if (accept && text !== edit.original) this.content.enter([{ pos: edit.pos, column: edit.column, text: text }]);
      else this.content.announce();
    }

    /** Ticks the current cell of a Check column, or takes the tick away. */
    toggle() {
      var content = this.content;
      var column = content.current();
      var record = content.shown()[content.at.pos];
      if (!column || column.Kind !== 'Check' || !content.canEdit(column)) return;
      var isTicked = !!record && record.cells[column._slot] === true;
      content.enter([{ pos: content.at.pos, column: column, text: isTicked ? 'False' : 'True' }]);
    }

    /* ---- keys, mouse, clipboard ---- */

    listen() {
      var self = this;
      var host = this.host;

      function on(name, handler) {
        host.addEventListener(name, function (event) {
          if (!self.view.enabled(self.control)) return;
          self.apply(function () { handler.call(self, event); });
        });
      }
      on('keydown', this.keyDown);
      on('pointerdown', this.pointerDown);
      on('click', this.click);
      on('dblclick', function (event) {
        if (!this.edit && closestIn(event.target, '[data-pos]', host)) this.open(false, true);
      });
      on('copy', function (event) { this.clipboard(event, false); });
      on('cut', function (event) { this.clipboard(event, true); });
      on('paste', function (event) {
        if (this.edit) return;
        event.preventDefault();
        var text = event.clipboardData.getData('text/plain');
        if (text !== '') this.content.paste(text);
      });
      // Text that is cut off is shown in full as a tip; an error has its own.
      host.addEventListener('pointerover', function (event) {
        var cell = closestIn(event.target, '.bs-grid-body [data-pos]', host);
        if (!cell || cell.getAttribute('aria-invalid')) return;
        var text = cell.firstChild;
        cell.title = text.scrollWidth > text.clientWidth ? text.textContent : '';
      });
    }

    /** The user copies or cuts: the selected cells go to the clipboard as text. */
    clipboard(event, cut) {
      if (this.edit) return;
      event.preventDefault();
      event.clipboardData.setData('text/plain', this.content.copy());
      if (cut) this.content.empty();
    }

    keyDown(event) {
      if (event.isComposing || event.defaultPrevented) return;
      if (this.edit) this.keyInCell(event);
      else this.keyInGrid(event);
    }

    keyInCell(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.finish(false, true);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        this.finish(true, true);
        this.move(event.shiftKey ? -1 : 1, 0, false);
      } else if (event.key === 'Tab') {
        this.finish(true, true);
        if (this.content.step(event.shiftKey ? -1 : 1)) event.preventDefault();
      } else if (event.key === 'ArrowDown' && event.altKey && this.edit.calendar) {
        event.preventDefault();
        this.showList();
      }
    }

    move(lines, cols, extend) {
      var at = this.content.at;
      this.content.select(at.pos + lines, at.col + cols, extend, true);
    }

    keyInGrid(event) {
      var content = this.content;
      var at = content.at;
      var ctrl = event.ctrlKey || event.metaKey;
      var lastPos = content.lines() - 1;
      var lastCol = content.visible().length - 1;
      var page = Math.max(1, Math.floor(this.scroller.clientHeight / this.rowHeight) - (this.hasHead ? 1 : 0) - (this.hasFoot ? 1 : 0) - 1);
      var to = null;
      switch (event.key) {
        case 'ArrowUp': to = [ctrl ? 0 : at.pos - 1, at.col]; break;
        case 'ArrowDown': to = [ctrl ? lastPos : at.pos + 1, at.col]; break;
        case 'ArrowLeft': to = [at.pos, ctrl ? 0 : at.col - 1]; break;
        case 'ArrowRight': to = [at.pos, ctrl ? lastCol : at.col + 1]; break;
        case 'PageUp': to = [at.pos - page, at.col]; break;
        case 'PageDown': to = [at.pos + page, at.col]; break;
        case 'Home': to = [ctrl ? 0 : at.pos, 0]; break;
        case 'End': to = [ctrl ? lastPos : at.pos, lastCol]; break;
        case 'Tab':
          // Past the last cell the key is the browser's, and leaves the grid.
          if (!ctrl && content.step(event.shiftKey ? -1 : 1)) event.preventDefault();
          return;
        case 'Enter':
          event.preventDefault();
          this.move(event.shiftKey ? -1 : 1, 0, false);
          return;
        case 'F2':
          event.preventDefault();
          this.open(false);
          return;
        case 'Delete':
        case 'Backspace':
          event.preventDefault();
          if (event.key === 'Delete' && ctrl) content.deleteRows();
          else content.empty();
          return;
      }
      if (to) {
        if (event.altKey) return;
        event.preventDefault();
        content.select(to[0], to[1], event.shiftKey, true);
        return;
      }
      if (ctrl && !event.altKey) {
        var key = event.key.toLowerCase();
        if (key === 'a') {
          content.select(lastPos, lastCol, false, false);
          content.anchor = { pos: 0, col: 0 };
        }
        if ((key === 'z' || key === 'y') && !this.control.Locked) {
          if (key === 'y' || event.shiftKey) content.redo();
          else content.undo();
        }
        if (key === 'a' || key === 'z' || key === 'y') event.preventDefault();
        return;
      }
      if (event.key === ' ' && content.current() && content.current().Kind === 'Check') {
        event.preventDefault();
        this.toggle();
        return;
      }
      // The cell opens while the key is going down, so the character itself still lands in it.
      var characters = Array.from(event.key).length === 1 && !event.metaKey && (!event.ctrlKey || event.altKey);
      if (characters && this.open(true) !== true && event.key === ' ') event.preventDefault();
    }

    pointerDown(event) {
      if (event.button !== 0 || (this.edit && this.edit.node.contains(event.target))) return;
      var grip = closestIn(event.target, '[data-grip]', this.host);
      if (this.edit) this.finish(true, true);
      if (grip) {
        event.preventDefault();
        this.resize(Number(grip.getAttribute('data-grip')), event.clientX);
        return;
      }
      var cell = closestIn(event.target, '[data-pos]', this.host);
      if (!cell) return;
      this.host.focus({ preventScroll: true });
      this.content.select(Number(cell.getAttribute('data-pos')), Number(cell.getAttribute('data-col')), event.shiftKey, true);
      if (event.pointerType !== 'touch') this.follow(this.dragOver);     // a finger scrolls
    }

    /** Calls "moved" for the pointer until its button is up again. */
    follow(moved) {
      this.stopDragging();
      var self = this;
      var page = this.view.document;
      function move(event) { self.apply(function () { moved.call(self, event); }); }
      function stop() { self.stopDragging(); }
      page.addEventListener('pointermove', move);
      page.addEventListener('pointerup', stop);
      page.addEventListener('pointercancel', stop);
      this.dragging = function () {
        page.removeEventListener('pointermove', move);
        page.removeEventListener('pointerup', stop);
        page.removeEventListener('pointercancel', stop);
      };
    }

    stopDragging() {
      if (this.dragging) this.dragging();
      this.dragging = null;
    }

    /** Selecting a range by dragging; past the edge the grid scrolls along. */
    dragOver(event) {
      var body = this.body.getBoundingClientRect();
      var at = this.content.at;
      var seen = this.scroller.getBoundingClientRect();
      var pos = Math.floor((event.clientY - body.top) / this.rowHeight);
      if (event.clientY < seen.top + (this.hasHead ? this.rowHeight : 0)) pos = at.pos - 1;
      else if (event.clientY > seen.bottom) pos = at.pos + 1;
      var x = Math.max(seen.left + 1, Math.min(event.clientX, seen.left + this.scroller.clientWidth - 1));
      var col = at.col;
      for (var i = this.heads.length - 1; i >= 0; i--) {
        var head = this.heads[i].getBoundingClientRect();
        if (x >= head.left && x < head.right) col = i;        // the frozen ones lie on top, so they are looked at last
      }
      if (event.clientX >= seen.right) col = at.col + 1;
      if (event.clientX < seen.left) col = at.col - 1;
      pos = Math.max(0, Math.min(pos, this.content.lines() - 1));
      col = Math.max(0, Math.min(col, this.columns.length - 1));
      if (pos !== at.pos || col !== at.col) this.content.select(pos, col, true, true);
    }

    /** The edge of a heading is dragged: its column is as wide as the user makes it, while the form is shown. */
    resize(col, from) {
      var self = this;
      var column = this.columns[col];
      var width = this.heads[col].offsetWidth;
      this.resized = true;
      this.follow(function (event) {
        column.Width = Math.max(24, Math.round(width + event.clientX - from));
        this.content.announce();
      });
      var stop = this.dragging;
      this.dragging = function () {
        stop();
        // The click that ends the drag is not one on the heading.
        self.view.document.defaultView.setTimeout(function () { self.resized = false; }, 0);
      };
    }

    /** A click on a heading of a Table sorts by its column; one on a tick box ticks it, one on the sign of a list opens it. */
    click(event) {
      if (this.edit) return;
      var head = closestIn(event.target, '.bs-grid-head [data-col]', this.host);
      if (head) {
        if (this.content.isTable && !this.resized) this.content.sortNext(this.columns[Number(head.getAttribute('data-col'))]);
        return;
      }
      if (event.shiftKey) return;
      if (closestIn(event.target, '.bs-grid-check', this.host)) this.toggle();
      else if (closestIn(event.target, '.bs-grid-open', this.host)) this.open(false, true);
    }
  }

  function drawGrid(control, view) {
    var field = makeField(control, view, false);
    var host = view.make('div', 'bs-grid');
    field.element.classList.add('bs-grid-field');
    field.set(host);
    var grid = new GridView(host, control, view);
    return {
      element: field.element,
      focus: host,
      update: function () {
        field.update();
        grid.draw();
      }
    };
  }

  /* ---- Drawers: the property grid ------------------------------------------------------ */

  var PROPERTY_NUMBERS = /^(Integer|Long|Byte|Number|Double|Single|Currency)$/;

  /** Which editor an entry of a property grid gets. */
  function propertyKind(entry) {
    if (entry.IsFixed) return 'fixed';
    if (entry.Choices && entry.Choices.length) return 'choice';
    if (entry.Type === 'Boolean') return 'check';
    return entry.Type === 'Array' || entry.Editor === 'multiline' || entry.Editor === 'list' ? 'lines' : 'line';
  }

  function propertyText(entry) {
    var value = entry.Value;
    if (entry.IsMixed || value === undefined || value === null) return '';
    if (Array.isArray(value)) return value.join('\n');
    return value instanceof Date ? F.isoDate(value) : String(value);
  }

  /** What was typed as a value of the entry's type: { value }, or { error }. */
  function propertyValue(entry, text) {
    if (entry.Type === 'Array') return { value: text === '' ? [] : text.split('\n') };
    if (PROPERTY_NUMBERS.test(entry.Type)) {
      var number = F.parseNumber(text);
      return typeof number === 'number' && isFinite(number) ? { value: number } : { error: 'Enter a number.' };
    }
    if (entry.Type === 'Date') {
      if (text.trim() === '') return { value: null };
      var date = F.parseDate(text);
      return date ? { value: date } : { error: 'Enter a date.' };
    }
    // Where any type is allowed, what looks like a number is one.
    if (entry.Type !== 'String' && /^-?[0-9]+(\.[0-9]+)?$/.test(text.trim())) return { value: Number(text) };
    return { value: text };
  }

  var propertyLines = 0;

  /** One line of the list. It stays the same while its entry changes, so that the cursor stays where it is. */
  class PropertyLine {
    constructor(list, kind) {
      var self = this;
      var view = list.view;
      this.list = list;
      this.kind = kind;
      this.entry = null;
      this.isEdited = false;
      this.node = view.make('div', 'bs-property');
      this.label = this.node.appendChild(view.make('label', 'bs-property-name'));
      var cell = this.node.appendChild(view.make('div', 'bs-property-value'));
      this.input = cell.appendChild(this.makeInput(kind));
      this.input.id = 'bs-property-' + (++propertyLines);
      this.label.htmlFor = this.input.id;
      this.back = cell.appendChild(view.make('button', 'bs-property-reset'));
      this.back.type = 'button';
      this.back.textContent = '\u21BA';
      this.back.tabIndex = -1;
      this.back.addEventListener('click', function () { list.act(function (listing) { return listing.reset(self.entry.Name); }); });
      this.error = cell.appendChild(view.make('div', 'bs-property-error'));
      this.error.id = this.input.id + '-error';
      this.input.setAttribute('aria-describedby', this.error.id);
      this.node.addEventListener('focusin', function () { list.choose(self.entry.Name); });
      this.node.addEventListener('pointerdown', function () { list.choose(self.entry.Name); });
    }

    makeInput(kind) {
      var self = this;
      var view = this.list.view;
      var input;
      if (kind === 'fixed') {
        input = view.make('button', 'bs-property-text');
        input.type = 'button';
        input.addEventListener('click', function () { view.raise(self.list.control, 'PropertyOpened', [self.entry.Name]); });
        return input;
      }
      if (kind === 'choice') {
        input = view.make('select');
        input.addEventListener('change', function () { self.commit(); });
        return input;
      }
      if (kind === 'check') {
        input = view.make('input');
        input.type = 'checkbox';
        input.addEventListener('change', function () { self.commit(); });
        return input;
      }
      input = view.make(kind === 'lines' ? 'textarea' : 'input');
      if (kind === 'lines') input.rows = 1;
      else input.type = 'text';
      input.spellcheck = false;
      input.addEventListener('input', function () {
        self.isEdited = true;
        self.fit();
      });
      input.addEventListener('blur', function () {
        if (self.isEdited) self.commit();
      });
      input.addEventListener('keydown', function (event) {
        if (event.isComposing) return;
        // In a text of several lines Enter begins a new one; Ctrl+Enter takes it.
        if (event.key === 'Enter' && (kind === 'line' || event.ctrlKey)) {
          event.preventDefault();
          if (self.isEdited) self.commit();
          input.select();
        } else if (event.key === 'Escape' && self.isEdited) {
          event.stopPropagation();
          self.isEdited = false;
          self.show(self.entry);
        }
      });
      return input;
    }

    /** What the editor holds now, as a value: { value }, or { error }. */
    typed() {
      var entry = this.entry;
      if (this.kind === 'check') return { value: this.input.checked };
      if (this.kind === 'choice') return { value: entry.Choices[this.input.selectedIndex - (entry.IsMixed ? 1 : 0)] };
      return propertyValue(entry, this.input.value);
    }

    commit() {
      var entry = this.entry;
      var found = this.typed();
      if (found.error) {
        this.tellError(found.error);
        return;
      }
      this.isEdited = false;
      if (!entry.IsMixed && F.deepEqual(found.value, entry.Value)) {
        this.show(entry);
        return;
      }
      this.list.act(function (listing) { return listing.change(entry.Name, found.value); });
    }

    tellError(text) {
      this.error.textContent = text;
      this.node.classList.toggle('bs-property-wrong', !!text);
      this.input.setAttribute('aria-invalid', String(!!text));
    }

    /** As many rows as the text has, up to six. */
    fit() {
      if (this.kind === 'lines') this.input.rows = Math.min(6, this.input.value.split('\n').length);
    }

    show(entry) {
      this.entry = entry;
      this.label.textContent = entry.Name;
      this.label.title = entry.Description || '';
      this.node.setAttribute('data-property', entry.Name);
      this.node.classList.toggle('bs-property-set', !!entry.IsSet);
      var usable = this.list.isUsable();
      this.input.disabled = !usable;
      this.back.hidden = !entry.IsSet || !entry.CanReset || !usable;
      this.back.title = 'Set ' + entry.Name + ' back to its usual value';
      this.back.setAttribute('aria-label', this.back.title);
      if (this.isEdited) return;                 // what is being typed stays
      this.tellError(entry.Error || '');
      if (this.kind === 'fixed') {
        this.input.textContent = entry.Text || propertyText(entry);
        this.input.title = entry.Text || '';
      } else if (this.kind === 'check') {
        this.input.checked = !entry.IsMixed && !!entry.Value;
        this.input.indeterminate = !!entry.IsMixed;
      } else if (this.kind === 'choice') {
        var document = this.list.view.document;
        var choices = (entry.IsMixed ? [''] : []).concat(entry.Choices);
        this.input.replaceChildren.apply(this.input, choices.map(function (choice) {
          var option = document.createElement('option');
          option.textContent = String(choice);
          return option;
        }));
        var wanted = String(entry.Value).toLowerCase();
        this.input.selectedIndex = entry.IsMixed ? 0 : entry.Choices.findIndex(function (choice) { return String(choice).toLowerCase() === wanted; });
      } else {
        this.input.value = propertyText(entry);
        this.input.placeholder = entry.IsMixed ? 'several values' : '';
        this.fit();
      }
    }
  }

  /** One line of the list for a method that is meant to be called from outside: its name, and the button that calls it. */
  class MethodLine {
    constructor(list) {
      var self = this;
      var view = list.view;
      this.list = list;
      this.entry = null;
      this.node = view.make('div', 'bs-property bs-method');
      this.label = this.node.appendChild(view.make('span', 'bs-property-name'));
      var cell = this.node.appendChild(view.make('div', 'bs-property-value'));
      this.button = cell.appendChild(view.make('button', 'bs-method-call'));
      this.button.type = 'button';
      this.button.textContent = '...';
      this.button.addEventListener('click', function () { list.act(function (listing) { return listing.call(self.entry.Name); }); });
      this.error = cell.appendChild(view.make('div', 'bs-property-error'));
      this.node.addEventListener('focusin', function () { list.choose(self.entry.Name); });
      this.node.addEventListener('pointerdown', function () { list.choose(self.entry.Name); });
    }

    show(entry) {
      this.entry = entry;
      this.label.textContent = entry.Name;
      this.label.title = entry.Description || '';
      this.node.setAttribute('data-method', entry.Name);
      // While it runs it cannot be called again.
      this.button.disabled = !this.list.isUsable() || !!entry.IsRunning;
      this.button.title = 'Call ' + entry.Name;
      this.button.setAttribute('aria-label', this.button.title);
      this.error.textContent = entry.Error || '';
      this.node.classList.toggle('bs-property-wrong', !!entry.Error);
    }
  }

  /** The list of a property grid on screen: its lines under the headings of their groups, its methods under theirs, and what the chosen one is for. */
  class PropertyList {
    constructor(control, view, element) {
      this.control = control;
      this.view = view;
      this.lines = new Map();       // name -> PropertyLine
      this.methods = new Map();     // name -> MethodLine
      this.order = '';
      this.chosen = '';
      this.body = element.appendChild(view.make('div', 'bs-properties-list'));
      this.about = element.appendChild(view.make('div', 'bs-properties-about'));
    }

    /** Does what the user wants with the listing; what goes wrong is reported. */
    act(action) {
      var control = this.control;
      var registry = this.view.registry;
      if (!this.isUsable()) return;
      try {
        action(control._listing).catch(function (error) { registry.report(error, 'in ' + control.Name); });
      } catch (error) {
        registry.report(error, 'in ' + control.Name);
      }
    }

    isUsable() {
      return !this.view.design && this.view.enabled(this.control);
    }

    choose(name) {
      this.chosen = name;
      this.tell();
    }

    tell() {
      var line = this.lines.get(this.chosen) || this.methods.get(this.chosen);
      var view = this.view;
      this.about.replaceChildren();
      this.lines.forEach(function (other) { other.node.classList.toggle('bs-property-chosen', other === line); });
      this.methods.forEach(function (other) { other.node.classList.toggle('bs-property-chosen', other === line); });
      if (!line) return;
      var name = this.about.appendChild(view.make('strong'));
      name.textContent = line.entry.Name;
      if (line.entry.Type) this.about.appendChild(view.document.createTextNode(' ' + line.entry.Type));
      if (line.entry.Description) this.about.appendChild(view.make('div')).textContent = line.entry.Description;
    }

    entries() {
      try {
        return this.control._listing.entries();
      } catch (error) {
        this.view.registry.report(error, 'in ' + this.control.Name);
        return [];
      }
    }

    methodEntries() {
      try {
        return this.control._listing.methods();
      } catch (error) {
        this.view.registry.report(error, 'in ' + this.control.Name);
        return [];
      }
    }

    show() {
      var self = this;
      var view = this.view;
      var groups = new Map();
      this.entries().forEach(function (entry) {
        var group = entry.Group || '';
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(entry);
      });
      var order = [];
      var lines = new Map();
      var nodes = [];
      groups.forEach(function (some, group) {
        order.push('#' + group);
        if (group) {
          var heading = view.make('div', 'bs-properties-group');
          heading.textContent = group;
          nodes.push(heading);
        }
        some.forEach(function (entry) {
          var kind = propertyKind(entry);
          var line = self.lines.get(entry.Name);
          if (!line || line.kind !== kind) line = new PropertyLine(self, kind);
          lines.set(entry.Name, line);
          line.show(entry);
          nodes.push(line.node);
          order.push(entry.Name + ' ' + kind);
        });
      });
      // Under the properties, the methods that are meant to be called from outside.
      var methods = new Map();
      var callable = this.methodEntries();
      if (callable.length) {
        var title = view.make('div', 'bs-properties-group');
        title.textContent = 'Methods';
        nodes.push(title);
        order.push('#Methods');
      }
      callable.forEach(function (entry) {
        var line = self.methods.get(entry.Name) || new MethodLine(self);
        methods.set(entry.Name, line);
        line.show(entry);
        nodes.push(line.node);
        order.push(entry.Name + ' method');
      });
      this.methods = methods;
      if (!nodes.length) {
        var none = view.make('div', 'bs-properties-none');
        none.textContent = 'No properties';
        nodes.push(none);
      }
      this.lines = lines;
      var picture = order.join('\n');
      // Only a list of other lines is put in place anew: it would take the cursor away.
      if (picture !== this.order || !this.body.firstChild) this.body.replaceChildren.apply(this.body, nodes);
      this.order = picture;
      this.tell();
    }
  }

  function drawPropertyGrid(control, view) {
    var element = view.make('div', 'bs-properties');
    var list = new PropertyList(control, view, element);
    view._offs.push(view.registry.on('change', function (changed, property) {
      // Refresh reads again what only the script can say.
      var isRefresh = changed === control && (property === null || property === undefined);
      if (isRefresh) control._listing.read().catch(function (error) { view.registry.report(error, 'in ' + control.Name); });
      // A control that is the target says when it changes, and the list follows.
      if (changed === control.Target && view.elementOf(control)) list.show();
    }));
    return {
      element: element,
      update: function () {
        // In a Layout the cell says how high it is; elsewhere its lines do, unless Height says it.
        var inLayout = control._container && control._container._type.place;
        if (!inLayout) element.style.height = size(control.Height);
        list.show();
      }
    };
  }

  /* ---- Which type is drawn how ------------------------------------------------------ */

  /** Says how a control type is drawn; a later word for a type replaces the earlier one. */
  function define(typeName, drawer) {
    if (typeof drawer !== 'function') F.fail('E_ARGUMENT', 'drawers.define("' + typeName + '"): the drawer must be a function (control, view).');
    drawers.set(typeName, drawer);
  }

  define('FormPage', drawForm);
  define('Panel', drawPanel);
  define('Row', drawRow);
  define('Column', drawColumn);
  define('Composite', drawComposite);
  define('Layout', drawLayout);
  define('Tabs', drawTabs);
  define('Tab', drawTab);
  define('SplitPane', drawSplitPane);
  define('Label', drawLabel);
  define('TextBox', drawTextBox);
  define('NumberBox', drawNumberBox);
  define('DateBox', drawDateBox);
  define('Button', drawButton);
  define('CheckBox', drawCheckBox);
  define('ComboBox', drawComboBox);
  define('ListBox', drawListBox);
  define('Tree', drawTree);
  define('Alert', drawAlert);
  define('PropertyGrid', drawPropertyGrid);
  define('Grid', drawGrid);

  F.View = View;
  F.drawers = { define: define, has: function (typeName) { return drawers.has(typeName); } };
  /** Draws a form in a place, an element of a page; { design: true } draws it for a designer. Returns the view. */
  F.draw = function (form, place, options) {
    return new View(form, place, options);
  };
  /** The stylesheet of the forms, a file beside this one, which the page links. */
  F.STYLESHEET = 'forms.css';
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
/*
 * BasicScript forms: a forms runtime, which gives a Runtime its forms.
 *
 * A program that wants forms makes a forms runtime, and has it make the Runtime:
 *
 *   var forms = BasicScript.forms.create();
 *   var runtime = forms.runtime({ maxSteps: 1000000 });      // the options of BasicScript.Runtime
 *
 * The Runtime then knows what a Page and a Control block stand on, and makes their controls
 * from the default palette (forms/palette.js). A forms runtime serves one Runtime; a
 * program that makes a new Runtime makes a new forms runtime for it.
 *
 * Whoever runs the program gives the forms runtime one thing, a place for each form:
 *
 *   var forms = BasicScript.forms.create({
 *     place: function (form) { return document.getElementById('forms'); }    // an element of a page
 *   });
 *
 * Show then draws the form in its place (forms/view.js) and Close takes it away. With no
 * place given, or where the function gives none, a form works as far as its code goes.
 *
 * Whoever gives the places may ask to be told of the forms that come and go:
 *
 *   shown:  function (form, isModal) { ... }     after each Show: the form opened, or is to come to the front
 *   closed: function (form) { ... }              the form was closed, and has left its place
 *
 * While a form is shown modal, the other forms that are drawn cannot be used.
 *
 * The Runtime that forms.runtime(options) makes says which forms runtime it has: runtime.forms.
 *
 *   forms.hold(isHeld)          true: no form that is drawn can be used, as while a debugger holds the
 *                               program; false: they can again
 *   forms.controls              the ControlRegistry: its control types, and the events of its controls
 *   forms.known()               the control types as plain data, for an editor
 *   forms.viewOf(form)          the view of a form that is on screen, else undefined
 *   forms.adopted(control)      for a control that a Control block of a script stands behind:
 *                               a promise of its script object, else undefined
 *
 * A form is made by the script (New Home), or by the program:
 *
 *   var home = runtime.hostObjectOf(await runtime.create('Home', []));    // the form, a control
 *   home.btnSave.fire('Click');
 *
 * The engine is not changed by any of this: a forms runtime uses what every host can use,
 * the options designers, resolveHostClass and resolveType.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var F = B.forms;
  var fail = F.fail;

  /** What a Page and a Control block of a script are based on. */
  var DESIGNERS = Object.freeze({ Page: 'FormPage', Control: 'Composite' });

  function lower(name) {
    return String(name).toLowerCase();
  }

  class Forms {
    constructor(options) {
      var given = options || {};
      if (given.place !== undefined && typeof given.place !== 'function') {
        fail('E_ARGUMENT', 'create: "place" must be a function (form) that gives an element of a page.');
      }
      ['shown', 'closed'].forEach(function (name) {
        if (given[name] !== undefined && typeof given[name] !== 'function') fail('E_ARGUMENT', 'create: "' + name + '" must be a function.');
      });
      this.controls = new F.ControlRegistry();
      this.controls.interfaces.define(F.PAGE);
      this.controls.defineAll(F.palette, 'palette');
      this._runtime = null;
      this._place = given.place || null;
      this._views = new Map();           // form -> its view, while it is on screen
      this._modal = [];                  // the forms shown modal that are open, the one in front last
      this._held = false;                // whether every form is held: see hold
      this._adoptions = new WeakMap();   // control -> promise of its script object, for controls backed by a Control block
      this._creatingFromScript = 0;
      this._tried = new Set();           // names of Control blocks already looked for
      var self = this;
      this.controls.resolve = function (name) { return self._controlBlock(name); };
      this.controls.beforeShow = function (form) { self._refuseEarlyShow(form); };
      // What controls ask of the language: a Table works out its formulas and shows its numbers by these.
      this._formulas = 0;
      this.controls.formula = function (names, expression) { return self._formula(names, expression); };
      this.controls.format = function (value, pattern) {
        return B.builtins.functions.get('format').fn([B.host.fromHost(value), String(pattern)]);
      };
      // A PropertyGrid lists and changes the members of an object of the script by the program's Runtime.
      this.controls.runtime = function () { return self._runtime; };
      this.controls.on('show', function (form, isModal) {
        self._draw(form);
        if (isModal && self._modal.indexOf(form) < 0) self._modal.push(form);
        self._hold();
        if (given.shown) given.shown(form, isModal === true);
      });
      this.controls.on('close', function (form) {
        self._undraw(form);
        var at = self._modal.indexOf(form);
        if (at >= 0) self._modal.splice(at, 1);
        self._hold();
        if (given.closed) given.closed(form);
      });
    }

    /**
     * Makes the Runtime this forms runtime serves. "options" are those of BasicScript.Runtime.
     * What the program gives for designers, resolveHostClass and resolveType still counts:
     * its designers come before these, and its two functions are asked for what is not a control.
     */
    runtime(options) {
      if (this._runtime) fail('E_FORMS', 'This forms runtime already has its Runtime. Make a forms runtime for each Runtime.');
      var self = this;
      var given = options || {};
      var own = Object.assign({}, given);
      own.designers = Object.assign({}, DESIGNERS, given.designers);
      own.resolveHostClass = function (name) {
        var found = self._hostClass(name);
        if (found) return found;
        return typeof given.resolveHostClass === 'function' ? given.resolveHostClass(name) : undefined;
      };
      own.resolveType = function (name) {
        var found = self._typeTest(name);
        if (found) return found;
        return typeof given.resolveType === 'function' ? given.resolveType(name) : undefined;
      };
      this._runtime = new B.Runtime(own);
      // So that whoever holds the Runtime can tell that it has forms, and reach them.
      this._runtime.forms = this;
      return this._runtime;
    }

    /**
     * An expression over named values, compiled once into a function of the program and then
     * run for many rows in one call: run(lists, count), with a list of values for each name,
     * gives a promise of [{ value } or { error }] for each row. An error in one row is that
     * row's result and does not stop the others.
     */
    _formula(names, expression) {
      var runtime = this._runtime;
      if (!runtime) fail('E_FORMS', 'A formula is worked out by the Runtime of the program, and this forms runtime has not made one yet.');
      if (/[\r\n]/.test(expression)) fail('E_VALUE', 'A formula must be one line.');
      var id = 'BsFormula' + (++this._formulas);
      var lists = names.map(function (name, i) { return 'bsList' + i; });
      var source = [
        'Option Explicit',
        'Private Function ' + id + 'Row(' + names.map(function (name) { return 'ByVal ' + name; }).join(', ') + ')',
        'On Error GoTo BsFailed',
        id + 'Row = (' + expression + ')',
        'Exit Function',
        'BsFailed:',
        id + 'Row = Array(Err.Description)',            // an array is never a cell's value, so it can stand for a failure
        'End Function',
        'Public Function ' + id + '(' + lists.map(function (name) { return 'ByVal ' + name + ', '; }).join('') + 'ByVal bsCount)',
        'Dim bsRow As Long',
        'Dim bsResult()',
        'ReDim bsResult(bsCount - 1)',
        'For bsRow = 0 To bsCount - 1',
        'bsResult(bsRow) = ' + id + 'Row(' + lists.map(function (name) { return name + '(bsRow)'; }).join(', ') + ')',
        'Next',
        id + ' = bsResult',
        'End Function'
      ].join('\n');
      try {
        runtime.load(B.compile(source, { name: 'Formula' }));
        runtime.link();
      } catch (error) {
        var first = error.errors && error.errors[0] ? error.errors[0] : error;
        fail('E_VALUE', 'The formula "' + expression + '" cannot be used: ' + String(first.message));
      }
      function run(values, count) {
        if (!count) return Promise.resolve([]);
        return runtime.call(id, values.concat([count])).then(function (results) {
          return results.map(function (value) {
            if (Array.isArray(value)) return { error: value.length === 1 ? String(value[0]) : 'The formula gives a list, not a value.' };
            if (value !== null && typeof value === 'object' && !(value instanceof Date)) return { error: 'The formula gives an object, not a value.' };
            return { value: value === null ? undefined : value };
          });
        });
      }
      /** Whether it calls procedures of the program, which may in turn look at the control the formula belongs to. */
      var words = expression.replace(/"[^"]*"/g, '').match(/[A-Za-z][A-Za-z0-9_]*/g) || [];
      run.callsScripts = words.some(function (name) { return runtime.has(name); });
      return run;
    }

    /** For a control that a Control block stands behind: a promise of its script object. Undefined for any other. */
    adopted(control) {
      return this._adoptions.get(control);
    }

    /** The view of a form that is on screen in the place it was given. Undefined for any other. */
    viewOf(form) {
      return this._views.get(form);
    }

    /**
     * A form of a script is refused while its Sub New still runs: its event procedures are joined
     * to it only after that, so Page_Load would not hear the Load that Show raises.
     */
    _refuseEarlyShow(form) {
      var runtime = this._runtime;
      if (!runtime) return;
      var instance = runtime.scriptObjectOf(form);
      // The engine marks an instance 2 once its outermost Sub New has returned.
      if (!instance || instance.state === 2) return;
      fail('E_SHOW', F.text(form.Name) + ' cannot be shown from its own Sub New: its event procedures are joined only once it is made, so Page_Load would not run. Show the form from outside, after New.');
    }

    /** A form was shown: it is drawn in its place, if it has one and is not there already. */
    _draw(form) {
      if (!this._place || this._views.has(form)) return;
      var place = this._place(form);
      if (!place) return;
      this._views.set(form, F.draw(form, place));
    }

    /** A form was closed: it leaves its place. */
    _undraw(form) {
      var view = this._views.get(form);
      if (!view) return;
      this._views.delete(form);
      view.remove();
    }

    /** Holds every form that is drawn, so that none takes a click or a key, or lets them go on. */
    hold(isHeld) {
      this._held = isHeld === true;
      this._hold();
    }

    /** While a form is shown modal, only the one in front can be used: the others that are drawn are held. And all are, while hold says so. */
    _hold() {
      var front = this._modal.length ? this._modal[this._modal.length - 1] : null;
      var all = this._held;
      this._views.forEach(function (view, form) {
        var behind = front !== null && form !== front;
        view.element.inert = all || behind;
      });
    }

    /** "Dim b As Button", "Dim c As Container": any control type, or interface of controls. */
    _typeTest(name) {
      var controls = this.controls;
      var type = controls.type(name);
      if (type) return function (value) { return value instanceof type.class; };
      if (!controls.interfaces.has(name)) return undefined;
      return function (value) {
        return value instanceof F.Control && controls.interfaces.isA(value.Type, name);
      };
    }

    /** A control type as a class scripts can inherit from: Page blocks, Control blocks, "Class X : Inherits FormPage". */
    _hostClass(name) {
      var self = this;
      var controls = this.controls;
      var type = controls.type(name);
      if (!type) return undefined;
      var isPage = controls.interfaces.isA(type.name, 'Page');
      return {
        selfName: isPage ? 'Page' : 'Control',
        events: type.events.names(),
        members: controls.interfaces.members(type.name).filter(function (m) { return m.kind !== 'event'; }).map(function (m) { return m.name; }),
        create: function (className) {
          // A Control block has a control type of its own; a Page block is a form of its base type.
          var ownType = self._controlBlock(className) || controls.type(className);
          self._creatingFromScript++;
          try {
            return controls.create(ownType ? ownType.name : type.name, className);
          } finally {
            self._creatingFromScript--;
          }
        },
        addChild: function (parent, typeName, childName) {
          if (typeof parent.Add !== 'function') {
            fail('E_NOT_CONTAINER', F.text(parent.Type) + ' "' + F.text(parent.Name) + '" cannot hold other controls, so "' + childName + '" cannot be placed in it.');
          }
          var child = parent.Add(typeName, childName);
          // A child that is itself backed by a Control block is usable once its script object exists.
          return self._adoptions.has(child) ? self._adoptions.get(child).then(function () { return child; }) : child;
        }
      };
    }

    /**
     * The control type of a Control block of that name, defined the first time it is asked
     * for; nothing if the scripts have no such block. A Control block becomes a control
     * type, so that any form can hold one: Add("AddressBox", "addrHome").
     */
    _controlBlock(name) {
      var key = lower(name);
      var runtime = this._runtime;
      if (!runtime) return undefined;
      if (this._tried.has(key)) return undefined;
      var all = runtime.designerClasses();
      var item = all.find(function (other) { return other.kind === 'Control' && lower(other.name) === key; });
      if (!item) return undefined;
      this._tried.add(key);
      return this._defineControlType(item, all);
    }

    /** The control type a Page or Control block ultimately builds on, following script base classes. */
    _hostBaseOf(item, all) {
      var seen = {};
      var current = item;
      while (current && !this.controls.type(current.base)) {
        if (seen[lower(current.name)]) return null;
        seen[lower(current.name)] = true;
        var baseName = lower(current.base);
        current = all.find(function (other) { return lower(other.name) === baseName; });
      }
      return current ? this.controls.type(current.base) : null;
    }

    _defineControlType(item, all) {
      var self = this;
      var runtime = this._runtime;
      var base = this._hostBaseOf(item, all);
      if (!base) fail('E_SCRIPT', 'Control "' + item.name + '" must be based on a control type (its base "' + item.base + '" is not one).');
      return this.controls.define({
        name: item.name,
        extends: base.name,
        scope: true,
        description: 'Defined in script.',
        init: function (control) {
          if (self._creatingFromScript) return; // the script is creating it and already has the object
          var adoption = runtime.adopt(item.name, control);
          self._adoptions.set(control, adoption);
          adoption.catch(function (error) {
            if (!self.controls.inDesignTime) self.controls.report(error, 'creating ' + item.name + ' "' + control.Name + '"');
          });
        }
      }, 'script');
    }

    /**
     * The control types as plain data for an editor, in the form BasicScript.Project takes
     * as its world (the Studio's lang/assist.js says what each part is):
     * { designers, types, globals }. There are no globals: a forms runtime hands scripts none.
     */
    known() {
      var controls = this.controls;
      var interfaces = controls.interfaces;
      var types = [];

      function described(m, extra) {
        var known = { name: m.name, kind: m.kind, type: (m.kind === 'method' ? m.returns : m.type) || '', description: m.description };
        if (m.params) known.params = m.params;
        if (m.readOnly) known.readOnly = true;
        return Object.assign(known, extra);
      }

      controls.types().forEach(function (type) {
        var about = controls.describe(type.name);
        var isPage = interfaces.isA(type.name, 'Page');
        var properties = new F.NameMap();
        about.properties.forEach(function (p) {
          properties.set(p.name, Object.assign({ type: p.type, group: p.group, default: p.default }, p.description ? { description: p.description } : null, p.editor ? { editor: p.editor } : null, p.choices ? { choices: p.choices } : null));
        });
        types.push({
          name: type.name, base: type.base, kind: 'control', description: about.description,
          // The controls on it are members of it.
          open: isPage || type.scope, isPage: isPage,
          container: type.container, contains: about.contains, placedIn: about.placedIn, atMost: about.atMost,
          places: about.places, measures: about.measures,
          group: about.group, icon: about.icon, prefix: about.prefix, defaultEvent: about.defaultEvent, defaultProperty: about.defaultProperty,
          members: interfaces.members(type.name).map(function (m) {
            return described(m, m.kind === 'property' && properties.get(m.name));
          })
        });
      });
      interfaces.names().forEach(function (name) {
        if (controls.type(name)) return;
        var definition = interfaces.get(name);
        types.push({
          name: name, base: definition.extends, kind: 'interface', description: definition.description, open: true,
          isPage: false, container: false, contains: null, placedIn: null,
          members: interfaces.members(name).map(function (m) { return described(m); })
        });
      });
      return JSON.parse(JSON.stringify({ designers: DESIGNERS, types: types, globals: [] }));
    }
  }

  F.DESIGNERS = DESIGNERS;
  F.Forms = Forms;
  /** Makes a forms runtime. "options" may give "place", a function (form) that gives the element of a page a form is drawn in, and "shown" and "closed". */
  F.create = function (options) {
    return new Forms(options);
  };
  /** The files of the forms runtime, in load order, for a program that serves them to a browser; forms.js at the root adds FOLDER. */
  F.FILES = ['model.js', 'palette.js', 'grid.js', 'view.js', 'forms.js'];
})(typeof globalThis !== 'undefined' ? globalThis : this);
