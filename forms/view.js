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

  F.View = View;
  F.drawers = { define: define, has: function (typeName) { return drawers.has(typeName); } };
  /** Draws a form in a place, an element of a page; { design: true } draws it for a designer. Returns the view. */
  F.draw = function (form, place, options) {
    return new View(form, place, options);
  };
  /** The stylesheet of the forms, a file beside this one, which the page links. */
  F.STYLESHEET = 'forms.css';
})(typeof globalThis !== 'undefined' ? globalThis : this);
