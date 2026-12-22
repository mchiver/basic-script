/*
 * A small application in a web page, with scripts and the editor for them. Its host object is a button,
 * OkButton, whose Click the scripts handle. The scripts are the files of a folder the user chooses; a
 * saved file is loaded again. It is demo/ of tools/host-demo.js, without a second process.
 */
(async function () {
  'use strict';

  const B = window.BasicScript;
  const $ = (id) => document.getElementById(id);
  const say = (text) => { $('said').textContent = text; };

  const SAMPLE = [
    "' The sample's script. Press OK, above. Click beside a line number to hold it there.",
    'Public WithEvents Ok As Object',
    'Public clicks',
    '',
    'Sub Ok_Click()',
    '    clicks = clicks + 1',
    '    Debug.Print "clicked " & clicks & " times"',
    'End Sub',
    '',
    'Set Ok = OkButton',
    ''
  ].join('\n');

  const editor = await window.BasicScriptEditor.create($('workbench'), { name: 'basicscript-sample' });
  if (!editor) return;

  /* The host object: one event. */
  let click = null;
  const OkButton = {
    [B.hostListen]: (event, callback) => {
      if (event.toLowerCase() !== 'click') return B.noSuchMember;
      click = callback;
      return () => { click = null; };
    }
  };

  const print = (line) => console.log(line);

  /* For text that is run without being saved: a button of its own, so that the live one keeps its handler. */
  const createRuntime = () => new B.Runtime({ host: { print }, globals: { OkButton: { [B.hostListen]: () => () => {} } } });

  /* The folder's scripts in a new Runtime, their module code run: what the application runs from now on. */
  async function load(folder) {
    const runtime = new B.Runtime({ host: { print }, globals: { OkButton } });
    for (const path of await editor.files.sources(folder)) {
      const file = await editor.files.read(path);
      runtime.load(B.compile(file.text, { name: path.slice(folder.length + 1) }));
    }
    runtime.link();
    const before = click;
    click = null;                    // the new scripts say afresh whether they handle it
    try {
      await runtime.run();
    } catch (error) {
      click = before;
      throw error;
    }
    return runtime;
  }

  let link = null;
  $('choose').addEventListener('click', async () => {
    try {
      const folder = await editor.chooseFolder();
      if (!folder) return;
      if ((await editor.files.stat(folder + '/App.bas')) === null) await editor.files.create(folder + '/App.bas', SAMPLE);
      if (link) link.close();
      link = null;
      click = null;
      /* A script that does not load is for the editor to mend: the application starts without it. */
      let runtime;
      let problem = '';
      try {
        runtime = await load(folder);
      } catch (error) {
        runtime = createRuntime();
        problem = ' Its scripts could not be loaded: ' + error.message;
      }
      link = await editor.attach({
        runtime, createRuntime, folder, name: 'Sample', version: '1',
        reload: () => load(folder),
        world: { globals: [{ name: 'OkButton', description: 'The button above. Its event is Click.' }] }
      });
      await editor.workbench.app.openPath(folder + '/App.bas');
      $('ok').disabled = false;
      say('Running the scripts of ' + folder.slice(1) + '.' + problem);
    } catch (error) {
      say(String(error.message || error));
    }
  });

  $('ok').addEventListener('click', () => {
    if (!click) return say('No script handles OkButton_Click.');
    Promise.resolve(click()).catch((error) => say('The script failed: ' + error.message));
  });
})();
