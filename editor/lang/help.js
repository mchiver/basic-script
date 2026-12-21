/*
 * BasicScript: what the built-in functions and classes are for, as an editor shows it.
 * Programs run without this file.
 *
 *   BasicScript.help.functions    lower-case name -> { name, params, type, description }
 *   BasicScript.help.classes      lower-case name -> { name, description, members: [{ kind, name, params, type, description }] }
 *   BasicScript.help.parameters(text)   "ByVal a As Long, Optional b" as [{ name, type, optional, list }]
 *
 * The full texts, with examples, are in the language reference of the @mchiver/basic-script package.
 */
(function (root) {
  'use strict';

  var B = root.BasicScript;

  /** A parameter list as it is written in BASIC. */
  function parameters(text) {
    return text.trim() === '' ? [] : text.split(',').map(function (part) {
      var found = /^\s*(Optional\s+)?(ParamArray\s+)?(?:By(?:Val|Ref)\s+)?(\w+)(?:\s+As\s+(\w+))?/i.exec(part);
      return { name: found[3], type: found[4] || 'Variant', optional: !!(found[1] || found[2]), list: !!found[2] };
    });
  }

  /** "Left(text As String, length As Long) As String: The first characters." */
  function entry(line, kind) {
    var found = /^(\w+)(?:\(([^)]*)\))?(?: As (\w+))?: (.*)$/.exec(line);
    return { kind: kind || 'function', name: found[1], params: parameters(found[2] || ''), type: found[3] || '', description: found[4] };
  }

  var functions = new Map();
  [
    'Len(text) As Long: The number of characters.',
    'Left(text As String, length As Long) As String: The first characters of a text.',
    'Right(text As String, length As Long) As String: The last characters of a text.',
    'Mid(text As String, start As Long, Optional length As Long) As String: The part of a text from a position, counted from 1, to the end or as long as given.',
    'InStr(Optional start As Long, text As String, find As String, Optional compare As Long) As Long: The position of the first "find" in a text, or 0.',
    'InStrRev(text As String, find As String, Optional start As Long, Optional compare As Long) As Long: The position of the last "find" in a text, or 0.',
    'UCase(text As String) As String: The text in capitals.',
    'LCase(text As String) As String: The text in small letters.',
    'Trim(text As String) As String: The text without spaces at either end.',
    'LTrim(text As String) As String: The text without spaces at the start.',
    'RTrim(text As String) As String: The text without spaces at the end.',
    'Space(number As Long) As String: That many spaces.',
    'String(number As Long, character) As String: One character, repeated.',
    'Replace(text As String, find As String, replacement As String, Optional start As Long, Optional count As Long, Optional compare As Long) As String: The text with every "find" replaced, or the first "count" of them.',
    'Split(text As String, Optional delimiter As String, Optional limit As Long, Optional compare As Long): An array, starting at 0, of the parts between the delimiters. Without a delimiter, a space.',
    'Join(list, Optional delimiter As String) As String: The elements of an array as one text. Without a delimiter, a space between them.',
    'StrComp(a As String, b As String, Optional compare As Long) As Long: -1 if a sorts before b, 0 if they are equal, 1 if after.',
    'StrReverse(text As String) As String: The characters in reverse order.',
    'Asc(text As String) As Long: The character code of the first character.',
    'AscW(text As String) As Long: The same as Asc.',
    'Chr(code As Long) As String: The character with that code.',
    'ChrW(code As Long) As String: The same as Chr.',
    'Val(text As String) As Double: The number at the start of a text; 0 if there is none. Never fails.',
    'Str(number) As String: A number as text, with a space in front unless it is negative. CStr gives it without.',
    'Hex(number) As String: A whole number in hexadecimal.',
    'Oct(number) As String: A whole number in octal.',
    'Abs(number) As Double: The number without its sign.',
    'Sgn(number) As Long: -1, 0 or 1 for a negative, zero or positive number.',
    'Int(number) As Double: Rounds down to a whole number.',
    'Fix(number) As Double: The whole part: rounds towards zero.',
    'Sqr(number) As Double: The square root.',
    'Sin(angle) As Double: The sine of an angle in radians.',
    'Cos(angle) As Double: The cosine of an angle in radians.',
    'Tan(angle) As Double: The tangent of an angle in radians.',
    'Atn(number) As Double: The arctangent, in radians.',
    'Exp(number) As Double: e to the power of the number.',
    'Log(number) As Double: The natural logarithm.',
    'Round(number, Optional digits As Long) As Double: Rounded to that many decimals. A half goes to the even neighbour.',
    'Rnd(Optional number) As Double: A random number from 0 up to, but not including, 1.',
    'Randomize(Optional seed): Starts a new sequence for Rnd, from the clock or from a seed.',
    'CBool(value) As Boolean: Converts to True or False.',
    'CByte(value) As Byte: Converts to a whole number from 0 to 255.',
    'CInt(value) As Integer: Converts to a whole number from -32768 to 32767. A half goes to the even neighbour.',
    'CLng(value) As Long: Converts to a whole number. A half goes to the even neighbour.',
    'CSng(value) As Single: Converts to a number with 7 significant digits.',
    'CDbl(value) As Double: Converts to a number.',
    'CCur(value) As Currency: Converts to a number with 4 decimals.',
    'CStr(value) As String: Converts to text.',
    'CDate(value) As Date: Converts to a date.',
    'CVar(value): The value unchanged.',
    'IsNumeric(value) As Boolean: Whether the value is a number, or text that converts to one.',
    'IsDate(value) As Boolean: Whether the value is a date, or text that converts to one.',
    'IsEmpty(value) As Boolean: Whether a Variant has never been assigned.',
    'IsNull(value) As Boolean: Whether the value is Null.',
    'IsArray(value) As Boolean: Whether the value is an array.',
    'IsObject(value) As Boolean: Whether the value is an object reference, Nothing included.',
    'IsMissing(parameter) As Boolean: Whether an optional parameter was left out of the call.',
    'TypeName(value) As String: The name of the kind of value, such as "String" or "Button".',
    'VarType(value) As Long: The kind of value as a number, such as vbString.',
    'Now As Date: The current date and time.',
    'Date As Date: The current date.',
    'Time As Date: The current time of day.',
    'Timer As Double: The seconds since midnight, with fractions.',
    'Year(when As Date) As Long: The year of a date.',
    'Month(when As Date) As Long: The month of a date, 1 to 12.',
    'Day(when As Date) As Long: The day of the month.',
    'Hour(when As Date) As Long: The hour, 0 to 23.',
    'Minute(when As Date) As Long: The minute, 0 to 59.',
    'Second(when As Date) As Long: The second, 0 to 59.',
    'Weekday(when As Date, Optional firstDay As Long) As Long: The day of the week, 1 to 7, counting from Sunday or from firstDay.',
    'DateSerial(year As Long, month As Long, day As Long) As Date: The date made of its parts. Months and days outside their range carry over.',
    'TimeSerial(hour As Long, minute As Long, second As Long) As Date: The time of day made of its parts.',
    'DateValue(when) As Date: The date without its time of day.',
    'TimeValue(when) As Date: The time of day without its date.',
    'DateAdd(interval As String, number As Long, when As Date) As Date: The date a number of intervals later. Intervals: "yyyy" year, "q" quarter, "m" month, "ww" week, "d" day, "h" hour, "n" minute, "s" second.',
    'DateDiff(interval As String, date1 As Date, date2 As Date, Optional firstDay As Long, Optional firstWeek As Long) As Long: How many interval boundaries lie between two dates. Intervals: "yyyy" year, "q" quarter, "m" month, "ww" week, "d" day, "h" hour, "n" minute, "s" second.',
    'DatePart(interval As String, when As Date, Optional firstDay As Long, Optional firstWeek As Long) As Long: One part of a date as a number. Intervals: "yyyy" year, "q" quarter, "m" month, "y" day of the year, "d" day, "w" weekday, "ww" week, "h" hour, "n" minute, "s" second.',
    'MonthName(month As Long, Optional abbreviate As Boolean) As String: The English name of a month.',
    'WeekdayName(day As Long, Optional abbreviate As Boolean, Optional firstDay As Long) As String: The English name of a day of the week.',
    'Format(value, Optional pattern As String, Optional firstDay As Long, Optional firstWeek As Long) As String: The value as text, laid out by a pattern such as "#,##0.00" or "yyyy-mm-dd".',
    'IIf(condition As Boolean, whenTrue, whenFalse): One of two values. Both are evaluated, whichever is returned.',
    'Choose(index As Long, value1, ParamArray more): The value at that position, counting from 1; Null if there is none.',
    'Switch(condition1 As Boolean, value1, ParamArray more): The value after the first condition that is true; Null if none is.',
    'Array(ParamArray values): An array of the values.',
    'LBound(list, Optional dimension As Long) As Long: The lowest index of an array.',
    'UBound(list, Optional dimension As Long) As Long: The highest index of an array.',
    'RGB(red As Long, green As Long, blue As Long) As Long: A colour number from three parts, each 0 to 255.',
    'MsgBox(prompt As String, Optional buttons As Long, Optional title As String, Optional helpfile, Optional context) As Long: Shows a message and waits. The result is the button pressed, such as vbYes.',
    'InputBox(prompt As String, Optional title As String, Optional default As String, Optional xpos, Optional ypos, Optional helpfile, Optional context) As String: Asks for a line of text. "" if the user cancels.',
    'DoEvents: Gives the browser a turn at once. Rarely needed.'
  ].forEach(function (line) {
    var item = entry(line);
    functions.set(item.name.toLowerCase(), item);
  });

  var classes = new Map();
  function describeClass(name, description, members) {
    classes.set(name.toLowerCase(), {
      name: name, description: description,
      members: members.map(function (line) {
        var cut = line.indexOf(' ');
        return entry(line.slice(cut + 1), line.slice(0, cut));
      })
    });
  }
  describeClass('Collection', 'A list of items, each with a position from 1 and, if wanted, a key.', [
    'method Add(item, Optional key As String, Optional before, Optional after): Adds an item at the end, or before or after another.',
    'method Item(index): The item at a position, or with a key.',
    'property Count As Long: The number of items.',
    'method Remove(index): Takes out the item at a position, or with a key.'
  ]);
  describeClass('Dictionary', 'Items found by a key.', [
    'method Add(key, item): Adds an item under a new key.',
    'property Item(key): The item under a key. Assigning to it adds or replaces one.',
    'method Exists(key) As Boolean: Whether there is an item under that key.',
    'method Remove(key): Takes out the item under a key.',
    'method RemoveAll: Takes out everything.',
    'property Count As Long: The number of items.',
    'method Keys: An array of the keys.',
    'method Items: An array of the items.',
    'property CompareMode As Long: vbTextCompare makes keys ignore case. Set it while the dictionary is empty.'
  ]);
  describeClass('ErrObject', 'The error that happened last.', [
    'property Number As Long: The number of the error, or 0.',
    'property Description As String: What went wrong, in words.',
    'property Source As String: Where the error came from.',
    'property Line As Long: The line in which the error happened.',
    'method Clear: Forgets the error.',
    'method Raise(number As Long, Optional source As String, Optional description As String, Optional helpfile, Optional helpcontext): Causes an error.'
  ]);
  describeClass('DebugObject', 'Output for the author.', [
    'method Print(ParamArray values): Writes a line of output. A semicolon joins values.'
  ]);

  B.help = { functions: functions, classes: classes, parameters: parameters };
})(typeof globalThis !== 'undefined' ? globalThis : this);
