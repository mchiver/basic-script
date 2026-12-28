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
