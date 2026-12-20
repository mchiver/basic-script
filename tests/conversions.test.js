'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, lines, table, raises, raisesAll } = require('./helpers/basic');

test('number to string', async function () {
  await table([
    ['0', '0'], ['0.5', '0.5'], ['-0.5', '-0.5'], ['100000', '100000'], ['0.1 + 0.2', '0.3'],
    ['1E+20', '1E+20'], ['1.5E-10', '1.5E-10'], ['1 / 3', '0.333333333333333'], ['2 / 3', '0.666666666666667'],
    ['123456789012345', '123456789012345'], ['999999999999999', '999999999999999'],
    ['1234567890123456', '1.23456789012346E+15'], ['1E15', '1E+15'], ['1E14', '100000000000000'],
    ['0.00001', '0.00001'], ['0.000001', '1E-06'], ['0.000012345', '0.000012345'], ['1.5E-7', '1.5E-07'],
    ['12345.678', '12345.678'], ['-12345.678', '-12345.678'], ['1E100', '1E+100'], ['-2.5E-100', '-2.5E-100'],
    ['100 * 1.1', '110'], ['3.0', '3'], ['-0', '0'], ['1.23456789012345678', '1.23456789012346'],
    ['0.1 * 3', '0.3'], ['1E21 + 1', '1E+21'], ['123456789.123456789', '123456789.123457']
  ]);
});

test('string to number', async function () {
  await table([
    ['"12" + 1', '13'], ['" 12 " * 2', '24'], ['"-1.5" + 0', '-1.5'], ['"+3" + 0', '3'], ['".5" + 0', '0.5'], ['"5." + 0', '5'],
    ['"1e3" + 0', '1000'], ['"1.5E-3" + 0', '0.0015'], ['"&HFF" + 0', '255'], ['"&hff" + 0', '255'], ['"&O17" + 0', '15'],
    ['CDbl("  42  ")', '42'], ['CLng("1e2")', '100'], ['CInt("&H10")', '16']
  ]);
  await raisesAll([
    ['"abc" + 1', 13], ['"" + 1', 13], ['CDbl("")', 13], ['CDbl("1,000")', 13], ['CDbl("12abc")', 13], ['CDbl("1 2")', 13],
    ['CInt("one")', 13], ['"--5" * 1', 13], ['CDbl("&HZZ")', 13], ['CDbl("1e")', 13]
  ]);
});

test('Boolean, Empty and Null in conversions', async function () {
  await table([
    ['True + 0', '-1'], ['False + 0', '0'], ['True * 5', '-5'], ['CInt(True)', '-1'], ['CStr(True)', 'True'], ['CStr(False)', 'False'],
    ['e + 5', '5'], ['e & "x"', 'x'], ['"[" & e & "]"', '[]'], ['CStr(e)', ''], ['CLng(e)', '0'], ['CBool(e)', 'False'],
    ['IsNull(Null + 1)', 'True'], ['IsNull(Null & "x")', 'False'], ['Null & "x"', 'x'], ['Null', 'Null'],
    ['CBool(5)', 'True'], ['CBool(0)', 'False'], ['CBool("True")', 'True'], ['CBool("false")', 'False'], ['CBool("0")', 'False'], ['CBool("2")', 'True']
  ], 'Dim e');
  await raisesAll([['CInt(Null)', 94], ['CStr(Null)', 94], ['CBool(Null)', 94], ['CBool("yes")', 13], ['Len(Null)', 94]]);
  await raises('Dim s As String\ns = Null', 94);
  await raises('Dim n As Long\nn = Null', 94);
});

test('Byte, Integer and Long round half to even and check their range', async function () {
  await table([
    ['CByte(254.5)', '254'], ['CByte(0.5)', '0'], ['CByte(1.5)', '2'], ['CByte(255)', '255'],
    ['CInt(2.5)', '2'], ['CInt(3.5)', '4'], ['CInt(-2.5)', '-2'], ['CInt(-3.5)', '-4'], ['CInt(2.4)', '2'], ['CInt(2.6)', '3'],
    ['CInt(32767)', '32767'], ['CInt(-32768)', '-32768'], ['CInt(32767.4)', '32767'],
    ['CLng(2147483647)', '2147483647'], ['CLng(-2147483648)', '-2147483648'], ['CLng(0.5)', '0'], ['CLng(1.5)', '2'], ['CLng("2.5")', '2']
  ]);
  await raisesAll([
    ['CByte(256)', 6], ['CByte(-1)', 6], ['CByte(255.5)', 6], ['CInt(32768)', 6], ['CInt(32767.5)', 6], ['CInt(-32769)', 6],
    ['CLng(2147483648)', 6], ['CLng(-2147483649)', 6], ['CLng(1E20)', 6]
  ]);
});

test('a declared type constrains the variable on assignment', async function () {
  assert.deepEqual(await lines([
    'Dim b As Byte, i As Integer, l As Long, s As Single, d As Double, c As Currency, f As Boolean, t As String, v',
    'b = 2.5: i = 3.5: l = -2.5: s = 1 / 3: d = 1 / 3: c = 1.23456: f = 7: t = 1.5',
    'Debug.Print b; " "; i; " "; l; " "; s; " "; d; " "; c; " "; f; " "; t',
    'c = 2.00005: Debug.Print c',
    'c = 2.00015: Debug.Print c',
    's = 123456789: Debug.Print s',
    's = 0.1: Debug.Print s',
    's = 16777217: Debug.Print s',
    'f = 0: Debug.Print f',
    'f = "True": Debug.Print f',
    't = True: Debug.Print t',
    't = #1/2/2026#: Debug.Print t',
    'i = "12": Debug.Print i + 1',
    'i = True: Debug.Print i',
    'v = 32767 + 1: Debug.Print v',
    'l = 32767: l = l * 2: Debug.Print l'
  ].join('\n')), [
    '2 4 -2 0.3333333 0.333333333333333 1.2346 True 1.5',
    '2', '2.0002', '123456800', '0.1', '16777220', 'False', 'True', 'True', '1/2/2026', '13', '-1', '32768', '65534'
  ]);
  await raises('Dim b As Byte\nb = 256', 6);
  await raises('Dim i As Integer\ni = 32767\ni = i + 1', 6);
  await raises('Dim i As Integer\ni = -32769', 6);
  await raises('Dim l As Long\nl = 2147483647\nl = l + 1', 6);
  await raises('Dim i As Integer\ni = "abc"', 13);
  await raises('Dim f As Boolean\nf = "maybe"', 13);
  await raises('Dim d As Date\nd = "not a date"', 13);
  await raises('Dim c As Currency\nc = 1E15', 6);
});

test('intermediate results are not limited by the declared type', async function () {
  assert.deepEqual(await lines('Dim i As Integer, j As Integer\ni = 30000: j = 30000\nDebug.Print i + j\nDebug.Print i * j \\ 30000'), ['60000', '30000']);
});

test('default values', async function () {
  assert.deepEqual(await lines([
    'Dim b As Byte, i As Integer, l As Long, s As Single, d As Double, c As Currency, f As Boolean, t As String, dt As Date, o As Object, v',
    'Debug.Print b; i; l; s; d; c; " "; f; " ["; t; "] "; dt; " "; o Is Nothing; " "; IsEmpty(v)',
    'Dim a(2) As Long, sa(1) As String, va(1)',
    'Debug.Print a(0); a(2); "["; sa(1); "]"; IsEmpty(va(0))'
  ].join('\n')), ['000000 False [] 12:00:00 AM True True', '00[]True']);
});

test('dates print as m/d/yyyy, with the time when it is not midnight', async function () {
  await table([
    ['#12/14/2026#', '12/14/2026'], ['#1/2/2026#', '1/2/2026'], ['#12/14/2026 3:30:00 PM#', '12/14/2026 3:30:00 PM'],
    ['#12/14/2026 00:00:05#', '12/14/2026 12:00:05 AM'], ['#12/14/2026 12:00:00#', '12/14/2026 12:00:00 PM'],
    ['#3:30:00 PM#', '3:30:00 PM'], ['#09:05:07#', '9:05:07 AM'], ['#2026-12-14#', '12/14/2026'],
    ['CDate(0)', '12:00:00 AM'], ['CDate(1)', '12/31/1899'], ['CDate(2.5)', '1/1/1900 12:00:00 PM'], ['CDate(-1.25)', '12/29/1899 6:00:00 AM'],
    ['CDate(46370)', '12/14/2026'], ['CDbl(#12/14/2026#)', '46370'], ['CDbl(#12/30/1899 6:00:00 AM#)', '0.25'],
    ['#12/14/2026# + 1', '12/15/2026'], ['#12/14/2026# + 0.5', '12/14/2026 12:00:00 PM'], ['#12/14/2026# - 14', '11/30/2026'],
    ['#12/14/2026# - #12/1/2026#', '13'], ['TypeName(#12/14/2026# + 1)', 'Date'], ['TypeName(#12/14/2026# - #12/1/2026#)', 'Integer'],
    ['#2/29/2024# + 1', '3/1/2024'], ['#12/31/1999 11:59:59 PM# + 1 / 86400', '1/1/2000'],
    ['#1/1/100#', '1/1/100'], ['#12/31/9999#', '12/31/9999']
  ]);
});

test('CDate reads the usual date and time spellings', async function () {
  await table([
    ['CDate("12/14/2026")', '12/14/2026'], ['CDate("2026-12-14")', '12/14/2026'], ['CDate("12-14-2026")', '12/14/2026'],
    ['CDate("12/14/2026 3:30:00 PM")', '12/14/2026 3:30:00 PM'], ['CDate("12/14/2026 15:30")', '12/14/2026 3:30:00 PM'],
    ['CDate("2026-12-14T15:30:00")', '12/14/2026 3:30:00 PM'], ['CDate("3:30 PM")', '3:30:00 PM'], ['CDate("15:30:45")', '3:30:45 PM'],
    ['CDate("12:00 AM")', '12:00:00 AM'], ['CDate("12:30 PM")', '12:30:00 PM'],
    ['CDate("December 14, 2026")', '12/14/2026'], ['CDate("Dec 14 2026")', '12/14/2026'], ['CDate("14 December 2026")', '12/14/2026'],
    ['CDate("14-Dec-2026")', '12/14/2026'], ['CDate("1/2/26")', '1/2/2026'], ['CDate("1/2/30")', '1/2/1930'], ['CDate("  1/2/2026  ")', '1/2/2026'],
    ['CDate(46370.5)', '12/14/2026 12:00:00 PM'], ['CDate("46370")', '12/14/2026'], ['CDate(#1/2/2026#)', '1/2/2026']
  ]);
  await raisesAll([
    ['CDate("hello")', 13], ['CDate("13/45/2026")', 13], ['CDate("2/30/2026")', 13], ['CDate("25:00")', 13], ['CDate("")', 13],
    ['CDate(1E10)', 6], ['CDate(-700000)', 6]
  ]);
});

test('TypeName and VarType infer the type of a number from its value', async function () {
  await table([
    ['TypeName(1)', 'Integer'], ['TypeName(-32768)', 'Integer'], ['TypeName(32768)', 'Long'], ['TypeName(2147483647)', 'Long'],
    ['TypeName(2147483648)', 'Double'], ['TypeName(1.5)', 'Double'], ['TypeName(l)', 'Integer'], ['TypeName(s)', 'Integer'],
    ['TypeName("x")', 'String'], ['TypeName(True)', 'Boolean'], ['TypeName(#1/1/2026#)', 'Date'], ['TypeName(e)', 'Empty'],
    ['TypeName(Null)', 'Null'], ['TypeName(Nothing)', 'Nothing'], ['TypeName(a)', 'Long()'], ['TypeName(Array(1, 2))', 'Variant()'],
    ['TypeName(st)', 'String'],
    ['VarType(1)', '2'], ['VarType(40000)', '3'], ['VarType(1.5)', '5'], ['VarType("x")', '8'], ['VarType(True)', '11'],
    ['VarType(#1/1/2026#)', '7'], ['VarType(e)', '0'], ['VarType(Null)', '1'], ['VarType(Nothing)', '9'],
    ['VarType(a)', '8195'], ['VarType(Array(1))', '8204'], ['VarType(a) = vbArray + vbLong', 'True']
  ], 'Dim l As Long, s As Single, e, a(2) As Long, st As String');
});

test('object references need Set, and Set needs an object reference', async function () {
  await raises('Dim o As Object\no = 5', 13);
  await raises('Dim v\nv = Nothing', 13);
  await raises('Dim o As Object\nSet o = 5', 424);
  await raises('Dim v\nSet v = "text"', 424);
  assert.deepEqual(await lines('Dim o As Object, v\nSet o = Nothing\nSet v = o\nDebug.Print o Is Nothing; v Is o'), ['TrueTrue']);
  await raises('Dim v\nv = H', 13, { globals: { H: {} } });
  assert.deepEqual(await lines('Dim v\nSet v = H\nDebug.Print v Is H, TypeName(v)', { globals: { H: {} } }), ['True\tObject']);
});

test('Set on a variable of another type is a compile error', async function () {
  const { compileFailure } = require('./helpers/basic');
  const e = await compileFailure('Dim n As Long\nSet n = Nothing');
  assert.match(e.message, /Set needs an Object or Variant variable/);
  assert.equal(e.line, 2);
});

test('using an object or array where a plain value is needed', async function () {
  await raises('Dim a(2)\nx = a + 1', 13);
  await raises('x = H + 1', 438, { globals: { H: {} } });
  await raises('Dim o As Object\nx = o & ""', 91);
  await raises('Dim a(2)\nDebug.Print a', 13);
});

test('the conversion helpers of the library agree with the language', function () {
  assert.equal(BasicScript.numberToString(0.1 + 0.2), '0.3');
  assert.equal(BasicScript.roundEven(2.5), 2);
  assert.equal(BasicScript.roundEven(-0.5), 0);
  assert.equal(Object.is(BasicScript.roundEven(-0.4), 0), true, 'never negative zero');
  assert.equal(BasicScript.roundDecimals(2.675, 2), 2.68);
  assert.equal(BasicScript.roundDecimals(2.665, 2), 2.66);
  assert.equal(BasicScript.parseNumber(' 1e3 '), 1000);
  assert.equal(BasicScript.parseNumber('x'), undefined);
  assert.equal(BasicScript.parseDate('nonsense'), null);
  assert.equal(BasicScript.toStr(new BasicScript.DateValue(46370)), '12/14/2026');
  assert.equal(BasicScript.typeName(BasicScript.BArray.from([1, 2])), 'Variant()');
  const there = new Date(2026, 11, 14, 15, 30, 45, 500);
  assert.equal(BasicScript.toJsDate(BasicScript.fromJsDate(there)).getTime(), there.getTime());
  const old = new Date(1850, 5, 15, 6, 0, 0);
  assert.equal(BasicScript.toJsDate(BasicScript.fromJsDate(old)).getTime(), old.getTime());
});
