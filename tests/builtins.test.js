'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, lines, run, table, raises, raisesAll } = require('./helpers/basic');

test('Len, Left, Right, Mid', async function () {
  await table([
    ['Len("hello")', '5'], ['Len("")', '0'], ['Len(12345)', '5'], ['Len(e)', '0'],
    ['Left("hello", 2)', 'he'], ['Left("hello", 0)', ''], ['Left("hello", 99)', 'hello'], ['Left$("hello", 1)', 'h'],
    ['Right("hello", 3)', 'llo'], ['Right("hello", 0)', ''], ['Right("hello", 99)', 'hello'],
    ['Mid("hello", 2)', 'ello'], ['Mid("hello", 2, 3)', 'ell'], ['Mid("hello", 5, 10)', 'o'], ['"[" & Mid("hello", 6) & "]"', '[]'],
    ['Mid("hello", 1, 0)', ''], ['Mid$("hello", 4, 1)', 'l'], ['Left(12345, 2)', '12'], ['Mid("hello", 2.5, 1)', 'e']
  ], 'Dim e');
  await raisesAll([['Mid("hello", 0)', 5], ['Mid("hello", -1, 2)', 5], ['Mid("hello", 1, -1)', 5], ['Left("hello", -1)', 5], ['Right("hello", -1)', 5]]);
});

test('InStr and InStrRev', async function () {
  await table([
    ['InStr("hello", "l")', '3'], ['InStr("hello", "lo")', '4'], ['InStr("hello", "x")', '0'], ['InStr(4, "hello", "l")', '4'], ['InStr(5, "hello", "l")', '0'],
    ['InStr("hello", "")', '1'], ['InStr(3, "hello", "")', '3'], ['InStr("", "a")', '0'], ['InStr(9, "hello", "l")', '0'],
    ['InStr("Hello", "h")', '0'], ['InStr(1, "Hello", "h", vbTextCompare)', '1'], ['InStr(1, "Hello", "h", vbBinaryCompare)', '0'],
    ['InStrRev("hello", "l")', '4'], ['InStrRev("hello", "l", 3)', '3'], ['InStrRev("hello", "x")', '0'], ['InStrRev("hello", "h")', '1'],
    ['InStrRev("a.b.c", ".")', '4'], ['InStrRev("hello", "L", -1, vbTextCompare)', '4'], ['InStrRev("hello", "lo", 4)', '0'], ['InStrRev("hello", "")', '5']
  ]);
  await raisesAll([['InStr(0, "a", "a")', 5], ['InStrRev("a", "a", 0)', 5]]);
  await table([['InStr("Hello", "h")', '1'], ['InStrRev("Hello", "L")', '4']], 'Option Compare Text');
});

test('UCase, LCase, Trim, LTrim, RTrim, Space, String', async function () {
  await table([
    ['UCase("Hello 1")', 'HELLO 1'], ['LCase("Hello 1")', 'hello 1'], ['"[" & Trim("  a b  ") & "]"', '[a b]'], ['"[" & LTrim("  a  ") & "]"', '[a  ]'],
    ['"[" & RTrim("  a  ") & "]"', '[  a]'], ['"[" & Space(3) & "]"', '[   ]'], ['"[" & Space(0) & "]"', '[]'], ['String(3, "x")', 'xxx'],
    ['String(2, "abc")', 'aa'], ['String(3, 65)', 'AAA'], ['"[" & String(0, "x") & "]"', '[]'], ['UCase$("a") & LCase$("B") & Trim$(" c ")', 'Abc']
  ]);
  await raisesAll([['Space(-1)', 5], ['String(-1, "x")', 5], ['String(2, "")', 5]]);
});

test('a string too long to hold is error 14', async function () {
  await raisesAll([['Space(1E10)', 14], ['String(1E10, "x")', 14]]);
  await raises('Dim s\ns = String(1000, "x")\nDo\n  s = s & s\nLoop', 14);
});

test('trimming a long run of spaces is quick', async function () {
  const started = Date.now();
  await table([['Len(RTrim(Space(200000) & "x"))', '200001'], ['Len(Trim(Space(200000) & "x" & Space(200000)))', '1'], ['Len(LTrim("x" & Space(200000)))', '200001']]);
  assert.ok(Date.now() - started < 2000);
});

test('Replace', async function () {
  await table([
    ['Replace("a-b-c", "-", "+")', 'a+b+c'], ['Replace("aaa", "a", "bb")', 'bbbbbb'], ['Replace("abc", "x", "y")', 'abc'], ['Replace("abc", "", "y")', 'abc'],
    ['Replace("a-b-c", "-", "")', 'abc'], ['Replace("a-b-c-d", "-", "+", 1, 2)', 'a+b+c-d'], ['Replace("a-b-c-d", "-", "+", 3)', 'b+c+d'],
    ['Replace("Hello", "L", "x")', 'Hello'], ['Replace("Hello", "L", "x", 1, -1, vbTextCompare)', 'Hexxo'], ['Replace("a.b", ".", "$&")', 'a$&b'],
    ['Replace("aXbxc", "x", "-", , , vbTextCompare)', 'a-b-c'], ['Replace("abc", "b", "B", 1, 0)', 'abc']
  ]);
});

test('Split and Join', async function () {
  assert.deepEqual(await lines([
    'Dim p, q',
    'p = Split("a,b,c", ",")',
    'Debug.Print LBound(p); UBound(p); p(0); p(2)',
    'Debug.Print Join(p, "-"), Join(p), Join(p, "")',
    'p = Split("one two  three")',
    'Debug.Print UBound(p); "["; p(2); "]"',
    'p = Split("")',
    'Debug.Print LBound(p); UBound(p)',
    'p = Split("abc", "")',
    'Debug.Print UBound(p); p(0)',
    'p = Split("a,b,c,d", ",", 2)',
    'Debug.Print UBound(p); p(1)',
    'p = Split("aXbxc", "x", -1, vbTextCompare)',
    'Debug.Print UBound(p); p(1)',
    'p = Split("a<>b<>c", "<>")',
    'Debug.Print Join(p, "|")',
    'Debug.Print Join(Array(1, 2.5, True, "x"), ";")',
    'Option Base 1',
    'q = Split("x y")',
    'Debug.Print LBound(q)',
    'Debug.Print TypeName(Split("a b"))'
  ].join('\n').replace('Option Base 1\n', '')), ['02ac', 'a-b-c\ta b c\tabc', '3[]', '0-1', '0abc', '1b,c,d', '2b', 'a|b|c', '1;2.5;True;x', '0', 'Variant()']);
  assert.deepEqual(await lines('Option Base 1\nDim q\nq = Split("x y")\nDebug.Print LBound(q); UBound(q)'), ['01'], 'Split is always 0-based');
  await raises('x = Join("abc")', 13);
});

test('StrComp, StrReverse, Asc, Chr', async function () {
  await table([
    ['StrComp("a", "b")', '-1'], ['StrComp("b", "a")', '1'], ['StrComp("a", "a")', '0'], ['StrComp("a", "A")', '1'], ['StrComp("a", "A", vbTextCompare)', '0'],
    ['StrComp("abc", "ABD", 1)', '-1'], ['IsNull(StrComp(Null, "a"))', 'True'], ['StrReverse("abc")', 'cba'], ['StrReverse("")', ''],
    ['Asc("A")', '65'], ['Asc("abc")', '97'], ['Chr(65)', 'A'], ['Chr(97) & Chr(98)', 'ab'], ['Asc(Chr(200))', '200'], ['Len(Chr(0))', '1'], ['AscW("A")', '65'], ['ChrW(8364)', '\u20AC']
  ]);
  await raisesAll([['Asc("")', 5], ['Chr(-1)', 5], ['Chr(70000)', 5], ['StrComp("a", "b", 7)', 5]]);
});

test('Val and Str', async function () {
  await table([
    ['Val("12")', '12'], ['Val("12abc")', '12'], ['Val("  1 2 3")', '123'], ['Val("1.5.6")', '1.5'], ['Val("abc")', '0'], ['Val("")', '0'], ['Val("-7.25x")', '-7.25'],
    ['Val("1e3")', '1000'], ['Val("&HFF")', '255'], ['Val("&O17")', '15'], ['Val(".5")', '0.5'], ['Val("+3")', '3'], ['Val("1,000")', '1'], ['Val("$5")', '0'], ['Val(42)', '42'],
    ['"[" & Str(5) & "]"', '[ 5]'], ['"[" & Str(-5) & "]"', '[-5]'], ['"[" & Str(0.5) & "]"', '[ 0.5]'], ['"[" & Str(0) & "]"', '[ 0]'], ['"[" & Str("12") & "]"', '[ 12]']
  ]);
  await raises('x = Str("abc")', 13);
});

test('Hex and Oct', async function () {
  await table([
    ['Hex(255)', 'FF'], ['Hex(0)', '0'], ['Hex(4096)', '1000'], ['Hex(-1)', 'FFFF'], ['Hex(-32768)', '8000'], ['Hex(-32769)', 'FFFF7FFF'], ['Hex(2147483647)', '7FFFFFFF'],
    ['Hex(15.5)', '10'], ['Hex(14.5)', 'E'], ['Oct(8)', '10'], ['Oct(0)', '0'], ['Oct(-1)', '177777'], ['Oct(63)', '77'], ['&HFF', '255'], ['&H7FFF', '32767'], ['&H8000', '-32768'], ['&O777', '511']
  ]);
  await raises('x = Hex(1E10)', 6);
});

test('Abs, Sgn, Int, Fix, Sqr, Exp, Log, trigonometry', async function () {
  await table([
    ['Abs(-5.5)', '5.5'], ['Abs(3)', '3'], ['Abs("-2")', '2'], ['Sgn(-3)', '-1'], ['Sgn(0)', '0'], ['Sgn(2.5)', '1'],
    ['Int(1.9)', '1'], ['Int(-1.1)', '-2'], ['Int(-1)', '-1'], ['Fix(1.9)', '1'], ['Fix(-1.9)', '-1'], ['Int("3.7")', '3'],
    ['Sqr(16)', '4'], ['Sqr(2)', '1.4142135623731'], ['Sqr(0)', '0'], ['Exp(0)', '1'], ['Exp(1)', '2.71828182845905'], ['Log(1)', '0'], ['Log(Exp(2))', '2'],
    ['Sin(0)', '0'], ['Cos(0)', '1'], ['Tan(0)', '0'], ['Atn(1) * 4', '3.14159265358979'], ['Round(Sin(Atn(1) * 2), 10)', '1'], ['Round(Cos(Atn(1) * 4), 10)', '-1']
  ]);
  await raisesAll([['Sqr(-1)', 5], ['Log(0)', 5], ['Log(-1)', 5], ['Exp(1000)', 6], ['Abs("x")', 13]]);
});

test('Round rounds half to even', async function () {
  await table([
    ['Round(2.5)', '2'], ['Round(3.5)', '4'], ['Round(-2.5)', '-2'], ['Round(0.5)', '0'], ['Round(1.5)', '2'], ['Round(2.4)', '2'], ['Round(2.6)', '3'],
    ['Round(2.345, 2)', '2.34'], ['Round(2.355, 2)', '2.36'], ['Round(2.675, 2)', '2.68'], ['Round(1.005, 2)', '1'], ['Round(-1.255, 2)', '-1.26'],
    ['Round(123.456, 1)', '123.5'], ['Round(123.456, 0)', '123'], ['Round(1234.5678, 3)', '1234.568'], ['Round("2.5")', '2'], ['Round(5)', '5']
  ]);
  await raises('x = Round(1.5, -1)', 5);
});

test('Rnd and Randomize', async function () {
  const out = await lines([
    'Dim i, a(4), b(4), same, inRange',
    'Randomize 42',
    'For i = 0 To 4: a(i) = Rnd: Next',
    'Randomize 42',
    'For i = 0 To 4: b(i) = Rnd(): Next',
    'same = True: inRange = True',
    'For i = 0 To 4',
    '  If a(i) <> b(i) Then same = False',
    '  If a(i) < 0 Or a(i) >= 1 Then inRange = False',
    'Next',
    'Debug.Print same; inRange; a(0) <> a(1)',
    'Randomize 43',
    'Debug.Print Rnd <> a(0)',
    'x = Rnd',
    'Debug.Print Rnd(0) = x',
    'x = Rnd(-5): y = Rnd: z = Rnd(-5)',
    'Debug.Print x = z; Rnd = y',
    'Randomize',
    'Debug.Print Rnd >= 0'
  ].join('\n'));
  assert.deepEqual(out, ['TrueTrueTrue', 'True', 'True', 'TrueTrue', 'True']);
  const first = await lines('Debug.Print Rnd; Rnd');
  const second = await lines('Debug.Print Rnd; Rnd');
  assert.deepEqual(first, second, 'a fresh Runtime starts from the same seed');
});

test('conversion functions', async function () {
  await table([
    ['CBool(1)', 'True'], ['CByte("200")', '200'], ['CInt("12.5")', '12'], ['CLng(12.5)', '12'], ['CSng(1 / 3)', '0.3333333'], ['CDbl("1.25")', '1.25'],
    ['CCur(1.23455)', '1.2346'], ['CCur(1.23445)', '1.2344'], ['CStr(12.5)', '12.5'], ['CStr(#1/2/2026#)', '1/2/2026'], ['CDate("1/2/2026") + 1', '1/3/2026'],
    ['CVar(5) + 1', '6'], ['TypeName(CStr(5))', 'String'], ['TypeName(CDate(1))', 'Date'], ['TypeName(CBool(1))', 'Boolean'], ['CSng(123456789)', '123456800']
  ]);
});

test('inspection functions', async function () {
  await table([
    ['IsNumeric(5)', 'True'], ['IsNumeric("5")', 'True'], ['IsNumeric(" 1.5e3 ")', 'True'], ['IsNumeric("&HFF")', 'True'], ['IsNumeric("abc")', 'False'],
    ['IsNumeric("")', 'False'], ['IsNumeric(e)', 'True'], ['IsNumeric(True)', 'True'], ['IsNumeric(Null)', 'False'], ['IsNumeric(#1/1/2026#)', 'False'], ['IsNumeric("12abc")', 'False'],
    ['IsDate(#1/1/2026#)', 'True'], ['IsDate("1/1/2026")', 'True'], ['IsDate("3:30 PM")', 'True'], ['IsDate("hello")', 'False'], ['IsDate(5)', 'False'], ['IsDate("2/30/2026")', 'False'],
    ['IsEmpty(e)', 'True'], ['IsEmpty(0)', 'False'], ['IsEmpty("")', 'False'], ['IsEmpty(Null)', 'False'], ['IsEmpty(Empty)', 'True'],
    ['IsNull(Null)', 'True'], ['IsNull(e)', 'False'], ['IsNull(0)', 'False'],
    ['IsArray(a)', 'True'], ['IsArray(d)', 'True'], ['IsArray(Array())', 'True'], ['IsArray(e)', 'False'], ['IsArray("abc")', 'False'],
    ['IsObject(Nothing)', 'True'], ['IsObject(o)', 'True'], ['IsObject(e)', 'False'], ['IsObject(5)', 'False'], ['IsObject(a)', 'False']
  ], 'Dim e, a(2), d() As Long, o As Object');
});

test('IsMissing is True only for an omitted Variant parameter without a default', async function () {
  assert.deepEqual(await lines([
    'Function Probe(Optional a, Optional b = 5, Optional c As Long, Optional d As String)',
    '  Probe = IsMissing(a) & IsMissing(b) & IsMissing(c) & IsMissing(d) & "/" & b & "/" & c & "/[" & d & "]"',
    'End Function',
    'Debug.Print Probe()',
    'Debug.Print Probe(1, 2, 3, "x")',
    'Debug.Print Probe(, 7)',
    'Debug.Print Probe(c:=9)'
  ].join('\n')), ['TrueFalseFalseFalse/5/0/[]', 'FalseFalseFalseFalse/2/3/[x]', 'TrueFalseFalseFalse/7/0/[]', 'TrueFalseFalseFalse/5/9/[]']);
});

test('Now, Date, Time and Timer read the host clock', async function () {
  await table([
    ['Now', '12/14/2026 3:30:45 PM'], ['Date', '12/14/2026'], ['Time', '3:30:45 PM'], ['Timer', '55845'], ['Now()', '12/14/2026 3:30:45 PM'], ['Date()', '12/14/2026'],
    ['TypeName(Now)', 'Date'], ['TypeName(Timer)', 'Long'], ['Date + Time = Now', 'True'], ['Date$', '12/14/2026']
  ]);
  const custom = await lines('Debug.Print Now; " "; Timer', { host: { now: function () { return new Date(2001, 1, 3, 4, 5, 6, 500); } } });
  assert.deepEqual(custom, ['2/3/2001 4:05:06 AM 14706.5']);
  const real = await run('Debug.Print Year(Now) >= 2024', { host: { now: undefined } });
  assert.deepEqual(real.lines, ['True']);
});

test('date parts', async function () {
  await table([
    ['Year(d)', '2026'], ['Month(d)', '12'], ['Day(d)', '14'], ['Hour(d)', '15'], ['Minute(d)', '30'], ['Second(d)', '45'],
    ['Weekday(d)', '2'], ['Weekday(d, vbMonday)', '1'], ['Weekday(d, vbSunday)', '2'], ['Weekday(#12/13/2026#)', '1'], ['Weekday(#12/19/2026#)', '7'], ['Weekday(d, vbSaturday)', '3'],
    ['Year("1/2/2003")', '2003'], ['Hour(#12:00:00 AM#)', '0'], ['Hour(0.75)', '18'], ['Day(#2/29/2024#)', '29'], ['Month(1)', '12'], ['Year(0)', '1899']
  ], 'Dim d\nd = #12/14/2026 3:30:45 PM#');
  await raises('x = Weekday(#1/1/2026#, 9)', 5);
  await raises('x = Year("never")', 13);
});

test('DateSerial, TimeSerial, DateValue, TimeValue', async function () {
  await table([
    ['DateSerial(2026, 12, 14)', '12/14/2026'], ['DateSerial(2026, 13, 1)', '1/1/2027'], ['DateSerial(2026, 1, 0)', '12/31/2025'], ['DateSerial(2026, 3, -1)', '2/27/2026'],
    ['DateSerial(2024, 2, 30)', '3/1/2024'], ['DateSerial(26, 1, 1)', '1/1/2026'], ['DateSerial(99, 1, 1)', '1/1/1999'], ['DateSerial(2026, 0, 15)', '12/15/2025'],
    ['TimeSerial(15, 30, 45)', '3:30:45 PM'], ['TimeSerial(0, 0, 0)', '12:00:00 AM'], ['TimeSerial(0, 90, 0)', '1:30:00 AM'], ['TimeSerial(25, 0, 0)', '12/31/1899 1:00:00 AM'],
    ['TimeSerial(12, -30, 0)', '11:30:00 AM'], ['DateSerial(2026, 1, 1) + TimeSerial(6, 0, 0)', '1/1/2026 6:00:00 AM'],
    ['DateValue("12/14/2026 3:30 PM")', '12/14/2026'], ['DateValue(#12/14/2026 3:30:00 PM#)', '12/14/2026'], ['DateValue("December 14, 2026")', '12/14/2026'],
    ['TimeValue("12/14/2026 3:30 PM")', '3:30:00 PM'], ['TimeValue("15:30:45")', '3:30:45 PM'], ['CDbl(TimeValue("6:00"))', '0.25']
  ]);
  await raisesAll([['DateValue("soon")', 13], ['TimeValue("late")', 13], ['DateSerial(20000, 1, 1)', 5]]);
});

test('DateAdd', async function () {
  await table([
    ['DateAdd("d", 1, d)', '1/1/2027 3:30:45 PM'], ['DateAdd("d", -31, d)', '11/30/2026 3:30:45 PM'], ['DateAdd("yyyy", 1, d)', '12/31/2027 3:30:45 PM'],
    ['DateAdd("m", 2, d)', '2/28/2027 3:30:45 PM'], ['DateAdd("m", -1, d)', '11/30/2026 3:30:45 PM'], ['DateAdd("q", 1, d)', '3/31/2027 3:30:45 PM'],
    ['DateAdd("ww", 1, d)', '1/7/2027 3:30:45 PM'], ['DateAdd("w", 1, d)', '1/1/2027 3:30:45 PM'], ['DateAdd("y", 1, d)', '1/1/2027 3:30:45 PM'],
    ['DateAdd("h", 10, d)', '1/1/2027 1:30:45 AM'], ['DateAdd("n", 30, d)', '12/31/2026 4:00:45 PM'], ['DateAdd("s", 15, d)', '12/31/2026 3:31:00 PM'],
    ['DateAdd("s", -86400, d)', '12/30/2026 3:30:45 PM'], ['DateAdd("yyyy", 1, #2/29/2024#)', '2/28/2025'], ['DateAdd("m", 1, #1/31/2026#)', '2/28/2026'],
    ['DateAdd("M", 12, #1/15/2026#)', '1/15/2027'], ['DateAdd("d", 1, "12/14/2026")', '12/15/2026'], ['DateAdd("h", 1, #11:30:00 PM#)', '12/31/1899 12:30:00 AM']
  ], 'Dim d\nd = #12/31/2026 3:30:45 PM#');
  await raises('x = DateAdd("x", 1, Now)', 5);
});

test('DateDiff', async function () {
  await table([
    ['DateDiff("d", #1/1/2026#, #12/14/2026#)', '347'], ['DateDiff("d", #12/14/2026#, #1/1/2026#)', '-347'], ['DateDiff("yyyy", #12/31/2025#, #1/1/2026#)', '1'],
    ['DateDiff("m", #1/31/2026#, #2/1/2026#)', '1'], ['DateDiff("m", #1/1/2025#, #12/14/2026#)', '23'], ['DateDiff("q", #1/1/2026#, #12/14/2026#)', '3'],
    ['DateDiff("w", #12/1/2026#, #12/14/2026#)', '1'], ['DateDiff("ww", #12/12/2026#, #12/14/2026#)', '1'], ['DateDiff("ww", #12/14/2026#, #12/19/2026#)', '0'],
    ['DateDiff("ww", #12/13/2026#, #12/14/2026#, vbMonday)', '1'], ['DateDiff("h", #12/14/2026 1:59:00 AM#, #12/14/2026 2:01:00 AM#)', '1'],
    ['DateDiff("n", #12/14/2026 1:00:00 AM#, #12/14/2026 2:30:00 AM#)', '90'], ['DateDiff("s", #12/14/2026 1:00:00 AM#, #12/14/2026 1:01:01 AM#)', '61'],
    ['DateDiff("h", #12/13/2026 11:00:00 PM#, #12/14/2026 1:00:00 AM#)', '2'], ['DateDiff("y", #1/1/2026#, #1/3/2026#)', '2'], ['DateDiff("d", "1/1/2026", "1/2/2026")', '1'],
    ['DateDiff("d", #12/14/2026 11:00:00 PM#, #12/15/2026 1:00:00 AM#)', '1']
  ]);
  await raises('x = DateDiff("zz", Now, Now)', 5);
});

test('DatePart', async function () {
  await table([
    ['DatePart("yyyy", d)', '2026'], ['DatePart("q", d)', '4'], ['DatePart("m", d)', '12'], ['DatePart("y", d)', '348'], ['DatePart("d", d)', '14'],
    ['DatePart("w", d)', '2'], ['DatePart("w", d, vbMonday)', '1'], ['DatePart("ww", d)', '51'], ['DatePart("h", d)', '15'], ['DatePart("n", d)', '30'], ['DatePart("s", d)', '45'],
    ['DatePart("ww", #1/1/2026#)', '1'], ['DatePart("ww", #1/4/2026#)', '2'], ['DatePart("ww", #12/31/2026#)', '53'], ['DatePart("q", #3/31/2026#)', '1'], ['DatePart("y", #2/1/2026#)', '32'],
    ['DatePart("ww", #1/1/2027#, vbMonday, vbFirstFourDays)', '53'], ['DatePart("ww", #1/4/2027#, vbMonday, vbFirstFourDays)', '1'], ['DatePart("ww", #1/1/2027#, vbMonday, vbFirstFullWeek)', '52']
  ], 'Dim d\nd = #12/14/2026 3:30:45 PM#');
});

test('MonthName and WeekdayName', async function () {
  await table([
    ['MonthName(1)', 'January'], ['MonthName(12)', 'December'], ['MonthName(9, True)', 'Sep'], ['MonthName(5, False)', 'May'],
    ['WeekdayName(1)', 'Sunday'], ['WeekdayName(7)', 'Saturday'], ['WeekdayName(2, True)', 'Mon'], ['WeekdayName(1, False, vbMonday)', 'Monday'],
    ['WeekdayName(7, False, vbMonday)', 'Sunday'], ['WeekdayName(Weekday(#12/14/2026#))', 'Monday'], ['MonthName(Month(#12/14/2026#))', 'December']
  ]);
  await raisesAll([['MonthName(0)', 5], ['MonthName(13)', 5], ['WeekdayName(0)', 5], ['WeekdayName(8)', 5]]);
});

test('Format: numeric patterns', async function () {
  await table([
    ['Format(5)', '5'], ['Format(1234.5)', '1234.5'], ['Format("abc")', 'abc'], ['Format(True)', 'True'],
    ['Format(5, "0")', '5'], ['Format(5.5, "0")', '6'], ['Format(4.5, "0")', '5'], ['Format(0.4, "0")', '0'], ['Format(5, "000")', '005'], ['Format(1234, "000")', '1234'],
    ['Format(3.14159, "0.00")', '3.14'], ['Format(3.145, "0.00")', '3.15'], ['Format(2.5, "0.00")', '2.50'], ['Format(0.5, "0.00")', '0.50'], ['Format(0.5, "#.00")', '.50'],
    ['Format(1234567.891, "#,##0.00")', '1,234,567.89'], ['Format(1234, "#,##0")', '1,234'], ['Format(123, "#,##0")', '123'], ['Format(0, "#,##0")', '0'], ['Format(1000000, "#,###")', '1,000,000'],
    ['Format(5, "#")', '5'], ['"[" & Format(0, "#") & "]"', '[]'], ['Format(12.5, "#.##")', '12.5'], ['Format(12, "#.##")', '12.'], ['Format(12.345, "#.##")', '12.35'],
    ['Format(-5, "0.00")', '-5.00'], ['Format(-1234.5, "#,##0.00")', '-1,234.50'], ['Format(0.256, "0%")', '26%'], ['Format(0.256, "0.0%")', '25.6%'], ['Format(1, "0%")', '100%'],
    ['Format(1234.5, "$#,##0.00")', '$1,234.50'], ['Format(5, "0.00 ""units""")', '5.00 units'], ['Format(5, "\\#0")', '#5'], ['Format(1234567, "0,")', '1235'],
    ['Format(5, "0.00;(0.00)")', '5.00'], ['Format(-5, "0.00;(0.00)")', '(5.00)'], ['Format(0, "0.00;(0.00);zero")', 'zero'], ['Format(-5, "0;minus 0")', 'minus 5'],
    ['Format(12345.678, "0.00E+00")', '1.23E+04'], ['Format(0.00012, "0.0E-00")', '1.2E-04'], ['Format(12345, "0.0E-00")', '1.2E04'],
    ['Format("12.5", "0.00")', '12.50'], ['Format("abc", "0.00")', 'abc'], ['Format(1.005, "0.00")', '1.01'], ['Format(999.999, "0.00")', '1000.00'], ['Format(5551234, "000-0000")', '555-1234']
  ]);
});

test('Format: named numeric formats', async function () {
  await table([
    ['Format(1234.567, "General Number")', '1234.567'], ['Format(1234.567, "Fixed")', '1234.57'], ['Format(0.5, "Fixed")', '0.50'], ['Format(1234.567, "Standard")', '1,234.57'],
    ['Format(0.256, "Percent")', '25.60%'], ['Format(1234.567, "Currency")', '$1,234.57'], ['Format(-1234.567, "Currency")', '($1,234.57)'], ['Format(1234.567, "fixed")', '1234.57'],
    ['Format(1, "Yes/No")', 'Yes'], ['Format(0, "Yes/No")', 'No'], ['Format(True, "True/False")', 'True'], ['Format(0, "True/False")', 'False'], ['Format(5, "On/Off")', 'On'],
    ['Format(12345.678, "Scientific")', '1.23E+04']
  ]);
});

test('Format: date patterns', async function () {
  await table([
    ['Format(d, "yyyy-mm-dd")', '2026-12-04'], ['Format(d, "yy/m/d")', '26/12/4'], ['Format(d, "d mmm yyyy")', '4 Dec 2026'], ['Format(d, "dddd, mmmm d, yyyy")', 'Friday, December 4, 2026'],
    ['Format(d, "ddd dd")', 'Fri 04'], ['Format(d, "hh:nn:ss")', '15:07:09'], ['Format(d, "h:n:s")', '15:7:9'], ['Format(d, "h:nn AM/PM")', '3:07 PM'], ['Format(d, "hh:nn:ss am/pm")', '03:07:09 pm'],
    ['Format(d, "hh:mm")', '15:07'], ['Format(d, "mm/dd/yyyy hh:mm:ss")', '12/04/2026 15:07:09'], ['Format(d, "m/d/yy")', '12/4/26'], ['Format(d, "q")', '4'], ['Format(d, "y")', '338'],
    ['Format(d, "yyyy ""at"" hh")', '2026 at 15'], ['Format(#1/5/2026 9:00:00 AM#, "h AM/PM")', '9 AM'], ['Format(#1/5/2026 12:30:00 AM#, "h:nn AM/PM")', '12:30 AM'],
    ['Format(#1/5/2026#, "mmmm")', 'January'], ['Format("12/4/2026", "yyyy")', '2026'], ['Format(46370, "mm/dd/yyyy")', '12/14/2026'], ['Format(d, "hh:nn A/P")', '03:07 P']
  ], 'Dim d\nd = #12/4/2026 3:07:09 PM#');
});

test('Format: named date formats', async function () {
  await table([
    ['Format(d, "General Date")', '12/4/2026 3:07:09 PM'], ['Format(d, "Short Date")', '12/4/2026'], ['Format(d, "Long Date")', 'Friday, December 4, 2026'],
    ['Format(d, "Medium Date")', '04-Dec-26'], ['Format(d, "Short Time")', '15:07'], ['Format(d, "Long Time")', '3:07:09 PM'], ['Format(d, "Medium Time")', '03:07 PM'],
    ['Format(d, "short date")', '12/4/2026'], ['Format(#1/2/2026#, "General Date")', '1/2/2026']
  ], 'Dim d\nd = #12/4/2026 3:07:09 PM#');
});

test('Format: text patterns and Null', async function () {
  await table([['Format("Hello", ">")', 'HELLO'], ['Format("Hello", "<")', 'hello'], ['Format("abc", "@@@@@") & "|"', '  abc|'], ['Format("abc", "!@@@@@") & "|"', 'abc  |'], ['"[" & Format(Null, "0.00") & "]"', '[]']]);
});

test('IIf, Choose, Switch', async function () {
  await table([
    ['IIf(True, "a", "b")', 'a'], ['IIf(False, "a", "b")', 'b'], ['IIf(5 > 3, 1, 2) + 10', '11'], ['IIf("", 1, 2)', '?'],
    ['Choose(1, "a", "b", "c")', 'a'], ['Choose(3, "a", "b", "c")', 'c'], ['Choose(2.4, "a", "b", "c")', 'b'], ['IsNull(Choose(0, "a"))', 'True'], ['IsNull(Choose(4, "a", "b", "c"))', 'True'],
    ['Switch(False, "a", True, "b", True, "c")', 'b'], ['IsNull(Switch(False, "a"))', 'True'], ['Switch(1 > 2, "x", 2 > 1, "y")', 'y']
  ].filter(function (row) { return row[1] !== '?'; }));
  await raises('x = IIf("", 1, 2)', 13);
  await raises('x = Switch(True, 1, False)', 5);
  assert.deepEqual(await lines([
    'Dim calls',
    'Function Touch(v)',
    '  calls = calls + 1',
    '  Touch = v',
    'End Function',
    'x = IIf(True, Touch(1), Touch(2))',
    'Debug.Print x; calls'
  ].join('\n')), ['12'], 'IIf evaluates both branches');
  await raises('x = IIf(True, 1, 1 / 0)', 11);
});

test('Array, LBound, UBound', async function () {
  assert.deepEqual(await lines([
    'Dim a, e, m(1 To 3, -1 To 1), d() As Long',
    'a = Array(10, "x", 2.5)',
    'Debug.Print LBound(a); UBound(a); a(0); a(1); a(2)',
    'e = Array()',
    'Debug.Print LBound(e); UBound(e)',
    'Debug.Print LBound(m); UBound(m); LBound(m, 1); UBound(m, 1); LBound(m, 2); UBound(m, 2)',
    'a = Array(Array(1, 2), Array(3, 4))',
    'Debug.Print a(1)(0); UBound(a(0))',
    'ReDim d(5)',
    'Debug.Print UBound(d)'
  ].join('\n')), ['0210x2.5', '0-1', '1313-11', '31', '5']);
  assert.deepEqual(await lines('Option Base 1\nDim a, b(3)\na = Array(10, 20)\nDebug.Print LBound(a); UBound(a); a(1); LBound(b)'), ['12101']);
  await raisesAll([['UBound(5)', 13], ['UBound(d)', 9], ['LBound(d)', 9], ['UBound(m, 3)', 9], ['UBound(m, 0)', 9]], 'Dim d() As Long, m(2, 2)');
});

test('RGB', async function () {
  await table([['RGB(255, 0, 0)', '255'], ['RGB(0, 255, 0)', '65280'], ['RGB(0, 0, 255)', '16711680'], ['RGB(1, 2, 3)', '197121'], ['RGB(300, 0, 0)', '255'], ['RGB(255, 255, 255) = vbWhite', 'True']]);
  await raises('x = RGB(-1, 0, 0)', 5);
});

test('MsgBox and InputBox delegate to the host', async function () {
  const seen = [];
  const host = {
    msgBox: function (prompt, buttons, title) { seen.push(['msg', prompt, buttons, title]); return 6; },
    inputBox: function (prompt, title, text) { seen.push(['input', prompt, title, text]); return 'typed'; }
  };
  const out = await lines([
    'Debug.Print MsgBox("Sure?", vbYesNo + vbQuestion, "Confirm") = vbYes',
    'MsgBox "Hello"',
    'Debug.Print InputBox("Name?", "Ask", "nobody")',
    'Debug.Print InputBox("Again?")',
    'MsgBox prompt:="Named", title:="T"',
    'MsgBox 42'
  ].join('\n'), { host: host });
  assert.deepEqual(out, ['True', 'typed', 'typed']);
  assert.deepEqual(seen, [
    ['msg', 'Sure?', 36, 'Confirm'], ['msg', 'Hello', 0, undefined], ['input', 'Name?', 'Ask', 'nobody'], ['input', 'Again?', undefined, ''],
    ['msg', 'Named', 0, 'T'], ['msg', '42', 0, undefined]
  ]);
});

test('MsgBox and InputBox wait for a promise from the host', async function () {
  const host = {
    msgBox: function () { return new Promise(function (resolve) { setTimeout(function () { resolve(7); }, 5); }); },
    inputBox: function () { return Promise.resolve(null); }
  };
  assert.deepEqual(await lines('Debug.Print MsgBox("x", vbYesNo) = vbNo; "["; InputBox("y"); "]"', { host: host }), ['True[]']);
});

test('without host functions MsgBox prints its prompt and returns vbOK, InputBox returns its default', async function () {
  assert.deepEqual(await lines('Debug.Print MsgBox("Saved") = vbOK\nDebug.Print "["; InputBox("Name?"); "]"; InputBox("Name?", , "anon")\nMsgBox "a" & 1'), ['Saved', 'True', '[]anon', 'a1']);
});

test('constants', async function () {
  await table([
    ['Len(vbCrLf) & Asc(vbCr) & Asc(vbLf) & Asc(vbTab)', '213109'], ['"[" & vbNullString & "]"', '[]'], ['vbNewLine = vbCrLf', 'True'],
    ['vbOKOnly & vbOKCancel & vbAbortRetryIgnore & vbYesNoCancel & vbYesNo & vbRetryCancel', '012345'], ['vbCritical & " " & vbQuestion & " " & vbExclamation & " " & vbInformation', '16 32 48 64'],
    ['vbOK & vbCancel & vbAbort & vbRetry & vbIgnore & vbYes & vbNo', '1234567'], ['vbDefaultButton1 & " " & vbDefaultButton2 & " " & vbDefaultButton3', '0 256 512'],
    ['vbEmpty & vbNull & vbInteger & vbLong & vbSingle & vbDouble & vbCurrency & vbDate & vbString & vbObject', '0123456789'],
    ['vbError & " " & vbBoolean & " " & vbVariant & " " & vbByte & " " & vbArray', '10 11 12 17 8192'], ['vbBinaryCompare & vbTextCompare', '01'],
    ['vbSunday & vbMonday & vbTuesday & vbWednesday & vbThursday & vbFriday & vbSaturday', '1234567'], ['vbUseSystemDayOfWeek & vbUseSystem & vbFirstJan1 & vbFirstFourDays & vbFirstFullWeek', '00123'],
    ['VBCRLF = vbcrlf', 'True']
  ]);
});

test('built-in names ignore case and accept a type character', async function () {
  await table([['LEN("abc")', '3'], ['ucase$("a")', 'A'], ['mId("hello", 2, 2)', 'el'], ['cstr(5) & STR$(5)', '5 5']]);
});

test('a user procedure of the same name takes precedence over a built-in', async function () {
  assert.deepEqual(await lines('Function Len(s)\n  Len = "mine:" & s\nEnd Function\nDebug.Print Len("abc")\nDebug.Print UCase("x")'), ['mine:abc', 'X']);
  assert.deepEqual(await lines('Dim Left\nLeft = 5\nDebug.Print Left + 1'), ['6']);
});

test('wrong numbers of arguments to a built-in', async function () {
  await raisesAll([['Len()', 449], ['Len("a", "b")', 450], ['Mid("a")', 449], ['Left("abc")', 449], ['Now(1)', 450], ['UCase(, "a")', 450], ['Left(, 2)', 449]]);
});

test('BasicScript.reservedNames lists every keyword and built-in name', function () {
  const names = BasicScript.reservedNames;
  ['Dim', 'If', 'Class', 'New', 'Debug', 'Len', 'MsgBox', 'vbCrLf', 'DateAdd', 'Format', 'Nothing', 'String', 'Date'].forEach(function (name) {
    assert.ok(names.indexOf(name) >= 0, name);
  });
  ['Page', 'Control', 'Storage', 'Main'].forEach(function (name) {
    assert.equal(names.indexOf(name), -1, name + ' must stay available to the host');
  });
  assert.equal(new Set(names.map(function (n) { return n.toLowerCase(); })).size, names.length, 'no duplicates');
});
