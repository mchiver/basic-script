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
