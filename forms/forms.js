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
