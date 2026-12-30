# The Studio: writing code

The Studio is BasicScript's editor and debugger: a desktop application that knows the language. It completes what you type, shows mistakes as you make them, draws forms, runs programs and holds them at a line. This page is about writing code in it.

![The Studio with the sample language/bank open, and the members of an object offered after a dot](../images/studio-completion.png)

## Getting it

The Studio is in the repository and not in the npm package. It needs Node and git.

```
git clone https://github.com/mchiver/basic-script
cd basic-script/editor
npm install
npm start
```

`npm start` builds the Studio and opens its window.

## A folder is a program

Open a folder with File, Open Folder (Ctrl+Alt+O). Every `.bas` file in it belongs to one program: a procedure or a class of one file is known in the others, as when they are run together. The files are listed at the left, and each one you open gets a tab.

A single file can be opened too (Ctrl+O), and File, New File (Ctrl+N) begins one.

Nothing is written to disk until you save: Ctrl+S for the file in front, Ctrl+Alt+S for all.

## What it does while you type

- **Completion.** A list of what can come next opens as you type after `.`, `As`, `New` and the like, and at any place with Ctrl+Space: the variables in scope, the procedures and classes of every file, the built-in functions, and the members of an object whose type is known. Beside each entry is its declaration and its help.
- **Tips.** Rest the mouse on a name to see what it is, with the comment written above its declaration. While a call is written, its parameters are shown with the current one marked (Ctrl+Shift+Space).
- **Mistakes.** What the compiler would refuse is underlined as you type, and listed under **Problems** at the bottom. F8 goes to the next one.
- **Blocks written whole.** After `Sub Save()` and Enter, the `End Sub` is there already, and the line between is indented. At the start of a line the list also offers whole blocks, such as `For ... Next` and `If ... Then`; Tab goes from one place to fill in to the next.
- **Capitals.** Write `dim x as long` and leave the line: it becomes `Dim x As Long`, and names are written as they were declared.
- **Layout.** Shift+Alt+F lays out the file, or the lines selected.

## Finding your way

| To do this | Press |
| --- | --- |
| Go to where a name is declared, also in another file | F12, or Ctrl and a click |
| List every use of a name | Shift+F12 |
| Open a file by its name | Ctrl+P |
| Go to a procedure of the file | Ctrl+Shift+O, or the two lists above the text |
| Go to a line | Ctrl+G |
| Find and replace in the file | Ctrl+F, Ctrl+H |
| Find in all files, and replace | Ctrl+Shift+F |
| Look up the word at the cursor in the reference | F1 |
| Run any command by its name | Ctrl+Shift+P |

## Renaming

F2 renames the name at the cursor everywhere in the program, and takes along what belongs to it: the event procedures of a control or object, the members that implement an interface, named arguments. It refuses a new name that would change what the program means. Names inside strings are not touched.

## Settings

File, Settings (Ctrl+,) has the theme (light, dark, or the system's), the font size, how lines are indented and laid out, saving when the window loses focus, and the limits for running programs.

## Where to go from here

- [The form designer](studio-designer.md): forms drawn beside their code.
- [Running](studio-running.md) and [debugging](studio-debugging.md).
