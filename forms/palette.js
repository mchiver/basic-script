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
