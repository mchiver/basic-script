/*
 * The program as the editor knows it: every file of it, open or not, in one BasicScript.Project
 * (lang/assist.js), and the mistakes that only the whole program shows.
 *
 * Files are known by a key: their path, or "untitled-1.bas" while they have none.
 */
export class Program {
  constructor(B) {
    this.B = B;
    // The default palette, as the forms runtime describes it. It is known alone, and beside what a host hands over.
    this.palette = B.forms ? B.forms.create().known() : null;
    this.project = new B.Project(this.palette);
    this.found = new Map();           // key -> { text, errors } what linking found, good for as long as the text is the same
    this.listeners = new Set();
    this.failure = null;              // the error of the last run: { key, text, line, column, message }
    this.world = null;
    this.formsOff = false;            // a host is connected that has no forms: the palette is not known then
  }

  /** Whether Page and Control blocks mean anything here: always, but with a host that has no forms. */
  hasForms() {
    return this.palette !== null && !this.formsOff;
  }

  /** A connected host has forms (true) or none (false); null when no host is connected. */
  setHostForms(has) {
    this.formsOff = has === false;
    this.project.setWorld(this.withPalette(this.world));
    this.changed(null);
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  changed(key) {
    this.listeners.forEach(function (listener) { listener(key); });
  }

  /**
   * What the host hands to scripts (host-api.js): { designers, types, globals }, or null for nothing.
   * Linking is told of the globals, so that a name the host provides is not an undefined variable.
   */
  setWorld(world) {
    this.world = world;
    this.project.setWorld(this.withPalette(world));
    this.changed(null);
  }

  /** A host's world with the default palette beside it. Where both name a thing, the host's word stands. */
  withPalette(world) {
    const palette = this.palette;
    if (!palette || this.formsOff) return world;
    if (!world) return palette;
    const named = new Set(world.types.map((type) => type.name.toLowerCase()));
    const others = palette.types.filter((type) => !named.has(type.name.toLowerCase()));
    return {
      designers: Object.assign({}, palette.designers, world.designers),
      types: world.types.concat(others),
      globals: world.globals
    };
  }

  /** The error a run ended with, shown in its file for as long as the text is the one that ran. null takes it away. */
  setFailure(failure) {
    if (!failure && !this.failure) return;
    this.failure = failure;
    this.changed(null);
  }

  setOptions(options) {
    this.project.setOptions(options);
  }

  has(key) {
    return this.project.text(key) !== null;
  }

  text(key) {
    return this.project.text(key);
  }

  names() {
    return this.project.names();
  }

  set(key, text) {
    if (this.project.set(key, text)) this.changed(key);
  }

  remove(key) {
    this.found.delete(key);
    this.project.remove(key);
    this.changed(key);
  }

  rename(from, to) {
    const text = this.project.text(from);
    this.remove(from);
    if (text !== null) this.set(to, text);
  }

  /**
   * Links all the files as a program would be, without running anything. A file that does not
   * compile on its own is left out; its own mistakes are shown in it. What linking finds
   * is kept for the files it names. The program is linked with a forms runtime, so that a
   * Page or Control block stands on the default palette as it will when it runs; with a host that
   * has no forms it is linked without, and says what that host would say.
   */
  check() {
    const B = this.B;
    const runtime = this.hasForms() ? B.forms.create().runtime({}) : new B.Runtime({});
    if (this.world) this.world.globals.forEach((g) => runtime.setGlobal(g.name, {}));
    const texts = new Map();
    this.names().forEach((key) => {
      const text = this.text(key);
      try {
        runtime.load(B.compile(text, { name: key }));
        texts.set(key, text);
      } catch (error) {
        texts.set(key, text);
      }
    });
    let errors = [];
    try {
      runtime.link();
    } catch (error) {
      errors = error.errors || [{ script: null, line: 1, column: 0, message: error.message }];
    }
    this.found = new Map();
    texts.forEach((text, key) => {
      this.found.set(key, { text, errors: errors.filter((e) => e.script === key) });
    });
    this.changed(null);
    return errors;
  }

  /** Everything wrong in a file, in order: [{ from, to, line, message }]. */
  mistakes(key) {
    const list = this.project.mistakes(key);
    const found = this.found.get(key);
    if (found && found.text === this.text(key)) {
      found.errors.forEach((error) => {
        const at = this.project.locate(key, error);
        if (!list.some((m) => m.line === at.line && m.message === at.message)) list.push(at);
      });
    }
    const failure = this.failure;
    if (failure && failure.key === key && failure.text === this.text(key)) {
      list.push({ ...this.project.locate(key, failure), run: true });
    }
    return list.sort((a, b) => a.from - b.from);
  }
}
