/*
 * What the user can set, and where it is kept (settings.json in the user's data folder, through the main process).
 * The layout settings are the ones of WebStarter's Pages.Code, under the same names.
 */
export const CAPITALS = ['On leaving a line', 'Only when formatting', 'Never'];

export const SCHEMA = [
  { group: 'Appearance' },
  { key: 'theme', label: 'Theme', choices: ['System', 'Light', 'Dark'], default: 'System' },
  { key: 'fontSize', label: 'Font size', choices: [11, 12, 13, 14, 15, 16, 18, 20, 24], default: 14, description: 'In pixels. Ctrl+= and Ctrl+- change it too.' },
  { key: 'wordWrap', label: 'Wrap long lines', default: false },
  { group: 'Layout' },
  { key: 'indentWith', label: 'Indent with', choices: ['Spaces', 'Tabs'], default: 'Spaces', description: 'What a line is indented with, by Enter and Tab.' },
  { key: 'indentWidth', label: 'Width of an indent', choices: [2, 3, 4, 8], default: 4, description: 'In columns. With tabs, it is also how wide a tab is shown.' },
  { key: 'indentCase', label: 'Indent Case inside Select Case', default: true },
  { key: 'writeEnd', label: 'Write the end of a block after Enter', default: true, description: 'After "Sub Save()" and Enter, "End Sub" is there already.' },
  { key: 'capitals', label: 'Write keywords and names with their capitals', choices: CAPITALS, default: CAPITALS[0], description: '"dim x as long" becomes "Dim x As Long", and names are written as they were declared.' },
  { key: 'trimTrailing', label: 'Remove spaces at the ends of lines when formatting', default: true },
  { key: 'spacing', label: 'Put spaces around operators and after commas when formatting', default: false, description: '"x=a+b*2" becomes "x = a + b * 2".' },
  { key: 'formatOnSave', label: 'Format a file when it is saved', default: false },
  { group: 'Files' },
  { key: 'autoSave', label: 'Save files when the window loses focus', default: false },
  { group: 'Running' },
  { key: 'maxSteps', label: 'Step limit', choices: [0, 100000, 1000000, 10000000, 100000000], default: 0, description: 'Statements a program may run before it is stopped. 0: no limit (Stop always works).' },
  { key: 'maxMs', label: 'Time limit', choices: [0, 1000, 5000, 10000, 30000, 60000], default: 0, description: 'Milliseconds a program may run before it is stopped. 0: no limit.' },
  { key: 'pauseOnError', label: 'Pause on run-time errors', default: true, description: 'Holds the program on an error that nothing handles, so that its variables can be looked at.' },
  { key: 'clearOutput', label: 'Clear the output before each run', default: true }
];

export const DEFAULTS = Object.fromEntries(SCHEMA.filter((s) => s.key).map((s) => [s.key, s.default]));

export async function loadSettings(host) {
  const stored = await host.readSettings();
  return { values: Object.assign({}, DEFAULTS, stored.values), session: stored.session || null, recent: stored.recent || [] };
}

export function saveSettings(host, store) {
  return host.writeSettings({ values: store.values, session: store.session, recent: store.recent });
}
