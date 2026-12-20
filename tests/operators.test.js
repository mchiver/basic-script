'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { lines, table, raises, raisesAll } = require('./helpers/basic');

test('+ adds numbers, concatenates strings, and moves dates', async function () {
  await table([
    ['1 + 2', '3'], ['1.5 + 2.25', '3.75'], ['"a" + "b"', 'ab'], ['"1" + "2"', '12'], ['"3" + 4', '7'], ['4 + "3"', '7'],
    ['True + True', '-2'], ['e + e', '0'], ['e + "x"', 'x'], ['"x" + e', 'x'], ['e + 1', '1'],
    ['#1/1/2026# + 30', '1/31/2026'], ['30 + #1/1/2026#', '1/31/2026'], ['IsNull(1 + Null)', 'True'], ['IsNull(Null + "a")', 'True'],
    ['TypeName(#1/1/2026# + 1)', 'Date'], ['TypeName("a" + "b")', 'String'], ['TypeName(1 + 2)', 'Integer']
  ], 'Dim e');
  await raisesAll([['"abc" + 1', 13], ['1 + "abc"', 13], ['"" + 1', 13], ['1E308 + 1E308', 6]]);
});

test('- * /', async function () {
  await table([
    ['5 - 8', '-3'], ['"10" - 1', '9'], ['2 * 3.5', '7'], ['"2" * "3"', '6'], ['7 / 2', '3.5'], ['1 / 4', '0.25'], ['-7 / 2', '-3.5'],
    ['6 / 3', '2'], ['TypeName(6 / 3)', 'Integer'], ['#1/31/2026# - 30', '1/1/2026'], ['#1/31/2026# - #1/1/2026#', '30'],
    ['IsNull(Null * 2)', 'True'], ['IsNull(2 - Null)', 'True'], ['IsNull(Null / 2)', 'True'], ['e * 5', '0'], ['True * True', '1'],
    ['32767 + 1', '32768'], ['2147483647 + 1', '2147483648'], ['100000 * 100000', '10000000000']
  ], 'Dim e');
  await raisesAll([['1 / 0', 11], ['0 / 0', 11], ['1 / e', 11], ['"a" * 2', 13], ['1E308 * 10', 6], ['-1E308 - 1E308', 6]], 'Dim e');
});

test('\\ and Mod round both operands half to even, then truncate toward zero', async function () {
  await table([
    ['7 \\ 2', '3'], ['-7 \\ 2', '-3'], ['7 \\ -2', '-3'], ['-7 \\ -2', '3'], ['7.5 \\ 2', '4'], ['6.5 \\ 2', '3'], ['7 \\ 2.5', '3'], ['7 \\ 3.5', '1'],
    ['7 Mod 3', '1'], ['-7 Mod 3', '-1'], ['7 Mod -3', '1'], ['-7 Mod -3', '-1'], ['7.5 Mod 3', '2'], ['6.5 Mod 4', '2'], ['10 Mod 2.5', '0'], ['10 Mod 3.5', '2'],
    ['"9" \\ "2"', '4'], ['9 Mod "5"', '4'], ['IsNull(Null \\ 2)', 'True'], ['IsNull(5 Mod Null)', 'True'], ['0 \\ 5', '0'], ['-1 \\ 5', '0'], ['-0.4 Mod 5', '0']
  ]);
  await raisesAll([['5 \\ 0', 11], ['5 Mod 0', 11], ['5 \\ 0.4', 11], ['5 Mod 0.5', 11], ['5 \\ "x"', 13]]);
});

test('^', async function () {
  await table([
    ['2 ^ 10', '1024'], ['2 ^ -1', '0.5'], ['4 ^ 0.5', '2'], ['-2 ^ 2', '-4'], ['(-2) ^ 2', '4'], ['(-2) ^ 3', '-8'], ['(-8) ^ -1', '-0.125'],
    ['2 ^ 3 ^ 2', '64'], ['0 ^ 0', '1'], ['10 ^ 15', '1E+15'], ['IsNull(Null ^ 2)', 'True'], ['"2" ^ "3"', '8']
  ]);
  await raisesAll([['(-8) ^ 0.5', 5], ['(-1) ^ 1.5', 5], ['10 ^ 400', 6], ['0 ^ -1', 11]]);
});

test('unary minus and plus', async function () {
  await table([['-5', '-5'], ['- -5', '5'], ['-"3"', '-3'], ['+"3"', '3'], ['-True', '1'], ['IsNull(-Null)', 'True'], ['-e', '0'], ['2 - -2', '4'], ['2 * -3', '-6']], 'Dim e');
  await raisesAll([['-"abc"', 13], ['+"abc"', 13]]);
});

test('& converts both sides to strings', async function () {
  await table([
    ['"a" & "b"', 'ab'], ['1 & 2', '12'], ['1.5 & "x"', '1.5x'], ['True & False', 'TrueFalse'], ['"[" & Null & "]"', '[]'],
    ['IsNull(Null & Null)', 'True'], ['e & e', ''], ['#1/2/2026# & "!"', '1/2/2026!'], ['1 + 2 & 3 + 4', '37'], ['"a" & 1 + 2', 'a3'],
    ['TypeName(1 & 2)', 'String']
  ], 'Dim e');
});

test('comparison of numbers and of strings', async function () {
  await table([
    ['1 < 2', 'True'], ['2 < 1', 'False'], ['1 <= 1', 'True'], ['1 >= 2', 'False'], ['1 = 1', 'True'], ['1 <> 1', 'False'], ['2 > 1', 'True'],
    ['1 = 1.0', 'True'], ['0.1 + 0.2 = 0.3', 'False'], ['"a" < "b"', 'True'], ['"a" = "A"', 'False'], ['"B" < "a"', 'True'], ['"abc" < "abd"', 'True'],
    ['"abc" < "ab"', 'False'], ['"" < "a"', 'True'], ['"10" < "9"', 'True'], ['"a" <> "b"', 'True'], ['"a" >= "a"', 'True'], ['"Z" > "A"', 'True'],
    ['TypeName(1 < 2)', 'Boolean']
  ]);
});

test('comparison across types goes through numbers', async function () {
  await table([
    ['"10" = 10', 'True'], ['10 = "10"', 'True'], ['"10" > 9', 'True'], ['" 5 " = 5', 'True'], ['"1e2" = 100', 'True'],
    ['True = -1', 'True'], ['False = 0', 'True'], ['True < False', 'True'], ['True = 1', 'False'],
    ['e = 0', 'True'], ['e = ""', 'True'], ['e = e', 'True'], ['e < 1', 'True'], ['"" = e', 'True'], ['e = "a"', 'False'],
    ['#1/2/2026# > #1/1/2026#', 'True'], ['#12/30/1899# = 0', 'True'], ['#1/1/2026# = "1/1/2026"', 'True'], ['#1/1/2026# = 46023', 'True'],
    ['"True" = True', 'True'],
    ['IsNull(Null = Null)', 'True'], ['IsNull(1 < Null)', 'True'], ['IsNull(Null <> "a")', 'True']
  ], 'Dim e');
  await raisesAll([['"abc" = 1', 13], ['1 < "abc"', 13], ['"" = 0', 13], ['"x" > True', 13]]);
});

test('Option Compare Text makes string comparison ignore case', async function () {
  await table([['"a" = "A"', 'True'], ['"abc" < "ABD"', 'True'], ['"B" < "a"', 'False'], ['"ABC" Like "a*"', 'True'], ['"a" <> "A"', 'False']], 'Option Compare Text');
  assert.deepEqual(await lines('Option Compare Text\nSelect Case "YES"\nCase "yes": Debug.Print "matched"\nCase Else: Debug.Print "no"\nEnd Select'), ['matched']);
  assert.deepEqual(await lines('Option Compare Binary\nSelect Case "YES"\nCase "yes": Debug.Print "matched"\nCase Else: Debug.Print "no"\nEnd Select'), ['no']);
});

test('Like', async function () {
  await table([
    ['"abc" Like "abc"', 'True'], ['"abc" Like "ABC"', 'False'], ['"abc" Like "a?c"', 'True'], ['"ac" Like "a?c"', 'False'], ['"abbbc" Like "a*c"', 'True'],
    ['"ac" Like "a*c"', 'True'], ['"abcd" Like "a*c"', 'False'], ['"a1" Like "a#"', 'True'], ['"ab" Like "a#"', 'False'], ['"2026" Like "####"', 'True'],
    ['"b" Like "[abc]"', 'True'], ['"d" Like "[abc]"', 'False'], ['"m" Like "[a-z]"', 'True'], ['"M" Like "[a-z]"', 'False'], ['"d" Like "[!abc]"', 'True'],
    ['"a" Like "[!abc]"', 'False'], ['"x5" Like "[a-z][0-9]"', 'True'], ['"" Like "*"', 'True'], ['"" Like "?"', 'False'], ['"a*b" Like "a[*]b"', 'True'],
    ['"axb" Like "a[*]b"', 'False'], ['"a.b" Like "a.b"', 'True'], ['"axb" Like "a.b"', 'False'], ['"(x)" Like "(?)"', 'True'], ['"file.txt" Like "*.txt"', 'True'],
    ['"a?b" Like "a[?]b"', 'True'], ['"a#b" Like "a[#]b"', 'True'], ['123 Like "1*"', 'True'], ['IsNull(Null Like "a")', 'True'], ['"line1" & vbLf & "x" Like "line1*"', 'True']
  ]);
  await raises('x = "a" Like "[abc"', 5);
  await raises('x = "a" Like "[z-a]"', 5);
  await table([
    ['"a-b" Like "a[-]b"', 'True'], ['"a-b" Like "a[a-]b"', 'True'], ['"ab" Like "a[]b"', 'True'], ['"a]" Like "a]"', 'True'], ['"[" Like "[[]"', 'True'],
    ['"abc" Like "***"', 'True'], ['"abc" Like "a**c"', 'True'], ['"aXbXc" Like "a*b*c"', 'True'], ['"aXbXd" Like "a*b*c"', 'False'], ['"mississippi" Like "*ss*pp?"', 'True']
  ]);
});

test('Like with many stars stays fast', async function () {
  const started = Date.now();
  await table([
    ['String(50, "a") Like Replace(String(25, "x"), "x", "*a") & "*b"', 'False'],
    ['String(50, "a") Like Replace(String(25, "x"), "x", "*a") & "*"', 'True'],
    ['String(5000, "a") & "b" Like "*a*a*a*a*a*a*a*a*a*a*c"', 'False']
  ]);
  assert.ok(Date.now() - started < 2000, 'took ' + (Date.now() - started) + ' ms');
});

test('Is compares object identity', async function () {
  const globals = { A: {}, B: {} };
  await table([['A Is A', 'True'], ['A Is B', 'False'], ['A Is Nothing', 'False'], ['Nothing Is Nothing', 'True'], ['o Is Nothing', 'True'], ['Not A Is B', 'True']],
    'Dim o As Object', { globals: globals });
  await raisesAll([['1 Is 1', 424], ['A Is "x"', 424], ['e Is Nothing', 424]], 'Dim e', { globals: globals });
});

test('logical operators give Booleans for Booleans', async function () {
  await table([
    ['Not True', 'False'], ['Not False', 'True'],
    ['True And True', 'True'], ['True And False', 'False'], ['False And False', 'False'],
    ['True Or False', 'True'], ['False Or False', 'False'],
    ['True Xor True', 'False'], ['True Xor False', 'True'],
    ['True Eqv True', 'True'], ['True Eqv False', 'False'], ['False Eqv False', 'True'],
    ['True Imp False', 'False'], ['False Imp True', 'True'], ['True Imp True', 'True'], ['False Imp False', 'True'],
    ['TypeName(True And False)', 'Boolean'], ['1 < 2 And 2 < 3', 'True'], ['Not 1 = 2', 'True']
  ]);
});

test('logical operators work bit by bit on numbers', async function () {
  await table([
    ['Not 5', '-6'], ['Not 0', '-1'], ['Not -1', '0'], ['5 And 3', '1'], ['5 Or 3', '7'], ['5 Xor 3', '6'], ['5 Eqv 3', '-7'], ['5 Imp 3', '-5'],
    ['True And 5', '5'], ['5 Or False', '5'], ['TypeName(True And 5)', 'Integer'], ['2.5 And 3', '2'], ['3.5 And 6', '4'], ['"6" And 3', '2'],
    ['&HFF And &H0F', '15'], ['Not e', '-1'], ['e Or 4', '4'], ['&HF0 Xor &HFF', '15']
  ], 'Dim e');
  await raisesAll([['3000000000 And 1', 6], ['"x" Or 1', 13], ['Not "abc"', 13]]);
});

test('Null in logical operators follows three-valued logic', async function () {
  await table([
    ['IsNull(Not Null)', 'True'], ['IsNull(Null And True)', 'True'], ['Null And False', 'False'], ['False And Null', 'False'], ['IsNull(Null And Null)', 'True'],
    ['Null Or True', 'True'], ['True Or Null', 'True'], ['IsNull(Null Or False)', 'True'], ['IsNull(Null Xor True)', 'True'], ['IsNull(Null Eqv True)', 'True'],
    ['Null Imp True', 'True'], ['False Imp Null', 'True'], ['IsNull(True Imp Null)', 'True'], ['IsNull(Null Imp False)', 'True'], ['Null And 0', '0'], ['Null Or 5', '5']
  ]);
});

test('both operands of a logical operator are always evaluated', async function () {
  assert.deepEqual(await lines([
    'Dim calls',
    'Function Touch(v)',
    '  calls = calls + 1',
    '  Touch = v',
    'End Function',
    'If Touch(False) And Touch(True) Then Debug.Print "no"',
    'If Touch(True) Or Touch(False) Then Debug.Print "yes"',
    'Debug.Print calls'
  ].join('\n')), ['yes', '4']);
  await raises('Dim n\nn = 0\nIf n <> 0 And 10 / n > 1 Then Debug.Print "x"', 11);
});

test('a condition accepts numbers and numeric strings; Null counts as False', async function () {
  assert.deepEqual(await lines([
    'If 5 Then Debug.Print "5"',
    'If 0 Then Debug.Print "0"',
    'If "1" Then Debug.Print "one"',
    'If "False" Then Debug.Print "f" Else Debug.Print "not f"',
    'If Null Then Debug.Print "null" Else Debug.Print "null is false"',
    'If Not Null Then Debug.Print "not null" Else Debug.Print "not null is false too"',
    'Dim e',
    'If e Then Debug.Print "e" Else Debug.Print "empty is false"',
    'Do While Null: Debug.Print "never": Loop',
    'Do Until Null: Debug.Print "once": Exit Do: Loop',
    'Debug.Print IIf(Null, 1, 2)'
  ].join('\n')), ['5', 'one', 'not f', 'null is false', 'not null is false too', 'empty is false', 'once', '2']);
  await raises('If "abc" Then Debug.Print 1', 13);
});
