/*
 * An application in a web page with the Studio beside it. The application is a traffic light;
 * when it changes colour is decided by scripts in a folder the person chooses. The Studio's
 * workbench, in the same page, edits those scripts, holds the application's runs at breakpoints,
 * and tells the application when a file is saved, so that it loads the scripts again.
 */
(async function () {
  'use strict';

  const BasicScript = window.BasicScript;
  const $ = (id) => document.getElementById(id);
  const say = (text) => { $('said').textContent = text; };

  /* The script a new folder gets. */
  const LIGHTS = [
    "' Lights.bas: when the light changes. The page hands this script the object Light,",
    "' and raises Tick once a second and Pressed when somebody wants to cross.",
    "' Click beside a line number to hold the crossing there.",
    'Option Explicit',
    '',
    'Dim WithEvents lamp As Object',
    'Dim seconds As Long',
    '',
    'Sub lamp_Tick()',
    '    seconds = seconds + 1',
    '    Select Case seconds Mod 12',
    '        Case 0:  Light.Colour = "green"',
    '        Case 6:  Light.Colour = "amber"',
    '        Case 8:  Light.Colour = "red"',
    '    End Select',
    'End Sub',
    '',
    "' Somebody on foot: a green light turns amber at the next tick.",
    'Sub lamp_Pressed()',
    '    If Light.Colour = "green" Then seconds = 5',
    '    Debug.Print "Pressed at second " & seconds',
    'End Sub',
    '',
    'Light.Colour = "green"',
    'Set lamp = Light',
    ''
  ].join('\n');

  /* The workbench, in its place. Nothing comes back in a browser that cannot open folders. */
  const editor = await window.BasicScriptEditor.create($('workbench'), { name: 'basicscript-sample-crossing' });
  if (!editor) return;

  /* The object the scripts see as "Light": one property with code behind it, and two events. */
  let colour = 'red';
  let listeners = { tick: [], pressed: [] };
  const Light = {
    get Colour() { return colour; },
    set Colour(value) {
      colour = String(value).toLowerCase();
      document.querySelectorAll('.lamp').forEach((lamp) => lamp.classList.toggle('on', lamp.dataset.colour === colour));
    },
    [BasicScript.hostListen]: (event, callback) => {
      const list = listeners[event.toLowerCase()];
      if (!list) return BasicScript.noSuchMember;
      list.push(callback);
      return () => { list.splice(list.indexOf(callback), 1); };
    }
  };

  /* The same, described for the Studio: it completes "Light." and knows the events. */
  const WORLD = {
    globals: [{ name: 'Light', type: 'TrafficLight', description: 'The light of the crossing.' }],
    types: [{
      name: 'TrafficLight',
      description: 'A traffic light.',
      members: [
        { name: 'Colour', type: 'String', description: '"red", "amber" or "green".' },
        { name: 'Tick', kind: 'event', description: 'Raised once a second.' },
        { name: 'Pressed', kind: 'event', description: 'Raised when somebody on foot presses the button.' }
      ]
    }]
  };

  async function raise(event) {
    for (const callback of listeners[event].slice()) {
      try {
        await callback();
      } catch (error) {
        say('The script failed: ' + error.message);
      }
    }
  }

  const print = (line) => say(line);

  /* For text the Studio runs without saving it: a light of its own that shows nothing. */
  const createRuntime = () => new BasicScript.Runtime({
    host: { print },
    globals: { Light: { Colour: 'red', [BasicScript.hostListen]: () => () => {} } }
  });

  /* The folder's scripts in a new Runtime, their module code run: what the application runs from now on. */
  async function load(folder) {
    const runtime = new BasicScript.Runtime({ maxSteps: 100000, host: { print }, globals: { Light } });
    // editor.files reads the folder the person chose; a script's name is its path within it.
    for (const path of await editor.files.sources(folder)) {
      const file = await editor.files.read(path);
      runtime.load(BasicScript.compile(file.text, { name: path.slice(folder.length + 1) }));
    }
    runtime.link();
    const before = listeners;
    listeners = { tick: [], pressed: [] };      // the new scripts say afresh what they listen to
    try {
      await runtime.run();
    } catch (error) {
      listeners = before;
      throw error;
    }
    return runtime;
  }

  let link = null;
  $('choose').addEventListener('click', async () => {
    try {
      const folder = await editor.chooseFolder();
      if (!folder) return;
      if ((await editor.files.sources(folder)).length === 0) await editor.files.create(folder + '/Lights.bas', LIGHTS);
      if (link) link.close();

      /* Scripts that do not load are for the Studio to mend: the application starts without them. */
      let runtime;
      let problem = '';
      try {
        runtime = await load(folder);
      } catch (error) {
        runtime = createRuntime();
        problem = ' Its scripts could not be loaded: ' + error.message;
      }

      // The application joins the workbench. From here on the Studio sees every run of the Runtime.
      link = await editor.attach({
        runtime, createRuntime, folder,
        name: 'Crossing', version: '1',
        world: WORLD,
        reload: () => load(folder)              // a file was saved: the Runtime given back becomes the live one
      });
      await editor.workbench.app.openPath(folder + '/Lights.bas').catch(() => {});
      $('press').disabled = false;
      say('Running the scripts of ' + folder.slice(1) + '.' + problem);
    } catch (error) {
      say(String(error.message || error));
    }
  });

  $('press').addEventListener('click', () => raise('pressed'));
  setInterval(() => raise('tick'), 1000);
})();
