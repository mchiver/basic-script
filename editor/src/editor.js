/*
 * One CodeMirror view, many files. Each file has a CodeMirror state (text, cursor, undo history)
 * made by createState; the view swaps them when the tab changes. What is known about BASIC comes
 * from lang/*.js through a Program (program.js); this file is the wiring: colours, completion,
 * tips, mistakes, Enter, Tab, folding, going to a definition and laying out.
 *
 * It is the editor of WebStarter's Pages.Code control (plugins/page.code.js) without WebStarter.
 */
import { EditorState, Compartment, Facet, StateEffect, StateField, Transaction, Prec, RangeSet } from '@codemirror/state';
import {
  EditorView, Decoration, ViewPlugin, keymap, gutter, GutterMarker, hoverTooltip, showTooltip, lineNumbers, drawSelection,
  highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, rectangularSelection, crosshairCursor, dropCursor
} from '@codemirror/view';
import { history, historyKeymap, defaultKeymap, indentMore, indentLess } from '@codemirror/commands';
import { syntaxHighlighting, foldService, foldGutter, foldKeymap, indentService, indentUnit, bracketMatching, indentOnInput } from '@codemirror/language';
import {
  autocompletion, acceptCompletion, startCompletion, closeCompletion, completionStatus, moveCompletionSelection, pickedCompletion,
  closeBrackets, closeBracketsKeymap, snippetCompletion, hasNextSnippetField, nextSnippetField, prevSnippetField, clearSnippet
} from '@codemirror/autocomplete';
import { json } from '@codemirror/lang-json';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { setDiagnostics, lintKeymap, lintGutter } from '@codemirror/lint';
import { classHighlighter } from '@lezer/highlight';

const B = globalThis.BasicScript;

const SOON = 400;            // ms after the last change until mistakes are looked for
const PAUSE = 1500;          // ms without typing until the line being typed is judged too
const CAPITALS = ['On leaving a line', 'Only when formatting', 'Never'];
const KIND = {               // how the list shows a kind of name: CodeMirror's words for its signs
  sub: 'function', event: 'function', instance: 'variable', parameter: 'variable', control: 'variable', global: 'namespace', member: 'constant', value: 'constant'
};
/** The words after which a list is offered without being asked for. */
const ASKING = /\b(as|new|inherits|implements|exit|end|sub)[ \t]+$/i;

export { CAPITALS };

/** The file a state holds, and whether it is BASIC. */
export const fileFacet = Facet.define({ combine: (values) => values[0] });
export const basicFacet = Facet.define({ combine: (values) => !!values[0] });
const setTip = StateEffect.define();
const setFailedLine = StateEffect.define();

/** The line a run failed on, marked until the text changes. */
const failedLine = StateField.define({
  create: () => Decoration.none,
  update(value, transaction) {
    const set = transaction.effects.find((e) => e.is(setFailedLine));
    if (set) return set.value === null ? Decoration.none : Decoration.set([Decoration.line({ class: 'cm-failedLine' }).range(set.value)]);
    return transaction.docChanged ? Decoration.none : value;
  },
  provide: (field) => EditorView.decorations.from(field)
});

/* ---- the debugger's marks ------------------------------------------------------------------------ */

const setPausedLine = StateEffect.define();      // a line number, or null
const toggleBreakpoint = StateEffect.define();   // the position of a line's start
const setBreakpointLines = StateEffect.define(); // line numbers, in place of those there are

const dot = new (class extends GutterMarker {
  toDOM() { return make('div', 'cm-breakpoint'); }
})();

/* One that may be off in the application's own runs: it runs the saved file, which differs from here on. */
const staleDot = new (class extends GutterMarker {
  toDOM() {
    const node = make('div', 'cm-breakpoint cm-breakpoint-stale');
    node.title = 'The application runs the saved file: until you save, this breakpoint may be off.';
    return node;
  }
})();

const linesAt = (doc, numbers) => RangeSet.of(Array.from(new Set(numbers)).filter((n) => n >= 1 && n <= doc.lines).sort((a, b) => a - b).map((n) => dot.range(doc.line(n).from)));

/** The breakpoints of a file, which move with the text they are on. */
const breakpointField = StateField.define({
  create: () => RangeSet.empty,
  update(value, transaction) {
    const doc = transaction.state.doc;
    let set = value.map(transaction.changes);
    // After a change a mark can be in the middle of a line, or two can have come to one.
    if (transaction.docChanged && set.size) {
      const lines = [];
      for (const cursor = set.iter(); cursor.value; cursor.next()) lines.push(doc.lineAt(cursor.from).number);
      set = linesAt(doc, lines);
    }
    for (const effect of transaction.effects) {
      if (effect.is(setBreakpointLines)) set = linesAt(doc, effect.value);
      if (effect.is(toggleBreakpoint)) {
        let found = false;
        set.between(effect.value, effect.value, (from) => { if (from === effect.value) found = true; });
        set = set.update(found ? { filter: (from) => from !== effect.value } : { add: [dot.range(effect.value)] });
      }
    }
    return set;
  }
});

function breakpointLines(state) {
  const lines = [];
  for (const cursor = state.field(breakpointField).iter(); cursor.value; cursor.next()) lines.push(state.doc.lineAt(cursor.from).number);
  return lines;
}

/** The line the program is held at. */
const pausedLine = StateField.define({
  create: () => Decoration.none,
  update(value, transaction) {
    const set = transaction.effects.find((e) => e.is(setPausedLine));
    if (!set) return value.map(transaction.changes);
    const n = set.value;
    return n && n <= transaction.state.doc.lines ? Decoration.set([Decoration.line({ class: 'cm-pausedLine' }).range(transaction.state.doc.line(n).from)]) : Decoration.none;
  },
  provide: (field) => EditorView.decorations.from(field)
});

/** staleFrom(state): the first line from which breakpoints are shown as possibly off. */
const breakpointGutter = (staleFrom) => gutter({
  class: 'cm-breakpoints',
  markers: (view) => {
    const marks = view.state.field(breakpointField);
    if (!marks.size) return marks;
    const from = staleFrom(view.state);
    if (from > view.state.doc.lines) return marks;
    const shown = [];
    for (const cursor = marks.iter(); cursor.value; cursor.next()) shown.push((view.state.doc.lineAt(cursor.from).number < from ? dot : staleDot).range(cursor.from));
    return RangeSet.of(shown);
  },
  initialSpacer: () => dot,
  domEventHandlers: {
    mousedown(view, line) {
      view.dispatch({ effects: toggleBreakpoint.of(line.from) });
      return true;
    }
  }
});

/** Blocks written whole, with places to fill in; Tab goes from one to the next. */
const snippet = (label, detail, template) => snippetCompletion(template, { label, detail, type: 'text', boost: -2 });
const STATEMENT_SNIPPETS = [
  snippet('If … Then', 'block', 'If ${condition} Then\n\t${}\nEnd If'),
  snippet('If … Else', 'block', 'If ${condition} Then\n\t${}\nElse\n\t\nEnd If'),
  snippet('For … Next', 'loop', 'For ${i} = ${first} To ${count}\n\t${}\nNext'),
  snippet('For Each … Next', 'loop', 'For Each ${item} In ${list}\n\t${}\nNext'),
  snippet('Do While … Loop', 'loop', 'Do While ${condition}\n\t${}\nLoop'),
  snippet('Select Case …', 'block', 'Select Case ${value}\n\tCase ${match}\n\t\t${}\n\tCase Else\n\t\t\nEnd Select'),
  snippet('With …', 'block', 'With ${object}\n\t${}\nEnd With'),
  snippet('On Error …', 'handler', 'On Error GoTo ${Failed}\n${}\nExit ${Sub}\n${Failed}:\n\tDebug.Print Err.Description')
];
const DECLARATION_SNIPPETS = [
  snippet('Sub …', 'procedure', 'Sub ${Name}(${})\n\t\nEnd Sub'),
  snippet('Function …', 'procedure', 'Function ${Name}(${}) As ${Variant}\n\t\nEnd Function'),
  snippet('Property Get and Let …', 'property', 'Public Property Get ${Name}() As ${Variant}\n\t${Name} = ${m}\nEnd Property\n\nPublic Property Let ${Name}(ByVal value As ${Variant})\n\t${m} = value\nEnd Property'),
  snippet('Class …', 'type', 'Class ${Name}\n\t${}\nEnd Class')
];

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** A name with its type, and what it is for. */
function explanation(title, description) {
  const node = make('div', 'bs-tip');
  node.appendChild(make('div', 'bs-tip-title', title));
  if (description) node.appendChild(make('div', 'bs-tip-about', description));
  return node;
}

function signatureTip(call) {
  const node = make('div', 'bs-tip bs-signature');
  const line = make('div', 'bs-tip-title');
  line.appendChild(document.createTextNode(call.name + '('));
  call.params.forEach((text, i) => {
    if (i) line.appendChild(document.createTextNode(', '));
    line.appendChild(i === call.active ? make('strong', '', text) : document.createTextNode(text));
  });
  line.appendChild(document.createTextNode(')' + (call.type ? ' As ' + call.type : '')));
  node.appendChild(line);
  if (call.description) node.appendChild(make('div', 'bs-tip-about', call.description));
  return node;
}

/** What is declared in a block is cheap to ask for once the program has the text. */
export function createKit(env) {
  const program = env.program;
  const synced = new WeakMap();      // doc -> the file it was last given to the program as
  const marks = {};
  const mark = (name) => marks[name] || (marks[name] = Decoration.mark({ class: name }));

  /** The program, knowing the text of this state. */
  function knowing(state) {
    const file = state.facet(fileFacet);
    if (synced.get(state.doc) !== file || !program.has(file)) {
      synced.set(state.doc, file);
      program.set(file, state.doc.toString());
    }
    return program.project;
  }

  const isBasic = (state) => state.facet(basicFacet);

  /* ---- what the view does over time ---------------------------------------------- */

  class Watch {
    constructor(view) {
      this.view = view;
      this.timers = {};
      this.moved = false;        // the arrow keys went through the list of choices
      this.typedAt = 0;
      this.typedLine = 0;
      this.touched = [];         // positions in lines that were changed and not tidied yet
      this.off = program.on((key) => { if (key === null || key === this.view.state.facet(fileFacet)) this.later('marks', SOON, () => this.mark()); });
      this.later('marks', 0, () => this.mark());
    }

    destroy() {
      Object.values(this.timers).forEach(clearTimeout);
      this.off();
    }

    later(name, ms, action) {
      clearTimeout(this.timers[name]);
      this.timers[name] = setTimeout(() => { if (this.view.dom.isConnected) action(); }, ms);
    }

    /** Underlines what is wrong. The line being typed in is left alone until there is a pause. */
    mark() {
      const view = this.view;
      const state = view.state;
      let list = [];
      if (isBasic(state)) {
        knowing(state);
        list = program.mistakes(state.facet(fileFacet));
        const line = state.doc.lineAt(state.selection.main.head).number;
        const wait = PAUSE - (Date.now() - this.typedAt);
        // A line half written can make others look wrong too, so nothing changes until it is done.
        if (wait > 0 && line === this.typedLine && list.some((m) => m.line === line)) return this.later('marks', wait, () => this.mark());
      }
      const length = state.doc.length;
      const diagnostics = list.map((m) => ({
        from: Math.min(m.from, length), to: Math.min(Math.max(m.to, m.from), length), severity: 'error', message: m.message
      }));
      view.dispatch(setDiagnostics(state, diagnostics));
      const failed = list.find((m) => m.run);
      view.dispatch({ effects: setFailedLine.of(failed ? view.state.doc.lineAt(Math.min(failed.from, length)).from : null) });
      env.onMarks(state.facet(fileFacet), list);
    }

    tidy() {
      const view = this.view;
      const touched = this.touched;
      this.touched = [];
      if (!isBasic(view.state) || view.state.readOnly || !touched.length || env.settings().capitals !== CAPITALS[0]) return;
      const doc = view.state.doc;
      const file = view.state.facet(fileFacet);
      const knows = knowing(view.state);
      const lines = Array.from(new Set(touched.map((at) => doc.lineAt(Math.min(at, doc.length)).number))).sort((a, b) => a - b);
      let changes = [];
      lines.forEach((line) => { changes = changes.concat(B.writing.tidy(knows, file, line)); });
      if (changes.length) view.dispatch({ changes: changes.sort((a, b) => a.from - b.from), userEvent: 'tidy' });
    }

    update(update) {
      const state = update.state;
      if (update.docChanged || completionStatus(state) !== 'active') this.moved = false;
      const line = state.doc.lineAt(state.selection.main.head).number;
      if (update.docChanged) {
        this.touched = this.touched.map((at) => update.changes.mapPos(at));
        update.transactions.forEach((transaction) => {
          if (!transaction.docChanged || !(transaction.isUserEvent('input') || transaction.isUserEvent('delete') || transaction.isUserEvent('move'))) return;
          this.typedAt = Date.now();
          this.typedLine = line;
          transaction.changes.iterChangedRanges((fromA, toA, from, to) => {
            for (let n = state.doc.lineAt(from).number, last = state.doc.lineAt(to).number; n <= last; n++) this.touched.push(state.doc.line(n).from);
          });
        });
      }
      if (update.docChanged) this.later('marks', SOON, () => this.mark());
      // The line the cursor is in is not finished yet.
      const isLeft = this.touched.some((at) => state.doc.lineAt(at).number !== line);
      if (isLeft && update.selectionSet && !update.view.composing) {
        this.later('tidy', 0, () => {
          const here = this.view.state.doc.lineAt(this.view.state.selection.main.head);
          const staying = this.touched.filter((at) => at >= here.from && at <= here.to);
          this.touched = this.touched.filter((at) => at < here.from || at > here.to);
          this.tidy();
          this.touched = staying;
        });
      }
    }
  }

  const watch = ViewPlugin.fromClass(Watch);
  const watching = (view) => view.plugin(watch);

  /* ---- Enter and Tab ------------------------------------------------------------------ */

  /** Enter in BASIC: the new line stands where it belongs, and a block that was opened gets its end. */
  function enter(view) {
    const state = view.state;
    const range = state.selection.main;
    if (!isBasic(state) || state.readOnly || state.selection.ranges.length > 1 || !range.empty) return false;
    const file = state.facet(fileFacet);
    const knows = knowing(state);
    const options = knows.options;
    const pad = (columns) => B.writing.margin(columns, options);
    const line = state.doc.lineAt(range.head);
    const before = state.doc.sliceString(line.from, range.head);
    let margin = /^\s*/.exec(before)[0];
    const after = state.doc.sliceString(range.head, line.to);
    const changes = [];
    if (!before.trim()) return false;

    const outline = knows.outline(file);
    const statement = outline.statements.find((s) => s.line <= line.number && line.number <= s.lastLine);
    const block = statement && outline.blocks.find((b) => b.line === statement.line && b.close !== statement.line);
    const first = statement && statement.line === line.number ? statement.tokens[0].key || '' : '';
    const isMiddle = /^(else|elseif|case)$/.test(first);
    const isEnd = first && outline.blocks.some((b) => b.close === line.number && b.line !== line.number);
    if (isMiddle || isEnd) {                // such a line stands further left than where it was begun
      const right = pad(B.writing.indent(knows, file, line.number));
      if (right !== margin) changes.push({ from: line.from, to: line.from + margin.length, insert: right });
      margin = right;
    }
    const start = block ? pad(block.indent) : margin;
    const deeper = pad(B.writing.columns(margin, options) + options.width);
    let inner = margin;
    if (/(^|\s)_\s*$/.test(before)) inner = statement && statement.line === line.number ? deeper : margin;
    else if (isMiddle) inner = deeper;
    else if (block && statement.lastLine === line.number) inner = pad(block.indent + options.width);

    const closing = after.trim() || !env.settings().writeEnd ? '' : B.writing.closing(knows, file, line.number);
    const insert = '\n' + inner;
    const from = range.head - (/\s*$/.exec(before)[0].length);
    const to = range.head + /^\s*/.exec(after)[0].length;
    changes.push({ from, to, insert: insert + (closing ? '\n' + start + closing : '') });
    const shift = changes.length > 1 ? changes[0].insert.length - (changes[0].to - changes[0].from) : 0;
    view.dispatch({ changes, selection: { anchor: from + shift + insert.length }, userEvent: 'input', scrollIntoView: true });
    return true;
  }

  /** What Tab writes where the cursor is: a tab, or spaces to the next tab stop. */
  function tabText(state, options) {
    if (options.tabs) return '\t';
    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    return ' '.repeat(options.width - B.writing.columns(line.text.slice(0, head - line.from), options) % options.width);
  }

  const layoutOf = (options) => [indentUnit.of(B.writing.unit(options)), EditorState.tabSize.of(options.width)];

  /* ---- going somewhere -------------------------------------------------------------------- */

  function show(view, from, to) {
    view.dispatch({ selection: { anchor: from, head: to === undefined ? from : to }, effects: EditorView.scrollIntoView(from, { y: 'center' }) });
    view.focus();
  }

  function goToDefinition(view, position) {
    const state = view.state;
    if (!isBasic(state)) return false;
    const found = knowing(state).definition(state.facet(fileFacet), position);
    if (!found) return false;
    if (found.file === state.facet(fileFacet)) {
      const word = state.wordAt(found.position);
      show(view, found.position, word ? word.to : undefined);
    } else {
      env.onJump(found.file, found.line, found.position);
    }
    return true;
  }

  /** Goes to an event procedure or procedure, and writes it first if it is not there yet. */
  function goToItem(view, object, item) {
    const state = view.state;
    const file = state.facet(fileFacet);
    if (item.line) {
      const line = state.doc.line(Math.min(item.line, state.doc.lines));
      return show(view, line.from + /^\s*/.exec(line.text)[0].length);
    }
    const text = B.writing.handler(knowing(state), file, object, item);
    view.dispatch({ changes: { from: text.from, insert: text.insert }, selection: { anchor: text.cursor }, userEvent: 'write', scrollIntoView: true });
    view.focus();
  }

  /** Lays out the lines the selection touches, or all of them if nothing is selected or "all". */
  function format(view, all) {
    const state = view.state;
    if (state.readOnly) return false;
    const wanted = env.settings();
    const range = state.selection.main;
    const whole = all || range.empty;
    const first = whole ? 1 : state.doc.lineAt(range.from).number;
    let last = whole ? state.doc.lines : state.doc.lineAt(range.to).number;
    // A selection of whole lines ends at the start of the next one, which is not part of it.
    if (last > first && state.doc.line(last).from === range.to) last--;
    let changes = [];
    if (isBasic(state)) {
      changes = B.writing.format(knowing(state), state.facet(fileFacet), first, last, { capitals: wanted.capitals !== CAPITALS[2], trailing: wanted.trimTrailing, spacing: wanted.spacing });
    } else if (wanted.trimTrailing) {
      for (let n = first; n <= last; n++) {
        const line = state.doc.line(n);
        const tail = /[ \t]*$/.exec(line.text)[0];
        if (tail) changes.push({ from: line.to - tail.length, to: line.to, insert: '' });
      }
    }
    if (changes.length) view.dispatch({ changes, userEvent: 'format', scrollIntoView: true });
    return true;
  }

  /* ---- the keys ------------------------------------------------------------------------------ */

  const keys = Prec.highest(keymap.of((() => {
    const isOpen = (view) => completionStatus(view.state) === 'active';
    const through = (forward, by) => (view) => {
      if (!isOpen(view)) return false;
      watching(view).moved = true;
      return moveCompletionSelection(forward, by)(view);
    };
    return [
      {
        key: 'Tab',
        run(view) {
          if (isOpen(view) && acceptCompletion(view)) return true;
          if (view.state.readOnly) return false;
          if (hasNextSnippetField(view.state)) return nextSnippetField(view);
          if (!view.state.selection.main.empty) return indentMore(view);
          view.dispatch(view.state.replaceSelection(tabText(view.state, knowing(view.state).options)), { userEvent: 'input', scrollIntoView: true });
          return true;
        },
        shift: (view) => !view.state.readOnly && (prevSnippetField(view) || indentLess(view))
      },
      {
        key: 'Enter',
        run(view) {
          if (isOpen(view) && watching(view).moved && acceptCompletion(view)) return true;
          closeCompletion(view);
          return enter(view);
        }
      },
      { key: 'ArrowDown', run: through(true) },
      { key: 'ArrowUp', run: through(false) },
      { key: 'PageDown', run: through(true, 'page') },
      { key: 'PageUp', run: through(false, 'page') },
      {
        key: 'Escape',
        run(view) {
          if (closeCompletion(view)) return true;
          if (clearSnippet(view)) return true;
          if (view.state.field(tipField).tooltip) {
            view.dispatch({ effects: setTip.of(false) });
            return true;
          }
          return false;
        }
      },
      { key: 'Ctrl-Space', run: startCompletion },
      { key: 'Shift-Alt-f', run: (view) => format(view, false) },
      { key: 'Ctrl-Shift-Space', run(view) { view.dispatch({ effects: setTip.of(true) }); return true; } },
      { key: 'F12', preventDefault: true, run(view) { goToDefinition(view, view.state.selection.main.head); return true; } }
    ];
  })()));

  /* ---- colours ----------------------------------------------------------------------------------- */

  function tokenClass(token, before) {
    if (token.type === 'string' || token.type === 'date') return 'tok-string';
    if (token.type === 'number') return 'tok-number';
    if (token.type !== 'name' || !token.keyword || B.outline.isOp(before, '.')) return '';
    return 'tok-keyword';
  }

  /** The colours of a BASIC text, for the part that is on screen. */
  function colour(view) {
    const state = view.state;
    if (!isBasic(state)) return Decoration.none;
    const outline = knowing(state).outline(state.facet(fileFacet));
    const list = [];
    const add = (from, to, name) => { if (name && to > from) list.push(mark(name).range(from, to)); };
    const openers = new Map();
    outline.blocks.forEach((block) => {
      if (block.kind !== 'child' && !block.designer) return;
      [block.line, block.close].forEach((line) => { openers.set(line, block.kind === 'child' ? block.type.toLowerCase() : block.designer.toLowerCase()); });
    });
    view.visibleRanges.forEach((range) => {
      const tokens = outline.tokens;
      let low = 0;
      for (let high = tokens.length; low < high;) {
        const middle = (low + high) >> 1;
        if (tokens[middle].end < range.from) low = middle + 1;
        else high = middle;
      }
      for (let i = low; i < tokens.length && tokens[i].start <= range.to; i++) {
        const token = tokens[i];
        if (token.type === 'eol' || token.type === 'eof') continue;
        const opens = token.type === 'name' && openers.get(token.line) === token.key && !B.outline.isOp(tokens[i - 1], '.');
        add(token.start, token.end, opens ? (token.key === 'page' || token.key === 'control' ? 'tok-keyword' : 'tok-typeName') : tokenClass(token, tokens[i - 1]));
      }
      outline.comments.forEach((comment) => {
        if (comment.end >= range.from && comment.start <= range.to) add(comment.start, comment.end, 'tok-comment');
      });
    });
    return Decoration.set(list, true);
  }

  const colours = ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = colour(view); }
    update(update) {
      if (update.docChanged || update.viewportChanged || update.startState.facet(basicFacet) !== update.state.facet(basicFacet)) this.decorations = colour(update.view);
    }
  }, { decorations: (plugin) => plugin.decorations });

  /* ---- completion --------------------------------------------------------------------------------- */

  function choices(context) {
    const state = context.state;
    if (!isBasic(state) || state.readOnly) return null;
    const file = state.facet(fileFacet);
    const found = knowing(state).complete(file, context.pos);
    if (!found) return null;
    const before = state.doc.lineAt(context.pos);
    const text = before.text.slice(0, context.pos - before.from);
    const asked = context.explicit || found.from < context.pos || /\.$/.test(text) || ASKING.test(text) || found.items[0].kind === 'value';
    if (!asked) return null;
    // Where a line begins, whole blocks are offered too.
    let blocks = [];
    if (!context.state.sliceDoc(before.from, found.from).trim() && !/\.$/.test(text)) {
      if (found.items.some((i) => i.label === 'If')) blocks = STATEMENT_SNIPPETS;
      else if (found.items.some((i) => i.label === 'Private Sub')) blocks = DECLARATION_SNIPPETS;
    }
    return {
      from: found.from,
      validFor: text.charAt(found.from - before.from) === '"' ? /^"[^"]*$/ : /^\w*$/,
      options: found.items.map((item) => ({
        label: item.label,
        type: KIND[item.kind] || item.kind,
        detail: item.detail,
        boost: item.kind === 'keyword' ? -1 : (item.kind === 'value' ? 2 : (/^(variable|parameter)$/.test(item.kind) ? 1 : 0)),
        info: item.symbol ? () => explanation(B.Project.titleOf(item.symbol), item.symbol.description) : undefined,
        apply(view, completion, from, to) {
          // The closing quote that was written by itself is taken along.
          if (/"$/.test(item.insert) && view.state.doc.sliceString(to, to + 1) === '"') to++;
          view.dispatch({
            changes: { from, to, insert: item.insert }, selection: { anchor: from + item.insert.length },
            annotations: pickedCompletion.of(completion), userEvent: 'input.complete', scrollIntoView: true
          });
        }
      })).concat(blocks)
    };
  }

  /* ---- the call being written ---------------------------------------------------------------------- */

  const tipField = StateField.define({
    create: () => ({ on: false, refused: false, tooltip: null }),
    update(value, transaction) {
      const asked = transaction.effects.find((e) => e.is(setTip));
      if (!transaction.docChanged && !transaction.selection && !asked) return value;
      const typed = transaction.docChanged && transaction.isUserEvent('input');
      const on = asked ? asked.value : value.on;
      let refused = asked ? !asked.value : value.refused;
      const state = transaction.state;
      const call = (on || typed) && isBasic(state) && state.selection.main.empty
        ? knowing(state).signature(state.facet(fileFacet), state.selection.main.head) : null;
      if (!call) return { on: false, refused: false, tooltip: null };
      // Closing the tip is meant for this call only.
      if (refused && value.call !== call.from) refused = false;
      if (refused) return { on: false, refused: true, call: call.from, tooltip: null };
      return { on: true, refused: false, call: call.from, tooltip: { pos: call.from, above: true, strictSide: true, create: () => ({ dom: signatureTip(call) }) } };
    },
    provide: (field) => showTooltip.from(field, (value) => value.tooltip)
  });

  const folds = foldService.of((state, from) => {
    if (!isBasic(state)) return null;
    const line = state.doc.lineAt(from).number;
    const block = knowing(state).outline(state.facet(fileFacet)).blocks.find((b) => b.line === line && b.close > line + 1);
    return block ? { from: state.doc.line(line).to, to: state.doc.line(block.close - 1).to } : null;
  });

  const basicLanguage = [
    indentService.of((context, position) => {
      if (context.simulatedBreak !== null || !isBasic(context.state)) return undefined;         // Enter has its own rules, see enter()
      return B.writing.indent(knowing(context.state), context.state.facet(fileFacet), context.state.doc.lineAt(position).number);
    }),
    EditorState.languageData.of((state, position) => {
      if (!isBasic(state)) return [];
      const inComment = knowing(state).outline(state.facet(fileFacet)).comments.some((c) => c.start < position && position <= c.end);
      return [{ commentTokens: { line: "'" }, closeBrackets: { brackets: inComment ? [] : ['(', '"'] } }];
    })
  ];

  const hover = hoverTooltip((view, position) => {
    if (!isBasic(view.state)) return null;
    const found = knowing(view.state).hover(view.state.facet(fileFacet), position);
    const tip = (value) => {
      if (!found && !value) return null;
      const word = found ? { from: found.from, to: found.to } : view.state.wordAt(position);
      return {
        pos: word.from, end: word.to, above: true,
        create: () => {
          const dom = found ? explanation(found.title, found.description) : make('div', 'bs-tip');
          if (value) dom.prepend(make('div', 'bs-tip-value', value.name + ' = ' + value.value));
          return { dom };
        }
      };
    };
    // While the program is held, a name also shows what it holds. A member after a dot is not looked up.
    const word = view.state.wordAt(position);
    const asked = word && view.state.sliceDoc(word.from - 1, word.from) !== '.' ? env.debugValue(view.state.sliceDoc(word.from, word.to)) : null;
    return asked ? asked.then(tip) : tip(null);
  }, { hoverTime: 350 });

  /* ---- a state ------------------------------------------------------------------------------------------ */

  const boxes = { identity: new Compartment(), language: new Compartment(), layout: new Compartment(), wrap: new Compartment() };

  const jsonFor = (file) => (/\.json$/i.test(file) ? json() : []);

  /** A state for a file. "basic" says whether help while writing is for it. */
  function createState(file, text, basic) {
    const settings = env.settings();
    return EditorState.create({
      doc: text,
      extensions: [
        boxes.identity.of([fileFacet.of(file), basicFacet.of(basic)]),
        boxes.language.of(jsonFor(file)),
        boxes.layout.of(layoutOf(layoutFrom(settings))),
        boxes.wrap.of(settings.wordWrap ? EditorView.lineWrapping : []),
        keys, watch, colours, tipField, failedLine, folds, basicLanguage, hover,
        breakpointField.init((state) => linesAt(state.doc, basic ? env.breakpoints(file) : [])), pausedLine, basic && env.debugging ? breakpointGutter(env.staleFrom) : [],
        lineNumbers(), foldGutter(), lintGutter(), highlightSpecialChars(), history(), drawSelection(), dropCursor(),
        EditorState.allowMultipleSelections.of(true), rectangularSelection(), crosshairCursor(),
        highlightActiveLine(), highlightActiveLineGutter(), highlightSelectionMatches(),
        syntaxHighlighting(classHighlighter), bracketMatching(), closeBrackets(), indentOnInput(),
        // No delay before the list takes keys: Enter chooses only after an arrow key, and a Tab that is refused would write spaces into the word.
        autocompletion({ override: [choices], defaultKeymap: false, interactionDelay: 0, maxRenderedOptions: 200 }),
        search({ top: true }),
        EditorView.contentAttributes.of({ spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'aria-label': 'Source text' }),
        EditorView.updateListener.of((update) => {
          env.onUpdate(update);          // first: the program has the new text when the marks are told of
          if (update.state.field(breakpointField) !== update.startState.field(breakpointField)) env.onBreakpoints(update.state.facet(fileFacet), breakpointLines(update.state));
        }),
        EditorView.domEventHandlers({
          mousedown(event, view) {
            if (event.button !== 0 || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return false;
            const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
            return position !== null && goToDefinition(view, position);
          },
          blur(event, view) {
            const plugin = watching(view);
            if (plugin) plugin.later('tidy', 0, () => plugin.tidy());
            return false;
          }
        }),
        keymap.of([].concat(
          closeBracketsKeymap,
          defaultKeymap.filter((key) => !/^Alt-Arrow(Left|Right)$/.test(key.key || '')),
          searchKeymap, historyKeymap, foldKeymap, lintKeymap))
      ]
    });
  }

  const layoutFrom = (s) => ({ tabs: s.indentWith === 'Tabs', width: s.indentWidth, indentCase: s.indentCase });

  /** Takes in the user's settings: layout and wrapping, for a state that was made earlier. */
  function reconfigure(settings) {
    return [boxes.layout.reconfigure(layoutOf(layoutFrom(settings))), boxes.wrap.reconfigure(settings.wordWrap ? EditorView.lineWrapping : [])];
  }

  function identify(file, basic) {
    return [boxes.identity.reconfigure([fileFacet.of(file), basicFacet.of(basic)]), boxes.language.reconfigure(jsonFor(file))];
  }

  const debugging = {
    toggle: (view) => view.dispatch({ effects: toggleBreakpoint.of(view.state.doc.lineAt(view.state.selection.main.head).from) }),
    setLines: (lines) => setBreakpointLines.of(lines),
    lines: breakpointLines,
    paused: (line) => setPausedLine.of(line)
  };

  return { createState, reconfigure, identify, knowing, format, show, goToItem, goToDefinition, layoutFrom, watching, isBasic, debugging };
}
