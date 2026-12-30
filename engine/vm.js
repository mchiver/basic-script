/*
 * BasicScript: the virtual machine and BasicScript.Runtime.
 *
 * execute() is one instruction loop with an explicit frame stack per thread. A BASIC call
 * pushes a Frame; it never recurses in JavaScript. Because all state lives in the thread
 * (frames, operand stack, program counter), the loop can stop after any instruction and be
 * re-entered later: when a host call returns a promise, when the time slice is used up,
 * or at DoEvents. The Runtime drives threads, awaits promises and yields to the event loop.
 *
 * The opcode numbers in the switch are literals so that the JavaScript engine can dispatch
 * through a jump table; they are checked against compiler.js when this file loads.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;
  var H = B.host;
  var O = B.objects;
  var K = B.classes;
  var OP = B.OP;
  var Frame = O.Frame;
  var bindParam = O.bindParam;
  var bindDynamic = O.bindDynamic;
  var storeThrough = O.storeThrough;
  var Instance = B.Instance;
  var ops = B.ops;
  var BArray = B.BArray;
  var Ref = B.Ref;
  var Missing = B.Missing;
  var Null = B.Null;
  var err = B.err;
  var toNumber = B.toNumber;
  var truthy = B.truthy;
  var coerce = B.coerce;
  var coerceArg = B.coerceArg;
  var isObjectRef = B.isObjectRef;
  var fromHost = H.fromHost;

  var OPCODES = {
    NOP: 0, STMT: 1, CONST: 2, POP: 3, LDLOC: 4, STLOC: 5,
    LDVAR: 6, STVAR: 7, LDREF: 8, STREF: 9, STREFV: 10, REFLOC: 11,
    REFVAR: 12, REFELEM: 13, NEWARR: 14, CONV: 15, CONVARG: 16, CHKSET: 17,
    COPYARR: 18, TONUM: 19, ARRLET: 20, ADD: 21, SUB: 22, MUL: 23,
    DIV: 24, IDIV: 25, MOD: 26, POW: 27, NEG: 28, CONCAT: 29,
    EQ: 30, NE: 31, LT: 32, GT: 33, LE: 34, GE: 35,
    LIKE: 36, IS: 37, NOT: 38, AND: 39, OR: 40, XOR: 41,
    EQV: 42, IMP: 43, JMP: 44, JMPF: 45, JMPT: 46, FORTEST: 47,
    FORUP: 48, FORNEXT: 49, INDEX: 50, STINDEX: 51, MEMGET: 52, MEMSET: 53,
    MEMLET: 54, CALL: 55, CALLB: 56, CALLH: 57, LDGLOBAL: 58, CALLGLOBAL: 59,
    CALLDYN: 60, RET: 61, RAISE: 62, REDIM: 63, ERASE: 64, MKARRAY: 65,
    FEINIT: 66, FENEXT: 67, PRINT: 68, YIELD: 69, END: 70,
    LDFLD: 71, STFLD: 72, REFFLD: 73, REFLOCC: 74, CHKTYPE: 75, TYPEOF: 76,
    ONERR: 77, ONERRGO: 78, RESUME: 79, RESUMEL: 80, LDERR: 81, RETN: 82,
    RETV: 83, CALLM: 84, NEWOBJ: 85, CTORPRE: 86, CTORROOT: 87, CTORINIT: 88,
    ENDNEW: 89, RAISEEV: 90, STWE: 91, SPREAD: 92, ADDCHILD: 93, ENDLINE: 94, STOP: 95
  };
  if (Object.keys(OPCODES).length !== B.opNames.length) throw new Error('engine/vm.js and compiler.js disagree about the number of opcodes');
  Object.keys(OPCODES).forEach(function (name) {
    if (B.OP[name] !== OPCODES[name]) throw new Error('engine/vm.js and compiler.js disagree about opcode ' + name);
  });

  /** Statements between looks at the clock. */
  var CHUNK = 1024;

  var DONE = 0;
  var FAILED = 1;
  var AWAIT = 2;
  var YIELD = 3;
  var ENDED = 4;
  var ABORTED = 5;
  var PAUSE = 6;

  /** What a thread's promise resolves to inside the Runtime when the program stopped at End. */
  var STOPPED = { stopped: true };

  var now = typeof performance !== 'undefined' && performance && typeof performance.now === 'function' ?
    function () { return performance.now(); } : Date.now;

  /** Runs fn in a later task, after pending events have had their turn. */
  var later = (function () {
    if (typeof setImmediate === 'function') return function (fn) { setImmediate(fn); };
    if (typeof MessageChannel === 'function') {
      var channel = new MessageChannel();
      var queue = [];
      channel.port1.onmessage = function () {
        var fn = queue.shift();
        if (fn) fn();
      };
      return function (fn) {
        queue.push(fn);
        channel.port2.postMessage(0);
      };
    }
    return function (fn) { setTimeout(fn, 0); };
  })();

  /** One run() of a module or one call(): its own frames and operand stack. Module variables are shared. */
  class Thread {
    constructor() {
      this.frames = [];
      this.stack = [];
      this.sp = 0;
      this.steps = 0;
      /** The limits of this run or call: statements, milliseconds, and the moment the milliseconds are used up. */
      this.maxSteps = Infinity;
      this.maxMs = Infinity;
      this.deadline = Infinity;
      /** The timer that ends a wait at the deadline. */
      this.timer = null;
      /** Is it waiting for the host? And for how many answers of the gate, during which its time does not run? */
      this.waiting = false;
      this.asking = 0;
      this.awaiting = null;
      this.discard = false;
      this.raw = false;
      /** What Err shows in this thread. */
      this.err = new O.ErrState();
      this.pendingError = null;
      this.result = undefined;
      this.error = null;
      this.running = false;
      this.finished = false;
      this.aborted = false;
      this.ended = false;
      /** Where this thread ran End, { script, line }, for host.ended; null if it did not. */
      this.saidEnd = null;
      /** The statement it was last held before, so that a Stop there does not hold it twice. */
      this.heldAt = null;
      /** Where it prints (see printer), and the signals that stop it, with the listener on them. */
      this.out = null;
      this.signals = null;
      this.onAbort = null;
      /** The time it has left, while a debugger holds a thread and no limit of time runs; null while its own runs. */
      this.left = null;
      /** Held by a debugger because of the error it is about to fail with. */
      this.failing = false;
      /** The debugger's: the step under way, and the Pause while it is held. */
      this.step = null;
      this.at = null;
      this.resolve = null;
      this.reject = null;
    }
  }

  /**
   * Where the threads of one run print: the run the host named (undefined for none), the line
   * that is still open, and how many threads and run()s are using it.
   */
  function printer(run) {
    return { run: run, line: '', threads: 0, runs: 0 };
  }

  /** The operand of MEMGET, MEMSET and MEMLET for a member that the host asks for by name: public members only. */
  function access(name, isSet) {
    return { name: String(name), key: String(name).toLowerCase(), from: null, names: null, isSet: isSet, direct: null, hostOnly: false };
  }

  /** Rounds the n subscripts below sp to whole numbers. */
  function subscripts(stack, from, n) {
    var out = new Array(n);
    for (var i = 0; i < n; i++) {
      var v = stack[from + i];
      out[i] = typeof v === 'number' && (v | 0) === v ? v : B.toLong(v);
    }
    return out;
  }

  function isThenable(v) {
    return v !== null && typeof v === 'object' && typeof v.then === 'function';
  }

  /** The error that ends a thread at its limit of time. Like the step limit, it cannot be caught. */
  function timeLimit(thread) {
    var x = err(B.ERR_TIME_LIMIT, 'the script ran longer than ' + thread.maxMs + ' ms');
    x.fatal = true;
    return x;
  }

  /** Where a thread is: the script and line of its innermost procedure that is the script's own. */
  function position(thread) {
    var frames = thread.frames;
    for (var i = frames.length - 1; i >= 0; i--) {
      var f = frames[i];
      if (f.proc.hidden) continue;
      return { script: f.proc.script, line: f.proc.lines[Math.max(f.pc - 1, 0)] };
    }
    return { script: undefined, line: undefined };
  }

  /** What was thrown inside the instruction loop, as a RuntimeError that has no position yet. */
  function asRuntimeError(e) {
    if (e instanceof B.RuntimeError && e.script === undefined) return e;
    var text = e && e.message ? e.message : String(e);
    var error;
    if (e instanceof RangeError && /string length/i.test(text)) error = new B.RuntimeError(14);
    else if (e instanceof RangeError && /array length|allocation/i.test(text)) error = new B.RuntimeError(7);
    else if (e instanceof RangeError && /call stack/i.test(text)) error = new B.RuntimeError(28, 'data nested too deeply');
    else error = new B.RuntimeError(51, text);
    error.cause = e;
    return error;
  }

  /** Gives an error its position and BASIC call stack, from the thread's frames. */
  function locate(thread, e) {
    var error = asRuntimeError(e);
    var frames = thread.frames;
    var placed = false;
    error.basicStack = [];
    for (var i = frames.length - 1; i >= 0; i--) {
      var f = frames[i];
      /* Frames of procedures the engine made up (to index a result, to serve the host) are not the script's. */
      if (f.proc.hidden) continue;
      var at = Math.max(f.pc - 1, 0);
      if (!placed) {
        placed = true;
        error.script = f.proc.script;
        error.line = f.proc.lines[at];
        error.column = f.proc.cols[at];
      }
      error.basicStack.push({ procedure: f.proc.title, script: f.proc.script, line: f.proc.lines[at] });
    }
    return error;
  }

  /**
   * Runs the thread until it finishes, fails, must wait for a promise, or has used its slice.
   * @returns DONE, FAILED, AWAIT, YIELD, ENDED or ABORTED
   */
  function execute(rt, thread) {
    var frames = thread.frames;
    var frame = frames[frames.length - 1];
    var proc = frame.proc;
    var code = proc.ops;
    var A = proc.a;
    var C = proc.b;
    var locals = frame.locals;
    var pc = frame.pc;
    var stack = thread.stack;
    var sp = thread.sp;
    var sliceEnd = now() + rt.sliceMs;
    /* While a debugger watches the statements, each one takes the long way round; otherwise it costs nothing. */
    var watched = rt.debugger !== null && rt.debugger._watching();
    var chunk = watched ? 0 : Math.min(CHUNK, thread.maxSteps - thread.steps);
    var budget = chunk;
    var status = DONE;
    var x, y, r, n, i, k, args, callee, nl;

    run: for (;;) {
      try {
        if (thread.pendingError !== null) {
          x = thread.pendingError;
          thread.pendingError = null;
          throw x;
        }
        for (;;) {
          switch (code[pc++]) {
            case 1: /* STMT */
              if (--budget < 0) {
                thread.steps += chunk;
                chunk = 0;
                budget = 0;
                if (thread.aborted) { pc--; status = ABORTED; break run; }
                if (thread.steps >= thread.maxSteps) {
                  x = err(B.ERR_STEP_LIMIT, 'the script ran more than ' + thread.maxSteps + ' statements');
                  x.fatal = true;
                  throw x;
                }
                if (now() >= thread.deadline) throw timeLimit(thread);
                if (now() >= sliceEnd) { pc--; status = YIELD; break run; }
                watched = rt.debugger !== null && rt.debugger._watching();
                if (watched) {
                  frame.pc = pc;
                  thread.sp = sp;
                  if (rt.debugger._statement(thread, frame)) { pc--; status = PAUSE; break run; }
                }
                chunk = Math.min(watched ? 1 : CHUNK, thread.maxSteps - thread.steps);
                budget = chunk - 1;
              }
              break;
            case 2: /* CONST */
              stack[sp++] = A[pc - 1];
              break;
            case 3: /* POP */
              sp--;
              break;
            case 4: /* LDLOC */
              stack[sp++] = locals[A[pc - 1]];
              break;
            case 5: /* STLOC */
              locals[A[pc - 1]] = stack[--sp];
              break;
            case 6: /* LDVAR */
              stack[sp++] = A[pc - 1][C[pc - 1]];
              break;
            case 7: /* STVAR */
              A[pc - 1][C[pc - 1]] = stack[--sp];
              break;
            case 8: /* LDREF */
              r = locals[A[pc - 1]];
              stack[sp++] = r.a[r.i];
              break;
            case 9: /* STREF */
              r = locals[A[pc - 1]];
              r.a[r.i] = stack[--sp];
              break;
            case 10: /* STREFV */
              r = locals[A[pc - 1]];
              y = stack[--sp];
              r.a[r.i] = r.t === 0 ? y : storeThrough(r, y);
              break;
            case 11: /* REFLOC */
              stack[sp++] = new Ref(locals, A[pc - 1], C[pc - 1]);
              break;
            case 12: /* REFVAR */
              r = A[pc - 1];
              stack[sp++] = new Ref(r.arr, r.idx, r.type, r.cls);
              break;
            case 14: /* NEWARR */
              r = A[pc - 1];
              x = new BArray(r.type, r.lb, r.ub, r.lb !== null);
              if (r.cls) x.cls = r.cls;
              locals[C[pc - 1]] = x;
              break;
            case 15: /* CONV */
              x = stack[sp - 1];
              if (A[pc - 1] !== 0 || typeof x === 'object' || typeof x === 'function') stack[sp - 1] = coerce(A[pc - 1], x);
              break;
            case 16: /* CONVARG */
              stack[sp - 1] = coerceArg(A[pc - 1], stack[sp - 1]);
              break;
            case 17: /* CHKSET */
              if (!isObjectRef(stack[sp - 1])) throw err(424);
              break;
            case 18: /* COPYARR */
              if (stack[sp - 1] instanceof BArray) stack[sp - 1] = stack[sp - 1].clone();
              break;
            case 19: /* TONUM */
              if (typeof stack[sp - 1] !== 'number') stack[sp - 1] = toNumber(stack[sp - 1]);
              break;
            case 20: /* ARRLET */
              y = stack[--sp];
              x = stack[--sp];
              if (!(y instanceof BArray) || !(x instanceof BArray)) throw err(13);
              x.assign(y);
              break;

            case 21: /* ADD */
              y = stack[--sp];
              x = stack[sp - 1];
              if (typeof x === 'number' && typeof y === 'number') {
                r = x + y;
                if (r - r !== 0) throw err(6);
                stack[sp - 1] = r;
              } else {
                stack[sp - 1] = ops.add(x, y);
              }
              break;
            case 22: /* SUB */
              y = stack[--sp];
              x = stack[sp - 1];
              if (typeof x === 'number' && typeof y === 'number') {
                r = x - y;
                if (r - r !== 0) throw err(6);
                stack[sp - 1] = r;
              } else {
                stack[sp - 1] = ops.sub(x, y);
              }
              break;
            case 23: /* MUL */
              y = stack[--sp];
              x = stack[sp - 1];
              if (typeof x === 'number' && typeof y === 'number') {
                r = x * y;
                if (r - r !== 0) throw err(6);
                stack[sp - 1] = r;
              } else {
                stack[sp - 1] = ops.mul(x, y);
              }
              break;
            case 24: /* DIV */
              y = stack[--sp];
              stack[sp - 1] = ops.div(stack[sp - 1], y);
              break;
            case 25: /* IDIV */
              y = stack[--sp];
              stack[sp - 1] = ops.idiv(stack[sp - 1], y);
              break;
            case 26: /* MOD */
              y = stack[--sp];
              stack[sp - 1] = ops.mod(stack[sp - 1], y);
              break;
            case 27: /* POW */
              y = stack[--sp];
              stack[sp - 1] = ops.pow(stack[sp - 1], y);
              break;
            case 28: /* NEG */
              stack[sp - 1] = ops.neg(stack[sp - 1]);
              break;
            case 29: /* CONCAT */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'string' && typeof y === 'string' ? x + y : ops.concat(x, y);
              break;

            case 30: /* EQ */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x === y : ops.eq(x, y, A[pc - 1]);
              break;
            case 31: /* NE */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x !== y : ops.ne(x, y, A[pc - 1]);
              break;
            case 32: /* LT */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x < y : ops.lt(x, y, A[pc - 1]);
              break;
            case 33: /* GT */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x > y : ops.gt(x, y, A[pc - 1]);
              break;
            case 34: /* LE */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x <= y : ops.le(x, y, A[pc - 1]);
              break;
            case 35: /* GE */
              y = stack[--sp];
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'number' && typeof y === 'number' ? x >= y : ops.ge(x, y, A[pc - 1]);
              break;
            case 36: /* LIKE */
              y = stack[--sp];
              stack[sp - 1] = ops.like(stack[sp - 1], y, A[pc - 1]);
              break;
            case 37: /* IS */
              y = stack[--sp];
              stack[sp - 1] = ops.is(stack[sp - 1], y);
              break;

            case 38: /* NOT */
              x = stack[sp - 1];
              stack[sp - 1] = typeof x === 'boolean' ? !x : ops.not(x);
              break;
            case 39: /* AND */
              y = stack[--sp];
              stack[sp - 1] = ops.and(stack[sp - 1], y);
              break;
            case 40: /* OR */
              y = stack[--sp];
              stack[sp - 1] = ops.or(stack[sp - 1], y);
              break;
            case 41: /* XOR */
              y = stack[--sp];
              stack[sp - 1] = ops.xor(stack[sp - 1], y);
              break;
            case 42: /* EQV */
              y = stack[--sp];
              stack[sp - 1] = ops.eqv(stack[sp - 1], y);
              break;
            case 43: /* IMP */
              y = stack[--sp];
              stack[sp - 1] = ops.imp(stack[sp - 1], y);
              break;

            case 44: /* JMP */
              pc = A[pc - 1];
              break;
            case 45: /* JMPF */
              x = stack[--sp];
              if (x === false || (x !== true && !truthy(x))) pc = A[pc - 1];
              break;
            case 46: /* JMPT */
              x = stack[--sp];
              if (x === true || (x !== false && truthy(x))) pc = A[pc - 1];
              break;
            case 48: /* FORUP */
              y = stack[--sp];
              x = stack[--sp];
              if (typeof x !== 'number') x = toNumber(x);
              /* (Written so that a limit that was never set, NaN, ends the loop.) */
              if (!(x <= y)) pc = A[pc - 1];
              break;
            case 49: /* FORNEXT */
              r = A[pc - 1];
              y = r.arr === null ? locals : r.arr;
              x = y[r.idx];
              if (typeof x === 'number') {
                x += r.step;
                if (x - x !== 0) throw err(6);
              } else {
                x = ops.add(x, r.step);
              }
              if (r.type !== 0 && r.type !== 5) x = coerce(r.type, x);
              y[r.idx] = x;
              if (typeof x !== 'number') x = toNumber(x);
              if (r.step >= 0 ? x <= locals[r.limit] : x >= locals[r.limit]) pc = C[pc - 1];
              break;
            case 47: /* FORTEST */
              r = stack[--sp];
              y = stack[--sp];
              x = stack[--sp];
              if (typeof x !== 'number') x = toNumber(x);
              if (r >= 0 ? !(x <= y) : !(x >= y)) pc = A[pc - 1];
              break;

            case 13: /* REFELEM */
              n = A[pc - 1];
              x = stack[sp - n - 1];
              if (x instanceof BArray && (C[pc - 1] === 0 || x.type === 0 || x.type === C[pc - 1])) {
                k = x.offset(subscripts(stack, sp - n, n));
                sp -= n;
                stack[sp - 1] = new Ref(x.data, k, x.type, x.cls);
                break;
              }
              /* falls through: not an element that can be aliased, so pass its value */
            case 50: /* INDEX */
              n = A[pc - 1];
              x = stack[sp - n - 1];
              if (x instanceof BArray) {
                if (n === 1) {
                  i = stack[sp - 1];
                  r = x.lb;
                  if (r !== null && r.length === 1 && typeof i === 'number' && (i | 0) === i) {
                    k = i - r[0];
                    if (k < 0 || k >= x.data.length) throw err(9);
                    sp--;
                    stack[sp - 1] = x.data[k];
                    break;
                  }
                }
                k = x.offset(subscripts(stack, sp - n, n));
                sp -= n;
                stack[sp - 1] = x.data[k];
                break;
              }
              /* Not an array: the Default member of an object, or whatever the host makes of value(arguments). */
              frame.pc = pc;
              thread.sp = sp;
              r = O.index(rt, thread, n, C[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 51: /* STINDEX */
              n = A[pc - 1];
              y = stack[sp - 1];
              x = stack[sp - n - 2];
              r = C[pc - 1];
              if (x instanceof BArray) {
                k = x.offset(subscripts(stack, sp - n - 1, n));
                if (r === 1 || (r !== 0 && r.isSet)) {
                  if (!isObjectRef(y)) throw err(424);
                  if (x.type !== 0 && x.type !== 10) throw err(13);
                  if (x.cls !== null && y !== null && !x.cls.has(y)) throw err(13);
                  x.data[k] = y;
                } else {
                  x.data[k] = typeof y === 'number' && x.type === 0 ? y : coerce(x.type, y);
                }
                sp -= n + 2;
                break;
              }
              frame.pc = pc;
              thread.sp = sp;
              r = O.storeIndex(rt, thread, n, r === 1 || (r !== 0 && r.isSet), r !== 0 && r !== 1 ? r.from : null);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;

            case 52: /* MEMGET */
              frame.pc = pc;
              thread.sp = sp;
              r = O.memberGet(rt, thread, A[pc - 1], C[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 53: /* MEMSET */
              frame.pc = pc;
              thread.sp = sp;
              r = O.memberSet(rt, thread, A[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 54: /* MEMLET */
              frame.pc = pc;
              thread.sp = sp;
              r = O.memberLet(rt, thread, A[pc - 1], C[pc - 1]);
              sp = thread.sp;
              if (r !== undefined) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;

            case 55: /* CALL */
              callee = A[pc - 1];
              if (frames.length >= rt.maxCallDepth) throw err(28);
              r = callee.params;
              n = r.length;
              nl = callee.localInit.slice();
              sp -= n;
              for (i = 0; i < n; i++) nl[i] = bindParam(r[i], stack[sp + i]);
              frame.pc = pc;
              frame = new Frame(callee, nl, sp);
              frames.push(frame);
              proc = callee;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = nl;
              pc = 0;
              break;
            case 83: /* RETV */
              x = stack[--sp];
              frames.pop();
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              stack[sp++] = x;
              break;
            case 82: /* RETN */
              if (frame.handling) thread.err.clear();
              if (frames.length === 1) {
                thread.result = undefined;
                status = DONE;
                break run;
              }
              frames.pop();
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 61: /* RET */
              if (frame.handling) thread.err.clear();
              x = A[pc - 1] >= 0 ? locals[A[pc - 1]] : undefined;
              if (frames.length === 1) {
                thread.result = x;
                status = DONE;
                break run;
              }
              frames.pop();
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              stack[sp++] = x;
              break;
            case 56: /* CALLB */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              stack[sp++] = A[pc - 1].fn(args, rt, proc.unit.options);
              break;
            case 57: /* CALLH */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              try {
                r = A[pc - 1].fn(args, rt, proc.unit.options);
              } catch (e) {
                throw H.hostError(e);
              }
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 58: /* LDGLOBAL */
              r = rt._global(A[pc - 1]);
              if (C[pc - 1] === 1) {
                stack[sp++] = r;
                break;
              }
              if (typeof r === 'function') r = H.callHost(r, undefined, []);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 59: /* CALLGLOBAL */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              r = H.callValue(rt._global(A[pc - 1]), args, A[pc - 1]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 60: /* CALLDYN */
              n = C[pc - 1];
              args = stack.slice(sp - n, sp);
              sp -= n;
              callee = rt._procedure(A[pc - 1]);
              if (callee !== null) {
                if (frames.length >= rt.maxCallDepth) throw err(28);
                nl = bindDynamic(callee, args);
                frame.pc = pc;
                frame = new Frame(callee, nl, sp);
                frames.push(frame);
                proc = callee;
                code = proc.ops;
                A = proc.a;
                C = proc.b;
                locals = nl;
                pc = 0;
                break;
              }
              if (!rt._hasGlobal(A[pc - 1])) throw err(35, A[pc - 1]);
              r = rt._global(A[pc - 1]);
              if (n > 0 || typeof r === 'function') r = H.callValue(r, args, A[pc - 1]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 62: /* RAISE */
              throw err(A[pc - 1], C[pc - 1]);

            case 63: /* REDIM */
              n = A[pc - 1];
              r = subscripts(stack, sp - 2 * n, 2 * n);
              sp -= 2 * n;
              x = [];
              y = [];
              for (i = 0; i < n; i++) {
                if (r[2 * i + 1] < r[2 * i]) throw err(9);
                x.push(r[2 * i]);
                y.push(r[2 * i + 1]);
              }
              if (stack[sp - 1] instanceof BArray) {
                stack[sp - 1].redim(x, y, C[pc - 1].preserve);
              } else {
                r = new BArray(C[pc - 1].type, x, y, false);
                if (C[pc - 1].cls) r.cls = C[pc - 1].cls;
                stack[sp - 1] = r;
              }
              break;
            case 64: /* ERASE */
              x = stack[--sp];
              if (!(x instanceof BArray)) throw err(13);
              x.erase();
              break;
            case 65: /* MKARRAY */
              n = A[pc - 1];
              r = BArray.from(stack.slice(sp - n, sp), 0);
              sp -= n;
              stack[sp++] = r;
              break;
            case 66: /* FEINIT */
              r = O.enumerate(stack[--sp]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = r;
              break;
            case 67: /* FENEXT */
              x = stack[--sp];
              if (x === undefined) {
                /* The loop was never started (its header failed, or a GoTo jumped into its body): Next ends it. */
                pc = A[pc - 1];
                break;
              }
              if (x.array !== null) {
                r = x.array.data;
                if (r === null || x.index >= r.length) pc = A[pc - 1];
                else stack[sp++] = r[x.index++];
                break;
              }
              try {
                r = x.iterator.next();
              } catch (e) {
                throw H.hostError(e);
              }
              if (r.done) {
                pc = A[pc - 1];
                break;
              }
              r = r.value;
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 68: /* PRINT */
              if (A[pc - 1] === 0) rt._printItem(stack[--sp]);
              else if (A[pc - 1] === 1) rt._printItem('\t');
              else rt._printEnd();
              break;
            case 69: /* YIELD */
              status = YIELD;
              break run;
            case 70: /* END */
              thread.saidEnd = { script: proc.script, line: proc.lines[pc - 1] };
              status = ENDED;
              break run;

            case 71: /* LDFLD */
              stack[sp++] = locals[C[pc - 1]].f[A[pc - 1]];
              break;
            case 72: /* STFLD */
              locals[C[pc - 1]].f[A[pc - 1]] = stack[--sp];
              break;
            case 73: /* REFFLD */
              r = A[pc - 1];
              stack[sp++] = new Ref(locals[C[pc - 1]].f, r.slot, r.type, r.cls);
              break;
            case 74: /* REFLOCC */
              stack[sp++] = new Ref(locals, A[pc - 1], 10, C[pc - 1]);
              break;
            case 75: /* CHKTYPE */
              x = stack[sp - 1];
              if (x !== null && !A[pc - 1].has(x)) throw err(13);
              break;
            case 76: /* TYPEOF */
              x = stack[sp - 1];
              if (x === null) throw err(91);
              if (!isObjectRef(x)) throw err(424);
              stack[sp - 1] = !!A[pc - 1].has(x);
              break;

            case 77: /* ONERR */
              frame.handler = A[pc - 1] === -1 ? -2 : -1;
              thread.err.clear();
              break;
            case 78: /* ONERRGO */
              frame.handler = A[pc - 1];
              thread.err.clear();
              break;
            case 79: /* RESUME */
              if (!frame.handling) {
                /*
                 * Resume without error. The handler this Resume stands in must not be sent the error
                 * (with a plain Resume that would go round for ever), so with On Error GoTo in force
                 * it passes to the caller, as an error raised while handling does.
                 */
                if (frame.handler >= 0) frame.handling = true;
                throw err(20);
              }
              frame.handling = false;
              thread.err.clear();
              sp = frame.base;
              pc = (A[pc - 1] === 1 ? proc.next : proc.retry)[frame.errPc];
              break;
            case 80: /* RESUMEL */
              if (!frame.handling) {
                if (frame.handler >= 0) frame.handling = true;
                throw err(20);
              }
              frame.handling = false;
              thread.err.clear();
              sp = frame.base;
              pc = A[pc - 1];
              break;
            case 81: /* LDERR */
              stack[sp++] = A[pc - 1] === 1 ? thread.err.number : B.errObject;
              break;

            case 84: /* CALLM */
              frame.pc = pc;
              thread.sp = sp;
              O.callMe(rt, thread, A[pc - 1], C[pc - 1] === undefined ? -1 : C[pc - 1]);
              sp = thread.sp;
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 85: /* NEWOBJ */
              stack[sp++] = O.create(A[pc - 1]);
              break;
            case 86: /* CTORPRE */
              frame.pc = pc;
              thread.sp = sp;
              O.constructStart(rt, thread, locals[A[pc - 1]]);
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 87: /* CTORROOT */
              thread.sp = sp;
              r = O.constructHost(rt, thread, locals[A[pc - 1]], C[pc - 1]);
              sp = thread.sp;
              if (isThenable(r)) { thread.awaiting = r; thread.discard = true; status = AWAIT; break run; }
              break;
            case 88: /* CTORINIT */
              frame.pc = pc;
              thread.sp = sp;
              O.constructInit(rt, thread, locals[A[pc - 1]]);
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 89: /* ENDNEW */
              thread.sp = sp;
              O.constructEnd(rt, thread);
              break;
            case 90: /* RAISEEV */
              frame.pc = pc;
              thread.sp = sp;
              O.raiseEvent(rt, thread, frame, A[pc - 1]);
              sp = thread.sp;
              frame = frames[frames.length - 1];
              proc = frame.proc;
              code = proc.ops;
              A = proc.a;
              C = proc.b;
              locals = frame.locals;
              pc = frame.pc;
              break;
            case 91: /* STWE */
              r = A[pc - 1];
              O.storeWithEvents(rt, r, r.meSlot >= 0 ? locals[r.meSlot] : null, stack[--sp]);
              break;
            case 92: /* SPREAD */
              x = stack[sp - 1];
              if (!(x instanceof BArray) && !isObjectRef(x)) throw err(450);
              r = locals[A[pc - 1]];
              for (i = 0; i < r.length; i++) stack[sp++] = r[i];
              break;
            case 93: /* ADDCHILD */
              x = stack[--sp];
              r = O.addChild(locals[A[pc - 1].meSlot], x, A[pc - 1]);
              if (isThenable(r)) { thread.awaiting = r; thread.discard = false; status = AWAIT; break run; }
              stack[sp++] = fromHost(r);
              break;
            case 94: /* ENDLINE: no statement, so it is not counted; only a debugger has a use for it */
              if (rt.debugger !== null && rt.debugger._watching()) {
                frame.pc = pc;
                thread.sp = sp;
                if (rt.debugger._statement(thread, frame)) { pc--; status = PAUSE; break run; }
              }
              break;
            case 95: /* STOP: holds the program under a debugger; without one it does nothing */
              if (rt.debugger !== null) {
                frame.pc = pc;
                thread.sp = sp;
                if (rt.debugger._stop(thread, frame)) { status = PAUSE; break run; }
              }
              break;
            case 0: /* NOP */
              break;
            default:
              throw new Error('Unknown opcode ' + code[pc - 1]);
          }
        }
      } catch (e) {
        frame.pc = pc;
        thread.sp = sp;
        x = asRuntimeError(e);
        /*
         * On Error: the innermost frame that has error handling switched on and is not already
         * inside its handler takes the error; the frames above it are dropped. The limits of steps
         * and of time cannot be caught (the errors the engine raises for them, that is: a script may
         * raise 1001 or 1002 itself).
         */
        if (x.fatal !== true) {
          for (i = frames.length - 1; i >= 0; i--) {
            r = frames[i];
            if (r.handler !== -1 && !r.handling) break;
          }
          if (i >= 0) {
            /* Where it was raised (for Err.Source and Err.Line); the call stack is only worked out for an error nobody handles. */
            for (k = frames.length - 1; k >= 0; k--) {
              y = frames[k];
              if (y.proc.hidden) continue;
              n = Math.max(y.pc - 1, 0);
              x.script = y.proc.script;
              x.line = y.proc.lines[n];
              x.column = y.proc.cols[n];
              break;
            }
            frames.length = i + 1;
            frame = r;
            proc = frame.proc;
            code = proc.ops;
            A = proc.a;
            C = proc.b;
            locals = frame.locals;
            /* The instruction of this frame that failed: the one just executed, or the call that did not come back. */
            k = Math.max(frame.pc - 1, 0);
            sp = frame.base;
            thread.err.set(x);
            if (frame.handler === -2) {
              pc = proc.next[k];
            } else {
              frame.handling = true;
              frame.errPc = k;
              pc = frame.handler;
            }
            continue run;
          }
        }
        thread.error = locate(thread, x);
        status = FAILED;
        /* Nobody handles it: a debugger may want a look while the frames are still there. */
        if (x.fatal !== true && rt.debugger !== null && rt.debugger.pauseOnError) {
          thread.failing = true;
          status = PAUSE;
        }
        break run;
      }
    }
    frame.pc = pc;
    thread.sp = sp;
    thread.steps += chunk - budget;
    return status;
  }

  /* ---- Runtime -------------------------------------------------------- */

  /**
   * Holds loaded modules, their variables and the host's globals, and runs code.
   * See docs/specs/basic-spec.md, section 1, for the contract.
   */
  class Runtime {
    constructor(options) {
      var o = options || {};
      this.host = o.host || {};
      this.sliceMs = o.sliceMs === undefined ? 12 : o.sliceMs;
      this.maxSteps = o.maxSteps === undefined ? Infinity : o.maxSteps;
      this.maxMs = o.maxMs === undefined ? Infinity : o.maxMs;
      this.maxCallDepth = o.maxCallDepth === undefined ? 500 : o.maxCallDepth;
      this.resolveGlobal = typeof o.resolveGlobal === 'function' ? o.resolveGlobal : null;
      this.resolveType = typeof o.resolveType === 'function' ? o.resolveType : null;
      this.resolveHostClass = typeof o.resolveHostClass === 'function' ? o.resolveHostClass : null;
      /** Non-fatal findings from linking and event binding, each { message, script, line, column }. */
      this.warnings = [];
      this._warned = new Set();
      this._types = new Map();
      this._hostClasses = new Map();
      this._designers = new Map();
      var self = this;
      Object.keys(o.designers || {}).forEach(function (kind) {
        if (o.designers[kind]) self._designers.set(kind.toLowerCase(), String(o.designers[kind]));
      });
      Object.keys(o.types || {}).forEach(function (name) {
        if (typeof o.types[name] === 'function') self._types.set(name.toLowerCase(), new K.HostType(name, o.types[name]));
      });
      Object.keys(o.hostClasses || {}).forEach(function (name) {
        self._hostClasses.set(name.toLowerCase(), { name: name, def: o.hostClasses[name] });
      });
      this._globals = new Map();
      this._publics = new Map();
      this._publicTypes = new Map();
      this._units = [];
      this._pending = [];
      this._threads = new Set();
      /** The thread whose instructions are being executed right now, if any. */
      this._current = null;
      this.debugger = null;
      /** See _observed. */
      this.observer = null;
      /* Where everything prints that is not part of a run the host named. */
      this._out = printer();
      this.rnd = undefined;
      var globals = o.globals || {};
      Object.keys(globals).forEach(function (name) { self.setGlobal(name, globals[name]); });
    }

    /** Adds a compiled module. It is linked, and its module-level code run, by the next run(). */
    load(program) {
      if (!(program instanceof B.Program)) throw new TypeError('Runtime.load expects the result of BasicScript.compile');
      this._pending.push(program);
      return this;
    }

    /**
     * Links the modules loaded since the last link. On a link error the new modules are
     * dropped (the CompileError says why) and the Runtime is as it was before they were loaded.
     */
    link() {
      if (!this._pending.length) return;
      var programs = this._pending;
      this._pending = [];
      var linker = new B.Linker(this);
      var units = linker.link(programs);
      var i;
      for (i = 0; i < units.length; i++) this._units.push(units[i]);
      for (i = 0; i < linker.warnings.length; i++) this._warn(linker.warnings[i]);
    }

    /**
     * Links, then runs the module-level code of every module that has not run yet, in load order.
     * limits: { maxSteps, maxMs } for each module, in place of the Runtime's own; and run and
     * signal, as for call().
     */
    run(limits) {
      var self = this;
      try {
        this.link();
      } catch (e) {
        return Promise.reject(e);
      }
      var units = this._units.filter(function (u) { return !u.hasRun; });
      var index = 0;
      var out;
      function next(outcome) {
        if (outcome === STOPPED) return undefined;
        while (index < units.length && units[index].hasRun) index++;
        if (index >= units.length) return undefined;
        var unit = units[index++];
        unit.hasRun = true;
        return self._start(unit.init, unit.init.localInit.slice(), false, limits, out).then(next);
      }
      var begin = function (given) {
        limits = given;
        out = self._printerFor(limits);
        /* The modules of one run() are one program: a print line left open by one module stays open for the next. */
        out.runs++;
        return new Promise(function (resolve) { resolve(next(undefined)); }).then(function () {
          out.runs--;
          self._flush(out);
          return undefined;
        }, function (e) {
          out.runs--;
          try {
            self._flush(out);
          } catch (ignored) {
            /* the first error is the one to report */
          }
          throw e;
        });
      };
      return units.length ? this._observed('(module code)', limits, begin) : begin(limits);
    }

    /**
     * Calls a public Sub or Function. Arguments and result cross the host boundary as
     * JavaScript values. The call starts at once and runs until it finishes or first has to wait.
     * limits: { maxSteps, maxMs } for this call, in place of the Runtime's own. The time counts
     * from now to the end of the call, waits on the host included.
     * limits.signal, an AbortSignal, stops this call and no other: it rejects with AbortError.
     * limits.run, any value, names the call: host.print is given it with each line the call prints.
     * Both pass to the threads the call starts while it executes, such as event handlers.
     * @returns {Promise} of the function's result (undefined for a Sub)
     */
    call(name, args, limits) {
      var proc;
      var locals;
      try {
        this.link();
        proc = this._procedure(name);
        if (proc === null) throw err(35, String(name));
        locals = bindDynamic(proc, (args || []).map(fromHost), null);
      } catch (e) {
        if (e instanceof B.RuntimeError && e.script === undefined && proc) {
          e.script = proc.script;
          e.line = proc.line;
        }
        return Promise.reject(e);
      }
      var self = this;
      return this._observed(proc.title, limits, function (given) {
        return self._start(proc, locals, false, given).then(function (outcome) {
          return outcome === STOPPED ? undefined : outcome;
        });
      });
    }

    /** Is there a public procedure of that name, among linked modules or those waiting to be linked? */
    has(name) {
      var key = String(name).toLowerCase();
      var symbol = this._publics.get(key);
      if (symbol) return symbol.kind === 'proc';
      return this._pending.some(function (program) {
        return program.module.procs.some(function (p) { return p.name && !p.isPrivate && p.name.toLowerCase() === key; });
      });
    }

    /** Makes a value visible to scripts under a name (looked up without regard to case). */
    setGlobal(name, value) {
      this._globals.set(String(name).toLowerCase(), { name: String(name), value: value });
    }

    /**
     * Stops everything in flight: each pending run() and call() rejects with BasicScript.AbortError.
     * Code that is waiting stops now; code that is executing stops at its next look at the clock.
     */
    abort() {
      var self = this;
      Array.from(this._threads).forEach(function (thread) { self._abort(thread); });
    }

    /**
     * The gate: asks the host whether a script may do something outside itself, before it is done.
     * The engine has no object that acts outside. An object of the host that does (one that reads a
     * file, runs a program or sends to an address) calls this first, at once when the script calls
     * it, and returns the promise (or one that follows from it) to the script, which waits.
     *
     * The host is asked through host.allow(act), with act = { kind, target, script, line }: what kind
     * of act, on what, and the script and line it comes from. Only the answer true, given at once or
     * as a promise, lets the act go on. Any other answer, and an allow that fails, refuse it, and
     * the script gets error 70, Permission denied, which it can handle. A host without allow has
     * no gate: nothing is asked and everything goes on.
     *
     * The engine remembers no answer: it asks every time. While a script waits for the answer its
     * limit of time does not run.
     * @returns {Promise} that resolves when the act is allowed, and rejects with error 70 when not
     */
    ask(kind, target) {
      var self = this;
      var thread = this._current;
      var began = now();
      var act = { kind: String(kind), target: String(target), script: undefined, line: undefined };
      var reason = '';
      if (thread !== null) thread.asking++;
      /* A moment later the script is waiting, and its frames say where it is. */
      return Promise.resolve().then(function () {
        if (thread !== null) {
          var at = position(thread);
          act.script = at.script;
          act.line = at.line;
        }
        /* A host that gives no gate has none. */
        if (typeof self.host.allow !== 'function') return true;
        return self.host.allow(act);
      }).then(function (answer) {
        return answer === true;
      }, function (e) {
        reason = 'the host could not answer (' + (e && e.message ? e.message : String(e)) + ')';
        return false;
      }).then(function (allowed) {
        if (thread !== null) {
          thread.asking--;
          if (thread.left !== null) thread.left += now() - began;
          else if (thread.deadline !== Infinity) thread.deadline += now() - began;
          self._arm(thread);
        }
        if (!allowed) throw err(70, act.kind + ' ' + act.target + (reason ? ': ' + reason : ''));
      });
    }

    /* ---- Objects (docs/specs/basic-spec-objects.md, sections 9 and 10) ---- */

    /**
     * Runs a few instructions as a thread of their own; resolves to what they leave on the stack
     * (if leaves is true), converted for the host unless raw is true.
     */
    _evaluate(instructions, leaves, raw, limits) {
      try {
        this.link();
      } catch (e) {
        return Promise.reject(e);
      }
      var proc = O.stub(instructions.concat(leaves ? [[OP.STLOC, 0], [OP.RET, 0]] : [[OP.RET, -1]]), 1);
      return this._start(proc, proc.localInit.slice(), raw, limits).then(function (outcome) {
        return outcome === STOPPED ? undefined : outcome;
      });
    }

    _class(name) {
      var symbol = this._publicTypes.get(String(name).toLowerCase());
      return symbol && symbol.kind === 'class' ? symbol.def : null;
    }

    _construct(cls, instance, args) {
      var code = [[OP.CONST, instance]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.CALLM, cls.ctor, (args || []).length]);
      code.push([OP.ENDNEW]);
      /* The host gets the instance itself, also when it has a host base object (which hostObjectOf gives). */
      var self = this;
      return this._observed('New ' + cls.name, undefined, function (limits) { return self._evaluate(code, true, true, limits); });
    }

    /** New className(args): resolves to the instance. */
    create(className, args) {
      var cls;
      try {
        this.link();
        cls = this._class(className);
        if (cls === null) throw err(438, 'there is no public class \'' + className + '\'');
        if (cls.mustInherit) throw err(429, '\'' + cls.name + '\' is MustInherit');
        if (cls.ctorAccess !== K.PUBLIC) throw err(429, 'Sub New of \'' + cls.name + '\' is not Public');
        return this._construct(cls, O.newInstance(cls), args);
      } catch (e) {
        return Promise.reject(e);
      }
    }

    /**
     * Like create, but the instance takes hostObject as its host base object instead of asking
     * the host class to create one (for a host that makes the object first). Resolves to the instance.
     */
    adopt(className, hostObject, args) {
      var cls;
      var instance;
      try {
        this.link();
        cls = this._class(className);
        if (cls === null) throw err(438, 'there is no public class \'' + className + '\'');
        if (cls.mustInherit) throw err(429, '\'' + cls.name + '\' is MustInherit');
        if (cls.ctorAccess !== K.PUBLIC) throw err(429, 'Sub New of \'' + cls.name + '\' is not Public');
        if (!cls.hostClass) throw err(429, '\'' + cls.name + '\' is not built on a host class, so it cannot adopt a host object');
        instance = O.newInstance(cls);
        O.link(instance, hostObject);
        return this._construct(cls, instance, args);
      } catch (e) {
        return Promise.reject(e);
      }
    }

    /** The Page and Control blocks of the linked modules, in source order: [{ kind, name, base }]. */
    designerClasses() {
      var found = [];
      this._units.forEach(function (unit) {
        unit.classes.forEach(function (cls) {
          if (cls.designer) found.push({ kind: cls.designer, name: cls.name, base: cls.baseName });
        });
      });
      return found;
    }

    _instance(value) {
      var x = fromHost(value);
      if (!(x instanceof Instance)) throw err(x === null ? 91 : 438, 'not an instance of a script class');
      return x;
    }

    /* The member of a script class instance that the host names, if that is what it has: to know whether using it runs script code. */
    _member(object, name) {
      if (this.observer === null) return null;
      var x = fromHost(object);
      return x instanceof Instance ? x.cls.members.get(String(name).toLowerCase()) || null : null;
    }

    _publicField(instance, name) {
      var member = instance.cls.members.get(String(name).toLowerCase());
      if (!member || member.kind !== 'field' || member.access !== K.PUBLIC) throw err(438, String(name));
      return member.symbol;
    }

    /** The names of the instance's public fields, those of its base classes first. */
    fieldNames(instance) {
      var cls = this._instance(instance).cls;
      if (!cls.publicFields) {
        cls.publicFields = [];
        cls.members.forEach(function (member) {
          if (member.kind === 'field' && member.access === K.PUBLIC) cls.publicFields.push(member.name);
        });
      }
      return cls.publicFields.slice();
    }

    /**
     * The public members of an object of a script class, and its Automatable Subs whatever
     * their access, those of its base classes first:
     * [{ name, kind, type, parameters, canRead, canWrite, isAutomatable, access }]. "kind" is 'field', 'property',
     * 'method' or 'event'. "type" is the name of the declared type: of a field, of what a
     * property or a Function gives, 'Variant' where none is said, '' for a Sub and an event;
     * an array has '()' after it. "parameters" is how many arguments it takes. "isAutomatable"
     * is true for a Sub declared Automatable: one meant to be called from outside, which
     * invoke() calls whatever its access. "access" is 'Public', or for such a Sub also
     * 'Protected' or 'Private'. Constants and
     * the members of a host base object are not listed. No script code runs.
     */
    members(object) {
      var cls = this._instance(object).cls;
      var list = [];
      function typeName(type, typeCls, isArray) {
        var name = typeCls ? typeCls.name : B.typeNames[type];
        return isArray ? name + '()' : name;
      }
      function isPublic(accessor) {
        return !!accessor && accessor.access === K.PUBLIC;
      }
      cls.members.forEach(function (member) {
        var item = { name: member.name, kind: member.kind, type: '', parameters: 0, canRead: false, canWrite: false, isAutomatable: false, access: K.accessNames[K.PUBLIC] };
        if (member.kind === 'field') {
          if (member.access !== K.PUBLIC) return;
          item.type = typeName(member.symbol.type, member.symbol.cls, member.symbol.isArray);
          item.canRead = true;
          item.canWrite = true;
        } else if (member.kind === 'property') {
          var get = isPublic(member.get) ? member.get.proc : null;
          var put = isPublic(member['let']) ? member['let'].proc : (isPublic(member.set) ? member.set.proc : null);
          if (!get && !put) return;
          // Property Let and Set take the new value as their last parameter.
          var value = put ? put.params[put.params.length - 1] : null;
          item.type = get ? typeName(get.returnType, get.returnCls, false) : typeName(value.type, value.cls, false);
          item.parameters = get ? get.params.length : put.params.length - 1;
          item.canRead = !!get;
          item.canWrite = !!put;
        } else if (member.kind === 'method') {
          if ((member.access !== K.PUBLIC && !member.automatable) || member.proc.hidden) return;
          item.type = member.isFunction ? typeName(member.proc.returnType, member.proc.returnCls, false) : '';
          item.parameters = member.proc.params.length;
          item.isAutomatable = !!member.automatable;
          item.access = K.accessNames[member.access];
        } else if (member.kind === 'event') {
          item.parameters = member.params.length;
        } else {
          return;
        }
        list.push(item);
      });
      return list;
    }

    /** The value of a public field, now. No script code runs. */
    peek(instance, fieldName) {
      var x = this._instance(instance);
      return H.toHost(x.f[this._publicField(x, fieldName).slot]);
    }

    /** Assigns a public field, with the conversions of its declared type (an object as by Set). No script code runs. */
    poke(instance, fieldName, value) {
      var x = this._instance(instance);
      var symbol = this._publicField(x, fieldName);
      var v = fromHost(value);
      O.storeField(this, x, symbol, v, !symbol.isArray && isObjectRef(v));
    }

    /** Calls a public method of an object, or an Automatable Sub whatever its access; resolves to its result. */
    invoke(object, name, args) {
      var target = fromHost(object);
      var how = access(name, false);
      var member = target instanceof Instance ? target.cls.members.get(how.key) : null;
      /* An Automatable Sub is meant to be called from outside: it is called as the class that declared it would call it. */
      if (member && member.kind === 'method' && member.automatable) how.from = member.origin || member.owner;
      var code = [[OP.CONST, target]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.MEMGET, how, (args || []).length]);
      var self = this;
      return this._observed(String(name), undefined, function (limits) { return self._evaluate(code, true, false, limits); });
    }

    /** Reads a public field or property (with args: a property that takes parameters, or an element). */
    get(object, name, args) {
      var code = [[OP.CONST, fromHost(object)]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.MEMGET, access(name, false), args ? args.length : -1]);
      var self = this;
      var member = this._member(object, name);
      var procedure = member && (member.kind === 'property' ? member.get : member.kind !== 'field' && member.kind !== 'event');
      if (!procedure) return this._evaluate(code, true);
      return this._observed(member.kind === 'property' ? 'Get ' + member.name : member.name, undefined, function (limits) { return self._evaluate(code, true, false, limits); });
    }

    _assign(object, name, value, args, isSet) {
      var code = [[OP.CONST, fromHost(object)]];
      (args || []).forEach(function (arg) { code.push([OP.CONST, fromHost(arg)]); });
      code.push([OP.CONST, fromHost(value)]);
      if (args && args.length) code.push([OP.MEMLET, access(name, isSet), args.length]);
      else code.push([OP.MEMSET, access(name, isSet)]);
      var self = this;
      var member = this._member(object, name);
      /* With arguments, an element of what Property Get gives may be what is assigned. */
      var procedure = member && member.kind === 'property' && ((isSet ? member.set : member['let']) || member.get);
      if (!procedure) return this._evaluate(code, false);
      return this._observed((isSet && member.set ? 'Set ' : member['let'] ? 'Let ' : 'Get ') + member.name, undefined, function (limits) { return self._evaluate(code, false, false, limits); });
    }

    /** object.name = value (Property Let). */
    set(object, name, value, args) {
      return this._assign(object, name, value, args, false);
    }

    /** Set object.name = value (Property Set). */
    setObject(object, name, value, args) {
      return this._assign(object, name, value, args, true);
    }

    /** Does the object have a public member of that name, or an Automatable Sub? Synchronous; hooks of host objects are not asked. */
    hasMember(object, name) {
      var x = fromHost(object);
      var key = String(name).toLowerCase();
      if (x === null || !isObjectRef(x)) return false;
      if (x instanceof Instance) {
        var member = x.cls.members.get(key);
        if (member) return member.kind !== 'event' && (member.access === K.PUBLIC || (member.kind === 'method' && !!member.automatable));
        return x.host !== null && H.findMember(x.host, String(name)) !== undefined;
      }
      if (x instanceof B.Collection) return /^(add|item|count|remove)$/.test(key);
      if (x instanceof B.Dictionary) return /^(add|item|exists|remove|removeall|count|keys|items|comparemode)$/.test(key);
      return H.findMember(x, String(name)) !== undefined;
    }

    /** What TypeName gives for the value. */
    typeName(value) {
      return B.typeName(fromHost(value));
    }

    /** Is the object an instance of the class (or a class derived from it), of a class implementing the interface, or of the host type? */
    isInstance(object, typeName) {
      var x = fromHost(object);
      var key = String(typeName).toLowerCase();
      if (x === null || !isObjectRef(x)) return false;
      var symbol = this._publicTypes.get(key);
      if (symbol && (symbol.kind === 'class' || symbol.kind === 'interface')) return symbol.def.has(x);
      if (key === 'object') return true;
      var native = B.natives.get(key);
      if (native) return native.has(x);
      if (x instanceof Instance && x.cls.hostClass && x.cls.hostClass.name.toLowerCase() === key) return true;
      var type = this._hostType(String(typeName));
      return type !== null && type.has(x);
    }

    /** The items of a Collection, or the keys of a Dictionary, as a JavaScript array. */
    toArray(collection) {
      if (collection instanceof B.Collection) return collection.items.map(H.toHost);
      if (collection instanceof B.Dictionary) return collection.keyList().map(H.toHost);
      throw err(13, 'toArray needs a Collection or a Dictionary');
    }

    _variable(name) {
      this.link();
      var symbol = this._publics.get(String(name).toLowerCase());
      if (!symbol || symbol.kind !== 'var') throw err(438, 'there is no public variable \'' + name + '\'');
      return symbol;
    }

    /** The value of a public module-level variable, now. No script code runs. */
    peekVariable(name) {
      var symbol = this._variable(name);
      return H.toHost(symbol.arr[symbol.idx]);
    }

    /** Assigns a public module-level variable, with the conversions of its declared type. No script code runs. */
    pokeVariable(name, value) {
      var symbol = this._variable(name);
      var x = fromHost(value);
      if (symbol.isArray) {
        if (!(x instanceof BArray)) throw err(13);
        symbol.arr[symbol.idx].assign(x);
      } else if (isObjectRef(x)) {
        if (symbol.type !== 0 && symbol.type !== 10) throw err(13);
        O.checkClass(symbol.cls || null, x);
        if (symbol.withEvents) O.storeWithEvents(this, { arr: symbol.arr, idx: symbol.idx, name: symbol.name, handlers: symbol.handlers || [] }, null, x);
        else symbol.arr[symbol.idx] = x;
      } else {
        symbol.arr[symbol.idx] = coerce(symbol.type, x);
      }
    }

    /** Resolves to the value of a public module-level variable. */
    getVariable(name) {
      var self = this;
      return new Promise(function (resolve) { resolve(self.peekVariable(name)); });
    }

    /** Assigns a public module-level variable. */
    setVariable(name, value) {
      var self = this;
      return new Promise(function (resolve) { resolve(self.pokeVariable(name, value)); });
    }

    /** Is there a public class of that name, among linked modules or those waiting to be linked? */
    hasClass(name) {
      var key = String(name).toLowerCase();
      var symbol = this._publicTypes.get(key);
      if (symbol) return symbol.kind === 'class';
      return this._pending.some(function (program) {
        return program.module.classes.some(function (c) { return c.name && !c.isPrivate && c.name.toLowerCase() === key; });
      });
    }

    /** The names of the public classes the loaded modules define. */
    classNames() {
      var names = [];
      this._publicTypes.forEach(function (symbol) {
        if (symbol.kind === 'class') names.push(symbol.def.name);
      });
      this._pending.forEach(function (program) {
        program.module.classes.forEach(function (c) {
          if (c.name && !c.isPrivate && names.indexOf(c.name) < 0) names.push(c.name);
        });
      });
      return names;
    }

    /** The host base object of an instance of a class built on a host class; null for any other value. */
    hostObjectOf(instance) {
      if (instance instanceof Instance) return instance.host;
      return fromHost(instance) instanceof Instance ? instance : null;
    }

    /** The script instance a host base object belongs to, or null. */
    scriptObjectOf(hostObject) {
      if (hostObject instanceof Instance) return hostObject;
      var x = fromHost(hostObject);
      return x instanceof Instance ? x : null;
    }

    /** The members of the instance's host base object have changed: subscribes its member_Event handlers afresh. */
    rebind(instance) {
      var x = fromHost(instance);
      if (x instanceof Instance) O.rebind(this, x);
    }

    /**
     * Runs a handler procedure for an event that a host object raised, as a thread of its own.
     * When the event is no part of a named run, a host that has handle(info, start) starts it:
     * info = { event, procedure, script, runtime }, and start(limits), with limits as for call(),
     * runs the handler and gives its promise, which handle returns or one that follows from it.
     */
    _handle(me, handler, args) {
      var proc = O.handlerProc(me, handler);
      var locals;
      try {
        locals = bindDynamic(proc, args.map(fromHost), null);
        if (proc.meSlot >= 0) locals[proc.meSlot] = me;
      } catch (e) {
        if (e instanceof B.RuntimeError && e.script === undefined) {
          e.script = proc.script;
          e.line = proc.line;
        }
        return Promise.reject(e);
      }
      var self = this;
      function start(limits) {
        return self._start(proc, locals, false, limits).then(function (outcome) {
          return outcome === STOPPED ? undefined : outcome;
        });
      }
      var named = this._current !== null && this._current.out.run !== undefined;
      if (named || typeof this.host.handle !== 'function') return start();
      var info = { event: handler.name, procedure: proc.title, script: proc.script, runtime: this };
      try {
        return Promise.resolve(H.callHost(this.host.handle, this.host, [info, start]));
      } catch (e) {
        return Promise.reject(e);
      }
    }

    /* ---- Used by the compiler and the virtual machine ---- */

    /** Records a warning once, and tells the host. */
    _warn(warning) {
      var key = warning.script + ':' + warning.line + ':' + warning.message;
      if (this._warned.has(key)) return;
      this._warned.add(key);
      this.warnings.push(warning);
      if (typeof this.host.warn === 'function') {
        try {
          this.host.warn(warning);
        } catch (e) {
          /* a warning must not stop the program */
        }
      }
    }

    /** The host type of that name (options types and resolveType), or null. */
    _hostType(name) {
      var key = String(name).toLowerCase();
      var type = this._types.get(key);
      if (type) return type;
      if (this.resolveType === null) return null;
      var test = H.callHost(this.resolveType, undefined, [name]);
      if (typeof test !== 'function') return null;
      type = new K.HostType(name, test);
      this._types.set(key, type);
      return type;
    }

    /** The default base class of a Page or Control block (option designers), or null. */
    _designerBase(kind) {
      return this._designers.get(String(kind).toLowerCase()) || null;
    }

    /** Tells the host that script state may have changed: a thread has finished, failed, or is waiting for a promise. */
    _activity() {
      if (typeof this.host.activity !== 'function') return;
      try {
        this.host.activity();
      } catch (e) {
        /* the host's redraw must not disturb the script */
      }
    }

    /* A script ran End: the host is told once, before the call that ran it settles. */
    _ended(thread) {
      if (typeof this.host.ended !== 'function') return;
      try {
        this.host.ended({ runtime: this, run: thread.out.run, script: thread.saidEnd.script, line: thread.saidEnd.line });
      } catch (e) {
        /* what the host does about it must not change how the script ended */
      }
    }

    /** The host class of that name (options hostClasses and resolveHostClass) as { name, def }, or null. */
    _hostClass(name) {
      var entry = this._hostClasses.get(String(name).toLowerCase());
      if (entry) return entry;
      if (this.resolveHostClass === null) return null;
      var def = H.callHost(this.resolveHostClass, undefined, [name]);
      return def !== null && typeof def === 'object' ? { name: name, def: def } : null;
    }

    _hasGlobal(name) {
      if (this._globals.has(String(name).toLowerCase())) return true;
      return this.resolveGlobal !== null && this.resolveGlobal(name) !== B.noSuchMember;
    }

    _global(name) {
      var entry = this._globals.get(name.toLowerCase());
      if (entry) return entry.value;
      if (this.resolveGlobal !== null) {
        var value = H.callHost(this.resolveGlobal, undefined, [name]);
        if (value !== B.noSuchMember) return value;
      }
      throw err(424, name);
    }

    _procedure(name) {
      var symbol = this._publics.get(String(name).toLowerCase());
      return symbol && symbol.kind === 'proc' ? symbol.proc : null;
    }

    /**
     * Where a run or a call that starts now prints. One named as the run it starts within is part
     * of that run, and shares its line.
     */
    _printerFor(limits) {
      var within = this._current !== null ? this._current.out : this._out;
      if (limits && limits.run !== undefined && limits.run !== within.run) return printer(limits.run);
      return within;
    }

    /** Where the code that is executing prints. */
    _printing() {
      return this._current !== null ? this._current.out : this._out;
    }

    _printItem(value) {
      this._printing().line += value === Null ? 'Null' : B.toStr(value);
    }

    _printEnd(out) {
      var to = out || this._printing();
      var line = to.line;
      to.line = '';
      if (typeof this.host.print !== 'function') return;
      H.callHost(this.host.print, this.host, to.run === undefined ? [line] : [line, to.run]);
    }

    /** Ends a print line that was left open, once nothing is running any more. */
    _flush(out) {
      if (out.threads === 0 && out.runs === 0 && out.line !== '') this._printEnd(out);
    }

    /** Prints a whole line (MsgBox without a host dialog). */
    printLine(text) {
      this._printing().line += text;
      this._printEnd();
    }

    /*
     * A run the host starts with run, create, adopt or invoke goes through runtime.observer, if
     * one is set: observer({ call }, limits, start), where start(more) begins it with those limits
     * added. link.js sets it, so that a debugger's front end hears of the run. What the host calls
     * while a script is executing belongs to that script's run.
     */
    _observed(call, limits, start) {
      var with_ = function (more) { return start(Object.assign({}, limits, more)); };
      if (this.observer === null || (limits && limits.observed)) return start(limits);
      var parent = this._current;
      if (parent !== null && parent.out.run !== undefined) return with_({ run: parent.out.run });
      return this.observer({ call: call }, limits, with_);
    }

    _start(proc, locals, raw, limits, out) {
      var thread = new Thread();
      var parent = this._current;
      thread.out = out || this._printerFor(limits);
      thread.out.threads++;
      var signals = parent !== null && parent.signals !== null ? parent.signals.slice() : [];
      if (limits && limits.signal) signals.push(limits.signal);
      thread.raw = raw === true;
      thread.maxSteps = limits && limits.maxSteps !== undefined ? limits.maxSteps : this.maxSteps;
      thread.maxMs = limits && limits.maxMs !== undefined ? limits.maxMs : this.maxMs;
      thread.deadline = thread.maxMs === Infinity ? Infinity : now() + thread.maxMs;
      if (this.debugger !== null && this.debugger.paused) this._freeze(thread);
      thread.frames.push(new Frame(proc, locals, 0));
      this._threads.add(thread);
      var promise = new Promise(function (resolve, reject) {
        thread.resolve = resolve;
        thread.reject = reject;
      });
      if (signals.length) this._watchSignals(thread, signals);
      this._pump(thread);
      return promise;
    }

    /** Stops the thread when one of the signals is aborted, at once if one is already. */
    _watchSignals(thread, signals) {
      var self = this;
      thread.signals = signals;
      thread.onAbort = function () { self._abort(thread); };
      signals.forEach(function (signal) {
        if (signal.aborted) thread.aborted = true;
        else signal.addEventListener('abort', thread.onAbort);
      });
    }

    /*
     * While a debugger holds a thread no limit of time runs, for any thread: another may be
     * waiting for the held one, and would fail while a person looks at it.
     */
    _freeze(thread) {
      if (thread.deadline === Infinity) return;
      thread.left = thread.deadline - now();
      thread.deadline = Infinity;
      if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
    }

    _stopClock() {
      var self = this;
      this._threads.forEach(function (thread) { self._freeze(thread); });
    }

    _startClock() {
      var self = this;
      this._threads.forEach(function (thread) {
        if (thread.left === null) return;
        thread.deadline = now() + thread.left;
        thread.left = null;
        self._arm(thread);
      });
    }

    _abort(thread) {
      thread.aborted = true;
      if (!thread.running) this._finish(thread, ABORTED);
    }

    /** Runs slices of a thread until it finishes or has to wait; then arranges to be called again. */
    _pump(thread) {
      var self = this;
      if (thread.finished) return;
      if (thread.aborted) {
        this._finish(thread, ABORTED);
        return;
      }
      if (thread.failing) {
        this._finish(thread, FAILED);
        return;
      }
      if (thread.pendingError === null && now() >= thread.deadline) thread.pendingError = timeLimit(thread);
      thread.running = true;
      var status;
      var outer = this._current;
      this._current = thread;
      try {
        status = execute(this, thread);
      } catch (e) {
        thread.error = e;
        status = FAILED;
      }
      this._current = outer;
      thread.running = false;
      if (thread.aborted && (status === YIELD || status === AWAIT)) status = ABORTED;
      if (status === PAUSE) {
        this.debugger._hold(thread);
      } else if (status === YIELD) {
        later(function () { self._pump(thread); });
      } else if (status === AWAIT) {
        var awaited = thread.awaiting;
        thread.awaiting = null;
        this._activity();
        thread.waiting = true;
        this._arm(thread);
        awaited.then(function (value) {
          if (thread.finished) return;
          thread.waiting = false;
          if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
          try {
            if (!thread.discard) thread.stack[thread.sp++] = fromHost(value);
          } catch (e) {
            thread.pendingError = e;
          }
          self._pump(thread);
        }, function (reason) {
          if (thread.finished) return;
          thread.waiting = false;
          if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
          thread.pendingError = H.hostError(reason);
          self._pump(thread);
        });
      } else {
        this._finish(thread, status);
      }
    }

    /**
     * Sets the timer that ends a wait at the thread's limit of time: when it waits for the host,
     * has a limit, and is not waiting for an answer of the gate. What the host was asked for is
     * then no longer waited for.
     */
    _arm(thread) {
      var self = this;
      if (thread.finished || !thread.waiting || thread.timer !== null || thread.asking > 0 || thread.deadline === Infinity) return;
      thread.timer = setTimeout(function () {
        thread.timer = null;
        if (thread.finished || !thread.waiting) return;
        if (thread.asking > 0) return;
        thread.error = locate(thread, timeLimit(thread));
        self._finish(thread, FAILED);
      }, Math.max(0, thread.deadline - now()));
    }

    _finish(thread, status) {
      if (thread.finished) return;
      thread.finished = true;
      if (thread.timer !== null) { clearTimeout(thread.timer); thread.timer = null; }
      this._threads.delete(thread);
      thread.out.threads--;
      if (thread.signals !== null) {
        thread.signals.forEach(function (signal) { signal.removeEventListener('abort', thread.onAbort); });
      }
      if (this.debugger !== null) this.debugger._gone(thread);
      if (status === ENDED) {
        /* End stops the whole program: everything else in flight ends normally too. */
        var self = this;
        Array.from(this._threads).forEach(function (other) {
          other.aborted = true;
          if (!other.running) self._finish(other, ENDED);
          else other.ended = true;
        });
      }
      var flushError = null;
      try {
        this._flush(thread.out);
      } catch (e) {
        flushError = e;
      }
      var result;
      if (status === DONE) {
        try {
          result = thread.raw ? thread.result : H.toHost(thread.result);
        } catch (e) {
          thread.error = locate(thread, e);
          status = FAILED;
        }
      }
      this._activity();
      if (thread.saidEnd !== null) this._ended(thread);
      if (status === FAILED) thread.reject(thread.error);
      else if (flushError) thread.reject(flushError);
      else if (status === DONE) thread.resolve(result);
      else if (status === ENDED || thread.ended) thread.resolve(STOPPED);
      else thread.reject(new B.AbortError());
    }
  }

  /* ---- Debugger ------------------------------------------------------- */

  /** The most entries of an array or a collection that are listed, and characters of a text that are shown. */
  var LISTED = 200;
  var SHOWN = 200;

  /**
   * Holds threads at breakpoints, after steps and on errors nobody handles, and tells what they
   * hold. Made by runtime.debug(); a Runtime without one runs as it always did.
   *
   *   var debug = runtime.debug({ pause: function (at) {...}, resume: function () {...}, pauseOnError: true });
   *   debug.breakpoints('Main.bas', [3, 7])     the lines to stop at; gives the lines that will be used
   *   debug.pause()                             stop at the next statement
   *   debug.resume() / stepInto() / stepOver() / stepOut()
   *
   * options.pause is called with a Pause while a thread is held; it stays held until one of the
   * methods above is called, or runtime.abort(). While a thread is held no thread's maxMs runs.
   * A thread that is held because of an error fails with it when it goes on, however it goes on.
   * Without options.pause nobody could let a held thread go on, so each goes on at once.
   *
   * With one thread held at a time, options.pause is called for the one held first, and for the
   * next when that one goes on. With options.each it is called for every thread as it is held, and
   * the host lets each go on through its Pause. options.resume is given the Pause that is over.
   *
   * A Pause is { reason: 'breakpoint'|'step'|'pause'|'stop' (a Stop statement)|'error', run, script, line, stack: [{ procedure,
   * script, line }], error }, innermost first; run is what call() or run() was given. It has
   *   resume() / stepInto() / stepOver() / stepOut()   for its own thread; nothing once that went on
   *   variables(frame)      [{ scope: 'Locals'|'Me'|'Module', items: [variable] }] of stack[frame]
   *   lookup(frame, name)   the variable that name stands for there, or null
   *   expand(ref)           the parts of a variable that has one
   * where a variable is { name, value: its description as text, type, ref: a number or null }.
   * Looking runs no script code and calls no property of the host.
   */
  class Debugger {
    constructor(rt, options) {
      var o = options || {};
      this.runtime = rt;
      this.onPause = typeof o.pause === 'function' ? o.pause : function (at) { at.resume(); };
      this.onResume = typeof o.resume === 'function' ? o.resume : function () {};
      this.pauseOnError = o.pauseOnError !== false;
      this.each = o.each === true;
      this._points = new Map();        // script -> Set of lines
      this._count = 0;
      this._wanted = false;            // pause at the next statement
      this._pausing = new Set();       // the runs to be held at their next statement
      this._stepping = new Set();      // the threads with a step under way
      this._held = [];                 // the threads that are paused, the one held first first
      this._refs = [];                 // where _describe puts the parts of what it describes
    }

    /** The lines of a script that the program can be held on (statements, and the ends of procedures), in order. The script must be linked. */
    lines(script) {
      var found = new Set();
      this.runtime._units.forEach(function (unit) {
        if (unit.name !== script) return;
        (unit.code || []).forEach(function (proc) {
          for (var i = 0; i < proc.ops.length; i++) if (proc.ops[i] === OP.STMT || proc.ops[i] === OP.ENDLINE) found.add(proc.lines[i]);
        });
      });
      return Array.from(found).sort(function (a, b) { return a - b; });
    }

    /**
     * Sets the breakpoints of one script, in place of those it had. A line on which nothing starts
     * moves to the next one on which something does.
     * @returns the lines in use, for each line asked for; null for one that nothing follows
     */
    breakpoints(script, lines) {
      var all = this.lines(script);
      var used = (lines || []).map(function (line) {
        if (!all.length) return line;          // not linked yet: taken as written
        var at = all.find(function (l) { return l >= line; });
        return at === undefined ? null : at;
      });
      var set = new Set(used.filter(function (l) { return l !== null; }));
      if (set.size) this._points.set(script, set);
      else this._points.delete(script);
      this._count = this._points.size;
      return used;
    }

    /** Holds whatever runs next; with a run, only that one, and nothing if it is not in flight. */
    pause(run) {
      if (run === undefined) this._wanted = true;
      else if (Array.from(this.runtime._threads).some(function (t) { return t.out.run === run; })) this._pausing.add(run);
    }

    /* These four act on the thread held first; a Pause has the same four for its own. */
    resume() {
      this._go(this._held[0], null);
    }

    stepInto() {
      this._go(this._held[0], 'into');
    }

    stepOver() {
      this._go(this._held[0], 'over');
    }

    stepOut() {
      this._go(this._held[0], 'out');
    }

    get paused() {
      return this._held.length > 0;
    }

    _go(thread, kind) {
      var index = this._held.indexOf(thread);
      if (index < 0) return;
      this._held.splice(index, 1);
      this._unstep(thread);
      if (kind !== null && !thread.failing) {
        var frame = thread.frames[thread.frames.length - 1];
        thread.step = { kind: kind, depth: thread.frames.length, frame: frame, line: frame.dbgLine, pc: frame.dbgPc };
        this._stepping.add(thread);
      }
      if (this._held.length === 0) this.runtime._startClock();
      var rt = this.runtime;
      later(function () { rt._pump(thread); });
      this._over(thread);
      var self = this;
      if (!this.each && index === 0 && this._held.length) later(function () { self._show(self._held[0]); });
    }

    /** A held thread is held no longer: tells the host, if it was told of the pause. */
    _over(thread) {
      var at = thread.at;
      thread.at = null;
      if (at !== null) this.onResume(at);
    }

    _unstep(thread) {
      thread.step = null;
      this._stepping.delete(thread);
    }

    _watching() {
      return this._count > 0 || this._wanted || this._pausing.size > 0 || this._stepping.size > 0;
    }

    /** Called before a statement runs; true holds the thread there. */
    _statement(thread, frame) {
      var proc = frame.proc;
      if (proc.hidden) return false;
      var pc = frame.pc - 1;
      /* The statement a held thread was stopped before, coming round again as it goes on. */
      if (thread.skip === frame && thread.skipPc === pc) {
        thread.skip = null;
        thread.heldAt = pc;
        return false;
      }
      var line = proc.lines[pc];
      /* A line is arrived at when it was not the one before, or the program went back: a loop on one line. */
      var arrived = frame.dbgLine !== line || pc <= frame.dbgPc;
      frame.dbgLine = line;
      frame.dbgPc = pc;
      var reason = null;
      var step = thread.step;
      var points = this._points.get(proc.script);
      var asked = this._pausing.has(thread.out.run);
      if (this._wanted || asked) reason = 'pause';
      else if (arrived && points && points.has(line)) reason = 'breakpoint';
      else if (step !== null) {
        var depth = thread.frames.length;
        var moved = frame !== step.frame || line !== step.line || pc <= step.pc;
        if (step.kind === 'into' ? moved : step.kind === 'over' ? depth < step.depth || (depth === step.depth && moved) : depth < step.depth) reason = 'step';
        /* Still on the way: remember how far, so that coming back to the line counts. */
        else if (frame === step.frame) step.pc = pc;
      }
      if (reason === null) return false;
      /* One pause answers both askings: the one for this run, and the one for whatever runs next. */
      if (asked) this._pausing.delete(thread.out.run);
      this._wanted = false;
      this._unstep(thread);
      thread.reason = reason;
      thread.skip = frame;
      thread.skipPc = pc;
      return true;
    }

    /** A Stop statement was reached; true holds the thread after it. */
    _stop(thread, frame) {
      var proc = frame.proc;
      var at = frame.pc - 2;          // the statement: its STMT comes right before STOP
      var held = thread.heldAt;
      thread.heldAt = null;
      /* A breakpoint or a step held it on this very statement a moment ago. */
      if (proc.hidden || held === at) return false;
      frame.dbgLine = proc.lines[at];
      frame.dbgPc = at;
      this._unstep(thread);
      thread.reason = 'stop';
      return true;
    }

    _hold(thread) {
      if (thread.failing) thread.reason = 'error';
      this._held.push(thread);
      if (this._held.length === 1) this.runtime._stopClock();
      if (this.each || this._held.length === 1) this._show(thread);
    }

    /** A thread that ended, or was stopped. */
    _gone(thread) {
      this._unstep(thread);
      if (thread.out.threads === 0) this._pausing.delete(thread.out.run);
      var index = this._held.indexOf(thread);
      if (index < 0) return;
      this._held.splice(index, 1);
      if (this._held.length === 0) this.runtime._startClock();
      this._over(thread);
      if (!this.each && index === 0 && this._held.length) this._show(this._held[0]);
    }

    _show(thread) {
      var self = this;
      /* It may have gone on, or been stopped, since this was arranged. */
      if (!thread || thread.at !== null || this._held.indexOf(thread) < 0) return;
      var refs = [];
      var frames = thread.frames.filter(function (f) { return !f.proc.hidden; }).reverse();
      var top = thread.frames[thread.frames.length - 1];
      var stack = frames.map(function (f) {
        /* The frame that was stopped before a statement stands on it; the others, and a failed one, are past the instruction. */
        var at = f === top && !thread.failing && thread.reason !== 'stop' ? f.pc : Math.max(f.pc - 1, 0);
        return { procedure: f.proc.title, script: f.proc.script, line: f.proc.lines[at] };
      });
      var at = stack[0] || { script: undefined, line: undefined };
      var pause = thread.at = {
        reason: thread.reason,
        run: thread.out.run,
        script: at.script,
        line: at.line,
        stack: stack,
        error: thread.failing ? thread.error : null,
        resume: function () { if (thread.at === pause) self._go(thread, null); },
        stepInto: function () { if (thread.at === pause) self._go(thread, 'into'); },
        stepOver: function () { if (thread.at === pause) self._go(thread, 'over'); },
        stepOut: function () { if (thread.at === pause) self._go(thread, 'out'); },
        variables: function (frame) {
          self._refs = refs;
          return self._variables(frames[frame || 0]);
        },
        lookup: function (frame, name) {
          var key = String(name).toLowerCase();
          var groups = pause.variables(frame);
          for (var i = 0; i < groups.length; i++) {
            var found = groups[i].items.find(function (v) { return v.name.toLowerCase() === key; });
            if (found) return found;
          }
          return null;
        },
        expand: function (ref) {
          self._refs = refs;
          return refs[ref] ? refs[ref]() : [];
        }
      };
      this.onPause(pause);
    }

    _variables(frame) {
      if (!frame) return [];
      var self = this;
      var proc = frame.proc;
      var groups = [];
      var locals = proc.names.map(function (n) {
        var value = n.slot !== undefined ? frame.locals[n.slot] : n.statics !== undefined ? proc.statics[n.statics] : n.value;
        if (value instanceof Ref) value = value.a[value.i];
        return self._describe(n.name, value);
      });
      if (locals.length) groups.push({ scope: 'Locals', items: locals });
      var me = proc.meSlot >= 0 ? frame.locals[proc.meSlot] : null;
      if (me instanceof Instance) groups.push({ scope: 'Me', items: this._fields(me) });
      var unit = this.runtime._units.find(function (u) { return u.name === proc.script; });
      if (unit) {
        var shared = [];
        unit.symbols.forEach(function (symbol, key) {
          if (symbol.kind === 'var' && symbol.storage === 'module') shared.push(self._describe(symbol.name || (symbol.node && symbol.node.name) || key, symbol.arr[symbol.idx]));
        });
        if (shared.length) groups.push({ scope: 'Module', items: shared });
      }
      return groups;
    }

    _fields(instance) {
      var self = this;
      var list = [];
      instance.cls.members.forEach(function (member) {
        if (member.kind === 'field') list.push(self._describe(member.name, instance.f[member.symbol.slot]));
      });
      return list;
    }

    /** One value as { name, value, type, ref }. */
    _describe(name, value) {
      var self = this;
      function made(text, type, parts) {
        var ref = null;
        if (parts) ref = self._refs.push(parts) - 1;
        return { name: String(name), value: text, type: type, ref: ref };
      }
      function quoted(text) {
        return '"' + (text.length > SHOWN ? text.slice(0, SHOWN) + '…' : text).replace(/"/g, '""') + '"';
      }
      if (value === undefined) return made('Empty', 'Empty');
      if (value === null) return made('Nothing', 'Object');
      if (value === Null) return made('Null', 'Null');
      if (value === Missing) return made('(missing)', 'Missing');
      if (typeof value === 'string') return made(quoted(value), 'String');
      if (typeof value === 'number') return made(B.toStr(value), 'Number');
      if (typeof value === 'boolean') return made(value ? 'True' : 'False', 'Boolean');
      if (value instanceof B.DateValue) return made('#' + B.toStr(value) + '#', 'Date');
      if (value instanceof BArray) {
        if (!value.allocated) return made('(not allocated)', 'Array');
        var bounds = value.lb.map(function (low, i) { return low + ' To ' + value.ub[i]; }).join(', ');
        return made('(' + bounds + ')', 'Array', function () {
          return value.data.slice(0, LISTED).map(function (element, at) {
            /* Elements are stored first index fastest. */
            var rest = at;
            var indexes = value.lb.map(function (low, i) {
              var size = value.ub[i] - low + 1;
              var index = low + rest % size;
              rest = Math.floor(rest / size);
              return index;
            });
            return self._describe('(' + indexes.join(', ') + ')', element);
          });
        });
      }
      if (value instanceof Instance) return made(value.cls.name, value.cls.name, function () { return self._fields(value); });
      if (value instanceof B.Collection) {
        return made('Collection (' + value.items.length + ')', 'Collection', function () {
          return value.items.slice(0, LISTED).map(function (item, at) { return self._describe('(' + (at + 1) + ')', item); });
        });
      }
      if (value instanceof B.Dictionary) {
        return made('Dictionary (' + value.map.size + ')', 'Dictionary', function () {
          return Array.from(value.map.values()).slice(0, LISTED).map(function (entry) { return self._describe(self._describe('', entry.key).value, entry.value); });
        });
      }
      if (typeof value === 'object') {
        /*
         * An object of the host: only what is plainly stored in it, so that looking calls nothing of its own.
         * A Proxy cannot be told from another object, and is asked for its keys by its own functions; one
         * that throws is shown with nothing inside.
         */
        var stored = [];
        try {
          Object.keys(value).forEach(function (key) {
            var property = Object.getOwnPropertyDescriptor(value, key);
            if (!property || !('value' in property)) return;
            if (typeof property.value === 'function' || key.charAt(0) === '_') return;
            stored.push({ key: key, value: property.value });
          });
        } catch (error) {
          stored = [];
        }
        return made('(host object)', 'Object', stored.length ? function () {
          return stored.slice(0, LISTED).map(function (entry) { return self._describe(entry.key, fromHost(entry.value)); });
        } : null);
      }
      return made('(' + typeof value + ')', 'Variant');
    }
  }

  /** A debugger for this Runtime; see the class Debugger for what it can do. A Runtime has one at a time. */
  Runtime.prototype.debug = function (options) {
    this.debugger = new Debugger(this, options);
    return this.debugger;
  };

  B.Debugger = Debugger;
  B.Runtime = Runtime;
})(typeof globalThis !== 'undefined' ? globalThis : this);
