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
