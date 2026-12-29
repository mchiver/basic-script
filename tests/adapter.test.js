/* The host's half of editor/PROTOCOL.md (adapter.js), driven over a real pipe by a front end made for the test. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('net');
const fs = require('fs');
const BasicScript = require('..');
const adapter = require('../adapter.js');

const SCRIPT = [
  'Public total',
  'Sub Job(name)',
  '  total = total + 1',
  '  Debug.Print name',
  'End Sub',
  'Sub Main()',
  '  Job "main"',
  'End Sub',
  'Sub Forever()',
  '  Do',
  '  Loop',
  'End Sub'
].join('\n');

function runtimeOf(source, own) {
  const runtime = new BasicScript.Runtime({ sliceMs: 2, host: { print: (line) => own.push(line) } });
  if (source) runtime.load(BasicScript.compile(source, { name: 'App.bas' }));
  return runtime;
}

/* A front end: sends messages, and hands out what arrives, in order. */
async function front(path) {
  const socket = net.connect(path);
  const arrived = [];
  let wake = null;
  let buffered = '';
  socket.setEncoding('utf8');
  socket.on('data', (text) => {
    const lines = (buffered + text).split('\n');
    buffered = lines.pop();
    lines.forEach((line) => arrived.push(JSON.parse(line)));
    if (wake) wake();
  });
  await new Promise((resolve) => socket.once('connect', resolve));
  return {
    socket,
    send: (m) => socket.write(JSON.stringify(m) + '\n'),
    async next() {
      while (!arrived.length) await new Promise((resolve) => { wake = resolve; });
      return arrived.shift();
    }
  };
}

async function setup(t, options) {
  const own = [];
  const runtime = runtimeOf(SCRIPT, own);
  const link = await adapter.listen(Object.assign({
    path: adapter.pipeName(), runtime, name: 'App', version: '1', folder: '/x'
  }, options && options(own)));
  t.after(() => link.close());
  const client = await front(link.path);
  t.after(() => client.socket.destroy());
  client.send({ type: 'hello', protocol: 1, role: 'studio' });
  const welcome = await client.next();
  return { own, runtime, link, client, welcome };
}

test('the handshake, and a pipe only its owner can use', async (t) => {
  const s = await setup(t);
  assert.deepEqual(s.welcome, { type: 'welcome', protocol: 1, host: { name: 'App', version: '1' }, folder: '/x', world: {} });
  if (process.platform !== 'win32') assert.equal(fs.statSync(s.link.path).mode & 0o777, 0o600);
  const second = await front(s.link.path);
  second.send({ type: 'hello', protocol: 1 });
  assert.equal((await second.next()).type, 'refused');
});

test('another protocol is refused, saying which side is older', async (t) => {
  const link = await adapter.listen({ path: adapter.pipeName(), runtime: runtimeOf(SCRIPT, []) });
  t.after(() => link.close());
  const client = await front(link.path);
  client.send({ type: 'hello', protocol: 2 });
  const m = await client.next();
  assert.equal(m.type, 'refused');
  assert.match(m.message, /The application is the older one/);
});

test('a lower protocol is the front end\'s to be older, and no protocol number is said as that', async (t) => {
  const link = await adapter.listen({ path: adapter.pipeName(), runtime: runtimeOf(SCRIPT, []) });
  t.after(() => link.close());
  const lower = await front(link.path);
  lower.send({ type: 'hello', protocol: 0 });
  const older = await lower.next();
  assert.equal(older.type, 'refused');
  assert.match(older.message, /The front end is the older one/);
  const none = await front(link.path);
  none.send({ type: 'hello' });
  const refused = await none.next();
  assert.equal(refused.type, 'refused');
  assert.equal(refused.message, 'The front end sent no protocol number. The application speaks 1.');
});

test('a run the host starts is reported, and the host still prints', async (t) => {
  const s = await setup(t);
  await s.link.call('Job', ['click'], { event: 'Click' });
  assert.deepEqual(await s.client.next(), { type: 'started', run: 1, cause: 'event', call: 'Job', event: 'Click' });
  assert.deepEqual(await s.client.next(), { type: 'print', run: 1, lines: ['click'] });
  assert.equal((await s.client.next()).type, 'done');
  assert.deepEqual(s.own, ['click']);
});

test('a run the front end starts, and stops', async (t) => {
  const s = await setup(t);
  s.client.send({ type: 'run', request: 'r1', call: 'Forever' });
  assert.deepEqual(await s.client.next(), { type: 'started', run: 1, cause: 'request', request: 'r1', call: 'Forever' });
  s.client.send({ type: 'stop', run: 1 });
  const done = await s.client.next();
  assert.deepEqual([done.type, done.stopped], ['done', true]);
});

test('breakpoints hold a run the host starts; ask, step and resume', async (t) => {
  const s = await setup(t);
  s.client.send({ type: 'breakpoints', script: 'App.bas', lines: [3] });
  assert.deepEqual(await s.client.next(), { type: 'breakpoints', script: 'App.bas', asked: [3], used: [3] });
  const call = s.link.call('Job', ['a']);
  await s.client.next();                                              // started
  const paused = await s.client.next();
  assert.deepEqual([paused.type, paused.run, paused.reason, paused.line], ['paused', 1, 'breakpoint', 3]);
  s.client.send({ type: 'ask', run: 1, id: 5, what: 'lookup', frame: 0, name: 'name' });
  assert.equal((await s.client.next()).result.value, '"a"');
  s.client.send({ type: 'debug', run: 1, action: 'stepOver' });
  assert.equal((await s.client.next()).type, 'resumed');
  assert.equal((await s.client.next()).line, 4);
  s.client.send({ type: 'debug', run: 1, action: 'resume' });
  assert.equal((await s.client.next()).type, 'resumed');
  assert.equal((await s.client.next()).type, 'print');
  assert.equal((await s.client.next()).type, 'done');
  await call;
});

test('unsaved text runs apart from the live scripts, with the breakpoints', async (t) => {
  const s = await setup(t, (own) => ({ createRuntime: () => runtimeOf(null, own) }));
  s.client.send({ type: 'breakpoints', script: 'App.bas', lines: [2] });
  await s.client.next();
  const files = [{ name: 'App.bas', text: 'Sub Main()\n  Debug.Print "edited"\nEnd Sub' }];
  s.client.send({ type: 'run', request: 'r', call: 'Main', files });
  await s.client.next();                                              // started
  assert.equal((await s.client.next()).line, 2);
  s.client.send({ type: 'debug', run: 1, action: 'resume' });
  await s.client.next();                                              // resumed
  assert.deepEqual((await s.client.next()).lines, ['edited']);
  assert.equal((await s.client.next()).type, 'done');
});

test('a Runtime for unsaved text may share the host of the live one', async (t) => {
  let live;
  const s = await setup(t, () => ({ createRuntime: () => new BasicScript.Runtime({ host: live.host }) }));
  live = s.runtime;
  for (const request of ['a', 'b']) {
    s.client.send({ type: 'run', request, call: 'Main', files: [{ name: 'App.bas', text: 'Sub Main()\n  Debug.Print "once"\nEnd Sub' }] });
    await s.client.next();                                            // started
    assert.deepEqual((await s.client.next()).lines, ['once']);
    assert.equal((await s.client.next()).type, 'done');
  }
  await s.link.call('Job', ['live']);
  await s.client.next();
  assert.deepEqual((await s.client.next()).lines, ['live']);
  assert.deepEqual(s.own, ['once', 'once', 'live']);
});

test('a run that fails, and unsaved text the application cannot run', async (t) => {
  const s = await setup(t);
  s.client.send({ type: 'run', request: 'a', call: 'Missing' });
  await s.client.next();
  const failed = await s.client.next();
  assert.deepEqual([failed.type, failed.kind], ['failed', 'other']);
  s.client.send({ type: 'run', request: 'b', call: 'Main', files: [] });
  const declined = await s.client.next();
  assert.deepEqual([declined.type, declined.request], ['declined', 'b']);
});

test('bad messages are ignored', async (t) => {
  const s = await setup(t);
  s.client.socket.write('not json\nnull\n');
  s.client.send({ type: 'future' });
  s.client.send({ type: 'debug', run: 99, action: 'constructor' });
  s.client.send({ type: 'ask', run: 99, id: 1, what: 'variables' });
  assert.deepEqual(await s.client.next(), { type: 'answer', run: 99, id: 1, result: null });
});

test('a front end that sends a message without end is let go, and another can connect', async (t) => {
  const errors = [];
  const s = await setup(t, () => ({ maxMessage: 1000, onError: (error) => errors.push(error.message) }));
  const closed = new Promise((resolve) => s.client.socket.once('close', resolve));
  s.client.socket.on('error', () => {});
  s.client.socket.write('x'.repeat(600));
  s.client.send({ type: 'future' });               // the end of a message within the limit: nothing happens
  s.client.socket.write('x'.repeat(1500));
  await closed;
  assert.match(errors[errors.length - 1], /more than 1000 characters/);
  const second = await front(s.link.path);
  t.after(() => second.socket.destroy());
  second.send({ type: 'hello', protocol: 1 });
  assert.equal((await second.next()).type, 'welcome');
});

const HANDLER = 'Dim WithEvents button As Object\nSub button_Click(n)\n  Debug.Print "click " & n\n  If n = 0 Then x = 1 / 0\nEnd Sub\nSet button = OkButton';

/* A host object with one event; emit gives what the handler's promise gives. */
function button() {
  let listener = null;
  return {
    emit: (n) => listener(n),
    [BasicScript.hostListen]: (event, callback) => { listener = callback; return () => {}; }
  };
}

async function withButton(t, host) {
  const own = [];
  const ok = button();
  const runtime = new BasicScript.Runtime({ host: Object.assign({ print: (line) => own.push(line) }, host), globals: { OkButton: ok } });
  runtime.load(BasicScript.compile(HANDLER, { name: 'Form.bas' }));
  await runtime.run();
  const link = await adapter.listen({ path: adapter.pipeName(), runtime });
  t.after(() => link.close());
  const client = await front(link.path);
  t.after(() => client.socket.destroy());
  client.send({ type: 'hello', protocol: 1 });
  await client.next();
  return { own, ok, runtime, link, client };
}

test('the handler of a host object\'s event is a run, and can be held', async (t) => {
  const s = await withButton(t);
  s.client.send({ type: 'breakpoints', script: 'Form.bas', lines: [3] });
  await s.client.next();
  const emitted = s.ok.emit(1);
  assert.deepEqual(await s.client.next(), { type: 'started', run: 1, cause: 'event', call: 'button_Click', event: 'Click' });
  assert.deepEqual([(await s.client.next()).line, s.own], [3, []]);
  s.client.send({ type: 'debug', run: 1, action: 'resume' });
  await s.client.next();                                              // resumed
  assert.deepEqual((await s.client.next()).lines, ['click 1']);
  assert.equal((await s.client.next()).type, 'done');
  await emitted;
});

test('a handler that fails tells both sides; one the front end stops tells whoever raised it nothing', async (t) => {
  const s = await withButton(t);
  await assert.rejects(s.ok.emit(0), BasicScript.RuntimeError);
  await s.client.next();
  await s.client.next();
  assert.equal((await s.client.next()).type, 'failed');
  s.client.send({ type: 'breakpoints', script: 'Form.bas', lines: [3] });
  await s.client.next();
  const emitted = s.ok.emit(2);
  await s.client.next();
  await s.client.next();                                              // paused
  s.client.send({ type: 'stop', run: 2 });
  assert.equal(await emitted, undefined);
});

test('a host that has a handle of its own keeps it, and gets it back', async (t) => {
  const seen = [];
  const handle = (info, start) => { seen.push(info.procedure); return start(); };
  const s = await withButton(t, { handle });
  await s.ok.emit(1);
  assert.equal((await s.client.next()).type, 'started');
  assert.deepEqual((await s.client.next()).lines, ['click 1']);
  assert.deepEqual(seen, ['button_Click']);
  await s.link.close();
  assert.equal(s.runtime.host.handle, handle);
});

test('a changed file: the application reloads, and breakpoints and runs follow the new Runtime', async (t) => {
  let next = null;
  const s = await setup(t, (own) => ({ reload: (names) => { assert.deepEqual(names, ['App.bas']); return next && next(own); } }));
  s.client.send({ type: 'breakpoints', script: 'App.bas', lines: [2] });
  await s.client.next();
  const old = s.link.call('Job', ['old']);
  await s.client.next();
  await s.client.next();                                              // held, on line 3
  next = (own) => runtimeOf('Sub Job(name)\n  Debug.Print "new " & name\nEnd Sub', own);
  s.client.send({ type: 'changed', names: ['App.bas'] });
  assert.equal((await s.client.next()).type, 'reloaded');
  const fresh = s.link.call('Job', ['one']);
  await s.client.next();                                              // started
  assert.equal((await s.client.next()).line, 2);
  s.client.send({ type: 'debug', run: 2, action: 'resume' });
  await s.client.next();
  assert.deepEqual((await s.client.next()).lines, ['new one']);
  await s.client.next();
  await fresh;
  s.client.send({ type: 'debug', run: 1, action: 'resume' });
  await old;                                                          // finishes on the old Runtime
  assert.deepEqual(s.own, ['new one', 'old']);
});

test('a reload that fails is told, and the old scripts stay', async (t) => {
  const s = await setup(t, () => ({ reload: () => { BasicScript.compile('Sub (', { name: 'App.bas' }); } }));
  s.client.send({ type: 'changed', names: ['App.bas'] });
  const failed = await s.client.next();
  assert.deepEqual([failed.type, failed.kind], ['reload-failed', 'compile']);
  await s.link.call('Job', ['still']);
  assert.deepEqual(s.own, ['still']);
});

test('when the pipe closes, held runs stop, others go on, and nothing is held after', async (t) => {
  const s = await setup(t);
  s.client.send({ type: 'breakpoints', script: 'App.bas', lines: [3] });
  await s.client.next();
  const held = s.link.call('Job', ['held']);
  await s.client.next();
  await s.client.next();                                              // paused
  s.client.socket.destroy();
  await assert.rejects(held, BasicScript.AbortError);
  await s.link.call('Job', ['after']);
  assert.deepEqual(s.own, ['after']);
});

test('what the application starts itself is seen and can be held: run, call, create, invoke', async (t) => {
  const s = await setup(t);
  const source = 'Debug.Print "module"\nPublic Class Thing\n  Public Function Twice(n)\n    Twice = n * 2\n  End Function\nEnd Class\nPublic Function One()\n  Debug.Print "one"\n  One = 1\nEnd Function';
  const printed = [];
  const runtime = new BasicScript.Runtime({ host: { print: function () { printed.push(Array.from(arguments)); } } });
  runtime.load(BasicScript.compile(source, { name: 'App.bas' }));
  s.link.setRuntime(runtime);
  s.client.send({ type: 'breakpoints', script: 'App.bas', lines: [4] });
  assert.equal((await s.client.next()).type, 'breakpoints');

  const until = async (type) => { for (;;) { const m = await s.client.next(); if (m.type === type) return m; } };
  runtime.run();
  assert.equal((await until('started')).call, '(module code)');
  await until('done');
  assert.equal(await runtime.call('One', [], { run: 'mine' }), 1);
  assert.equal((await until('started')).call, 'One');
  await until('done');
  const thing = await runtime.create('Thing');
  assert.equal((await until('started')).call, 'New Thing');
  await until('done');
  const twice = runtime.invoke(thing, 'Twice', [21]);
  const paused = await until('paused');
  assert.equal(paused.line, 4);
  s.client.send({ type: 'debug', run: paused.run, action: 'resume' });
  assert.equal(await twice, 42);
  /* The application's own print sees what it saw before: its name for a run, or none. */
  assert.deepEqual(printed, [['module'], ['one', 'mine']]);
});

test('Property procedures the application reads and writes are seen; plain fields are not', async (t) => {
  const s = await setup(t);
  const source = 'Public Class Thing\n  Public Plain\n  Private n\n  Public Property Get Size()\n    Size = n\n  End Property\n  Public Property Let Size(v)\n    n = v\n  End Property\nEnd Class';
  const runtime = new BasicScript.Runtime({ host: { print: () => {} } });
  runtime.load(BasicScript.compile(source, { name: 'App.bas' }));
  s.link.setRuntime(runtime);
  const until = async (type) => { for (;;) { const m = await s.client.next(); if (m.type === type) return m; } };

  const thing = await runtime.create('Thing');
  await until('done');
  await runtime.set(thing, 'Plain', 1);
  assert.equal(await runtime.get(thing, 'Plain'), 1);
  s.client.send({ type: 'breakpoints', script: 'App.bas', lines: [8] });
  await until('breakpoints');          // nothing was reported for the field before this
  const written = runtime.set(thing, 'Size', 7);
  const first = await s.client.next();
  assert.deepEqual([first.type, first.call], ['started', 'Let Size']);
  const paused = await until('paused');
  s.client.send({ type: 'debug', run: paused.run, action: 'resume' });
  await written;
  const read = runtime.get(thing, 'Size');
  assert.equal((await until('started')).call, 'Get Size');
  assert.equal(await read, 7);
});

test('a debugger the application made itself is set aside while the link is there, and put back when it closes', async () => {
  const held = [];
  const runtime = runtimeOf('Sub Main()\n  Stop\nEnd Sub', []);
  await runtime.run();
  const mine = runtime.debug({ pause: (at) => { held.push(at.reason); at.resume(); } });
  const link = await adapter.listen({ path: adapter.pipeName(), runtime, name: 'App', version: '1', folder: '/x' });
  assert.notEqual(runtime.debugger, mine);
  await runtime.call('Main', []);
  assert.deepEqual(held, []);
  await link.close();
  assert.equal(runtime.debugger, mine);
  await runtime.call('Main', []);
  assert.deepEqual(held, ['stop']);
});

test('an application with forms says so, and its forms are held while a run of it is', async (t) => {
  const forms = require('../forms.js').create();
  const runtime = forms.runtime({ sliceMs: 2, host: { print: () => {} } });
  assert.equal(runtime.forms, forms);
  runtime.load(BasicScript.compile(SCRIPT, { name: 'App.bas' }));
  /* What the link asks of the forms, in order. With no form drawn, holding changes nothing else. */
  const holds = [];
  const hold = forms.hold.bind(forms);
  forms.hold = (isHeld) => { holds.push(isHeld); hold(isHeld); };
  const link = await adapter.listen({ path: adapter.pipeName(), runtime, name: 'App', version: '1', folder: '/x' });
  t.after(() => link.close());
  const client = await front(link.path);
  t.after(() => client.socket.destroy());
  client.send({ type: 'hello', protocol: 1, role: 'studio' });
  assert.deepEqual(await client.next(), { type: 'welcome', protocol: 1, host: { name: 'App', version: '1' }, folder: '/x', world: {}, forms: true });

  const until = async (type) => {
    for (;;) {
      const m = await client.next();
      if (m.type === type) return m;
    }
  };
  client.send({ type: 'breakpoints', script: 'App.bas', lines: [3] });
  await until('breakpoints');
  const call = link.call('Job', ['held']);
  const paused = await until('paused');
  assert.equal(holds[holds.length - 1], true);
  client.send({ type: 'debug', run: paused.run, action: 'resume' });
  await call;
  await until('done');
  assert.equal(holds[holds.length - 1], false);
});
