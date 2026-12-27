/*
 * BasicScript forms: the grid, a control type of the default palette.
 *
 *   Grid    cells by row and column number, holding whatever is put in them
 *
 * This file is what a grid holds and everything that can be done to it. It knows nothing of
 * the screen, so it works and is tested without one; forms/view.js draws it and turns keys,
 * mouse and clipboard into calls on it.
 *
 * In Content a "record" is one row: { cells, marks }, each by the column's slot (a number
 * that never changes). A "pos" is a position on screen, from 0; a row number, as scripts
 * see it, counts from 1. A mark says what is wrong with a cell: { text, problem, note }.
 *
 *   BasicScript.forms.Indexed    something a script reads and assigns by place: grid.Cells(row, column)
 *   BasicScript.forms.Content    what a grid holds
 *
 * This is the first half of WebStarter's plugins/page.grid.js, with the names, properties,
 * methods and events of its Grid as they are there.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var F = B.forms;
  var fail = F.fail;

  var UNDO_LIMIT = 200;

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

  /** What the user typed as { value }. */
  function fromText(column, text) {
    if (text.trim() === '') return { value: undefined };
    return { value: guess(text) };
  }

  /** A cell of Value or the clipboard. Quotes say that it is text, whatever it looks like. */
  function fromField(column, cell) {
    return cell.quoted ? { value: cell.text || undefined } : fromText(column, cell.text);
  }

  /** What a script assigned, as { value }. */
  function fromScript(column, value, where) {
    if (value === null || value === undefined || value === '') return { value: undefined };
    if (typeof value === 'object' && !(value instanceof Date)) fail('E_VALUE', where + ' cannot hold ' + F.describeValue(value) + '.');
    if (typeof value === 'function') fail('E_VALUE', where + ' cannot hold a procedure.');
    return { value: value };
  }

  /** What is wrong with a value by the rules of its column, or "". A column of a Grid has no rules. */
  function problemOf() {
    return '';
  }

  /* ---- Content ---------------------------------------------------------------------- */

  class Content {
    constructor(control) {
      this.control = control;
      this.rows = [];
      this.at = { pos: 0, col: 0 };     // the current cell; col counts the visible columns
      this.anchor = { pos: 0, col: 0 }; // the other corner of the selected range
      this.reveal = false;              // the current cell should be scrolled into view
      this.own = [];                    // the columns
      this.done = [];
      this.undone = [];
      this.text = null;                 // Value, until something changes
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

    /** Something changed. */
    changed() {
      this.text = null;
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
      return this.own;
    }

    visible() {
      return this.columns().filter(function (column) { return column.Visible; });
    }

    /** A column given by its number. */
    column(name) {
      var columns = this.columns();
      var isNumber = typeof name === 'number' || (typeof name === 'string' && /^\s*[0-9]+\s*$/.test(name));
      var found = isNumber ? columns[Number(name) - 1] : undefined;
      if (!found) this.fail('there is no column ' + F.describeValue(name) + '. It has ' + columns.length + '.');
      return found;
    }

    setColumnCount(count) {
      if (count < 0 || count > 1000) this.fail('ColumnCount must be from 0 to 1000.');
      while (this.own.length < count) {
        this.own.push({ Name: this.own.length + 1, _slot: this.own.length, Caption: '', Width: 0, Visible: true, Locked: false });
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

    /** The texts above the columns, from the property Headings. */
    headings() {
      var texts = String(this.control._values.Headings || '').split(',');
      this.own.forEach(function (column, i) { column.Caption = (texts[i] || '').trim(); });
    }

    canEdit(column) {
      return !this.control.Locked && !column.Locked;
    }

    /* ---- rows ---- */

    newRecord() {
      return { cells: [], marks: {} };
    }

    /** The records in the order on screen. */
    shown() {
      return this.rows;
    }

    /** How many lines there are on screen. */
    lines() {
      return this.shown().length;
    }

    record(row) {
      var record = this.rows[Number(row) - 1];
      if (!record) this.fail('there is no row ' + F.describeValue(row) + '; it has ' + this.rows.length + '.');
      return record;
    }

    /** The row number of what is at a position on screen. */
    numberAt(pos) {
      return Math.min(pos, this.rows.length) + 1;
    }

    setRowCount(count) {
      if (count < 0 || count > 1000000) this.fail('RowCount must be from 0 to 1000000.');
      if (count < this.rows.length) {
        this.rows.length = count;
        this.forget();
      } else {
        while (this.rows.length < count) this.rows.push(this.newRecord());
      }
      this.changed();
      this.clamp();
    }

    /** Empties it. */
    clear() {
      var self = this;
      this.rows = this.rows.map(function () { return self.newRecord(); });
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
      return this.control.Name + ', column ' + column.Name + ',';
    }

    /**
     * A cell is a value and, if something is wrong with it, a mark: { text, problem, note }.
     * "text" is what was typed when that is no value the column takes, "problem" what the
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
      var mark = record.marks[column._slot];
      return mark ? mark.problem || mark.note : '';
    }

    /** What the cell holds as text, its value written by "write". */
    textOf(record, column, write) {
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
      if (typeof value === 'number') return String(Number(value.toPrecision(15)));     // 0.3, not 0.30000000000000004
      return value instanceof Date ? F.dateText(value) : plain(value);
    }

    /* ---- what scripts do with cells ---- */

    /** The record and the column of Cells(row, column). */
    place(places, member) {
      if (places.length !== 2) this.fail(member + ' needs a row and a column, as in ' + member + '(1, 1).');
      return { record: this.record(places[0]), column: this.column(places[1]) };
    }

    getCell(row, name, count) {
      var place = this.place([row, name].slice(0, count), 'Cells');
      return place.record.cells[place.column._slot];
    }

    setCell(places, value) {
      var place = this.place(places, 'Cells');
      this.put(place.record, place.column, fromScript(place.column, value, this.placeName(place.column)));
      this.changed();
    }

    getError(row, name, count) {
      var place = this.place([row, name].slice(0, count), 'CellErrors');
      return this.errorOf(place.record, place.column);
    }

    setError(places, value) {
      var place = this.place(places, 'CellErrors');
      var slot = place.column._slot;
      var mark = place.record.marks[slot] || {};
      this.mark(place.record, slot, mark.text, mark.problem || '', value === null || value === undefined ? '' : String(value));
      this.changed();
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
      this.select(this.shown().indexOf(this.record(row)), this.visible().indexOf(column));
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

    /** Puts typed or pasted texts in cells: [{ pos, column, text, quoted }]. Cells the user may not change are passed over. */
    enter(edits) {
      var self = this;
      var entry = { cells: [] };
      edits.forEach(function (edit) {
        if (!self.canEdit(edit.column)) return;
        var record = self.shown()[edit.pos];
        if (!record) return;
        var slot = edit.column._slot;
        if (self.editText(record, edit.column) === edit.text && !edit.quoted) return;
        var old = self.state(record, slot);
        self.put(record, edit.column, fromField(edit.column, edit));
        if (!old.mark && !record.marks[slot] && F.deepEqual(old.value, record.cells[slot])) return;   // "1.50" for 1.5
        entry.cells.push({ record: record, column: edit.column, before: old, after: self.state(record, slot) });
      });
      if (!entry.cells.length) return;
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
        this.changed();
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
        this.changed();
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
      bottom = Math.min(bottom, this.lines() - 1);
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

    /** Takes back the last thing the user did, or does it again. */
    travel(from, to, back) {
      var entry = from.pop();
      if (!entry) return;
      to.push(entry);
      var self = this;
      var here = new Set(this.rows);
      var cells = entry.cells.filter(function (cell) { return here.has(cell.record); });
      cells.forEach(function (cell) { self.restore(cell.record, cell.column._slot, back ? cell.before : cell.after); });
      if (cells.length) this.select(this.shown().indexOf(cells[0].record), Math.max(0, this.visible().indexOf(cells[0].column)));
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
      return this.columns().filter(function (column) { return column.Visible && !column.Locked; });
    }

    /** Checks all cells. Returns what to say of the first that is wrong, or "". */
    async check() {
      var full = !this.leaving;        // on leaving, a script has been asked about each changed cell already
      if (!this.asking) await this.work;
      var columns = this.checkable();
      var rows = this.rows.slice();
      var asks = full && this.control.handles('CellValidating');
      for (var i = 0; asks && i < rows.length; i++) {
        for (var c = 0; c < columns.length; c++) {
          var record = rows[i];
          await this.ask(record, this.rows[i] === record ? i + 1 : this.rows.indexOf(record) + 1, columns[c]);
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
      return 'Row ' + (this.rows.indexOf(wrong.record) + 1) + ', ' + (column.Caption || 'column ' + column.Name) + ': ' + this.errorOf(wrong.record, column);
    }

    /** The text under the grid names the first wrong cell; it follows when that one is put right. */
    refreshError() {
      var control = this.control;
      if (control.Error && control.Error === control._said) control.Error = control._said = this.sayError(this.firstMarked());
    }

    isEmpty() {
      return !this.rows.some(function (record) {
        return record.cells.some(function (value) { return value !== undefined; });
      });
    }

    /* ---- Value ---- */

    /** The whole content as text. */
    getValue() {
      var self = this;
      var columns = this.columns();
      if (this.text !== null) return this.text;
      var lines = this.rows.map(function (record) {
        return columns.map(function (column) {
          var text = self.plainText(record, column);
          // Text that looks like a number is told from a number by its quotes.
          return typeof record.cells[column._slot] === 'string' && guess(text) !== text ? quote(text) : field(text);
        }).join('\t');
      });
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
      if (width > this.columns().length) this.setColumnCount(width);
      var columns = this.columns();
      this.rows = lines.map(function (cells) {
        var record = self.newRecord();
        cells.forEach(function (cell, i) { if (columns[i]) self.put(record, columns[i], fromField(columns[i], cell)); });
        return record;
      });
      this.forget();
      this.changed();
      this.clamp();
    }
  }

  /* ---- The control type ---------------------------------------------------------------- */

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
      var content = control._content = new Content(control);
      control._ownError = function () { return content.check(); };
      control._isEmpty = function () { return content.isEmpty(); };
      control._leave = async function () {
        if (!control._edited) return true;
        content.leaving = true;
        try {
          return await control.Validate();
        } finally {
          content.leaving = false;
        }
      };
      content.setColumnCount(5);
      content.setRowCount(10);
    }
  };

  F.Indexed = Indexed;
  F.Content = Content;
  F.palette.push(Grid);
})(typeof globalThis !== 'undefined' ? globalThis : this);
