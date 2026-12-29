/*
 * The page's side of the drawing board. It makes a pen that draws on the canvas, hands it to the
 * script in the text box, and runs the script within limits, so that a loop that never ends
 * cannot freeze the page. BasicScript is the global the engine's script tags made.
 */
(function () {
  'use strict';

  const BasicScript = globalThis.BasicScript;
  const paper = document.getElementById('paper');
  const said = document.getElementById('said');
  const program = document.getElementById('program');

  const FOREVER = 'Sub Main()\n    Do\n        Pen.Forward 3\n        Pen.Turn 7\n    Loop\nEnd Sub\n';

  /*
   * The object the script sees as "Pen". Its functions are the methods a script calls, and its
   * plain members are properties a script reads and sets. A member whose name begins with "_"
   * is never visible to a script: the pen keeps its own state there.
   */
  function makePen(context) {
    const pen = {
      Colour: 'black',
      Width: 1,
      _x: paper.width / 2,
      _y: paper.height / 2,
      _heading: -90,              // degrees; -90 is up the page
      _isDown: true,
      Forward: function (steps) {
        const angle = pen._heading * Math.PI / 180;
        const x = pen._x + Number(steps) * Math.cos(angle);
        const y = pen._y + Number(steps) * Math.sin(angle);
        if (pen._isDown) {
          context.beginPath();
          context.strokeStyle = String(pen.Colour);
          context.lineWidth = Number(pen.Width) || 1;
          context.moveTo(pen._x, pen._y);
          context.lineTo(x, y);
          context.stroke();
        }
        pen._x = x;
        pen._y = y;
      },
      Turn: function (degrees) { pen._heading = (pen._heading + Number(degrees)) % 360; },
      Up: function () { pen._isDown = false; },
      Down: function () { pen._isDown = true; }
    };
    return pen;
  }

  function say(text, isWrong) {
    said.textContent = text;
    said.className = isWrong ? 'wrong' : '';
  }

  async function run(source) {
    const context = paper.getContext('2d');
    context.clearRect(0, 0, paper.width, paper.height);
    const printed = [];
    const started = Date.now();
    try {
      // A new Runtime for each run: nothing of the last program is left.
      const runtime = new BasicScript.Runtime({
        maxSteps: 2000000,          // statements
        maxMs: 3000,                // and time: whichever is reached first stops the script
        globals: { Pen: makePen(context) },
        host: { print: function (line) { printed.push(line); } }
      });
      runtime.load(BasicScript.compile(source, { name: 'Drawing.bas' }));
      await runtime.run();
      if (runtime.has('Main')) await runtime.call('Main', []);
      say(printed.concat('Finished in ' + (Date.now() - started) + ' ms').join('\n'), false);
    } catch (error) {
      if (error instanceof BasicScript.CompileError) {
        say(error.errors.map(function (e) { return 'Line ' + e.line + ': ' + e.message; }).join('\n'), true);
      } else if (error instanceof BasicScript.RuntimeError) {
        say(printed.concat('Stopped at line ' + error.line + ': error ' + error.number + ', ' + error.message).join('\n'), true);
      } else {
        throw error;
      }
    }
  }

  document.getElementById('run').addEventListener('click', function () { run(program.value); });
  document.getElementById('forever').addEventListener('click', function () {
    program.value = FOREVER;
    run(FOREVER);
  });

  run(program.value);
}());
