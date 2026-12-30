'use strict';

/*
 * Classes (docs/specs/basic-spec-objects.md, section 1): fields, methods, properties, the Default
 * member, constructors, Me, visibility, typed object variables, early and late binding,
 * TypeName / TypeOf / Is, and the VB.NET features that are refused by name.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, run, lines, raises, refused, refusedAll, compileFailure } = require('./helpers/basic');

const ACCOUNT = [
  'Class Account',
  '    Private mBalance As Currency',
  '    Public Owner As String',
  '    Public Event Changed(ByVal amount As Currency)',
  '',
  '    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)',
  '        Me.Owner = owner',
  '        mBalance = opening',
  '    End Sub',
  '',
  '    Public Property Get Balance() As Currency',
  '        Balance = mBalance',
  '    End Property',
  '',
  '    Public Sub Deposit(ByVal amount As Currency)',
  '        If amount <= 0 Then Err.Raise 5, "Account", "Deposit must be positive"',
  '        mBalance = mBalance + amount',
  '        RaiseEvent Changed(amount)',
  '    End Sub',
  '',
  '    Public Overridable Function Describe() As String',
  '        Describe = Owner & ": " & Balance',
  '    End Function',
  'End Class',
  ''
].join('\n');

/* ---- Declaring and creating ------------------------------------------- */

test('the example of the specification', async function () {
  assert.deepEqual(await lines(ACCOUNT + 'Dim a As Account\nSet a = New Account("Ann", 10)\na.Deposit 5\nDebug.Print a.Describe()'), ['Ann: 15']);
});

test('a class may be used before the line that defines it, and from another module', async function () {
  assert.deepEqual(await lines('Dim p As New Point\np.X = 3\nDebug.Print p.X; TypeName(p)\nClass Point\n  Public X\nEnd Class'), ['3Point']);
  assert.deepEqual(await lines({
    'A.bas': 'Dim p As Point\nSet p = New Point\np.X = 4\nDebug.Print p.Twice()',
    'B.bas': 'Public Class Point\n  Public X\n  Function Twice()\n    Twice = X * 2\n  End Function\nEnd Class'
  }), ['8']);
});

test('a Private class is visible in its own module only', async function () {
  const one = 'Private Class Hidden\n  Public X\nEnd Class\nDim h As New Hidden\nh.X = 1\nDebug.Print h.X';
  assert.deepEqual(await lines({ 'A.bas': one, 'B.bas': 'Debug.Print "b"' }), ['1', 'b']);
  const e = await compileFailure({ 'A.bas': one, 'B.bas': 'Dim h As New Hidden' });
  assert.match(e.message, /Unknown type 'Hidden'/);
  assert.equal(e.errors.length, 1);
  assert.equal(e.script, 'B.bas');
  /* Two modules may each have a private class of the same name. */
  assert.deepEqual(await lines({
    'A.bas': 'Private Class T\n  Public Function Who()\n    Who = "A"\n  End Function\nEnd Class\nDebug.Print New T.Who()'.replace('New T.Who()', 'Make().Who()') + '\nFunction Make() As Object\n  Set Make = New T\nEnd Function',
    'B.bas': 'Private Class T\n  Public Function Who()\n    Who = "B"\n  End Function\nEnd Class\nDim t As New T\nDebug.Print t.Who()'
  }), ['A', 'B']);
});

test('the same public class name in two modules is a link-time error', async function () {
  const e = await compileFailure({ 'A.bas': 'Class Point\nEnd Class', 'B.bas': 'x = 1\nClass point\nEnd Class' });
  assert.equal(e.errors.length, 1);
  assert.match(e.message, /The public name 'point' is already defined in A\.bas/);
  assert.deepEqual([e.script, e.line], ['B.bas', 2]);
});

test('a class name does not clash with a variable or procedure of the same name', async function () {
  assert.deepEqual(await lines('Class Account\n  Public N\nEnd Class\nDim account As Account\nSet account = New Account\naccount.N = 2\nDebug.Print account.N; TypeName(account)'), ['2Account']);
  await refused('Class A\nEnd Class\nClass a\nEnd Class', 3, /'a' is already declared in this module/);
  await refused('Class A\nEnd Class\nEnum A\n  X\nEnd Enum', 3, /'A' is already declared in this module/);
});

test('classes cannot be nested, and the body holds only declarations', async function () {
  await refusedAll([
    ['Class Outer\n  Class Inner\n  End Class\nEnd Class', 2, /Nested classes are not supported/],
    ['Class A\n  x = 5\nEnd Class', 2, /Property lines \(Name = value\) are only allowed in Page and Control blocks/],
    ['Class A\n  Helper 5\nEnd Class', 2, /Expected a declaration \(a field, constant, procedure, property or event\) but found 'Helper'/],
    ['Class A\n  Debug.Print "hi"\nEnd Class', 2, /Expected a declaration/],
    ['Class A\n  If x Then y = 1\nEnd Class', 2, /Expected a declaration/],
    ['Class A\n  Public Sub S()\n  End Sub', 1, /Class without End Class/],
    ['Sub S()\n  Class A\n  End Class\nEnd Sub', 2, /A class must be declared at module level, outside any procedure/],
    ['Class\nEnd Class', 1, /Expected a class name/],
    ['Class For\nEnd Class', 1, /'For' is a reserved word/],
    ['x = Point', 1, /'Point' is a class, not a value; create an object with New Point/]
  ].map(function (row) { return row[0].indexOf('x = Point') === 0 ? ['Class Point\nEnd Class\n' + row[0], 3, row[2]] : row; }));
});

/* ---- Fields ------------------------------------------------------------ */

test('fields: Public, Private, Protected and Dim, with the types and defaults of variables', async function () {
  const source = [
    'Class Box',
    '  Public n As Integer, s As String, b As Boolean, d As Date, v, o As Object, c As Currency',
    '  Dim hidden As Long',
    '  Private secret As Long',
    '  Protected shared As Long',
    '  Public Function Sum()',
    '    hidden = hidden + 1 : secret = secret + 2 : shared = shared + 3',
    '    Sum = hidden + secret + Me.shared',
    '  End Function',
    'End Class',
    'Dim x As New Box',
    'Debug.Print x.n; "["; x.s; "]"; x.b; IsEmpty(x.v); x.o Is Nothing; x.c; CDbl(x.d)',
    'x.n = 2.5 : x.s = 12 : x.b = 7 : x.c = 1.23456',
    'Debug.Print x.n; x.s; x.b; x.c; TypeName(x.s)',
    'Debug.Print x.Sum(); x.Sum()'
  ].join('\n');
  assert.deepEqual(await lines(source), ['0[]FalseTrueTrue00', '212True1.2346String', '612']);
  await raises('Class Box\n  Public n As Integer\nEnd Class\nDim x As New Box\nx.n = 40000', 6);
  await raises('Class Box\n  Public n As Integer\nEnd Class\nDim x As Object\nSet x = New Box\nx.n = "abc"', 13);
  await raises('Class Box\n  Public o As Object\nEnd Class\nDim x As New Box\nx.o = 5', 13);
  await raises('Class Box\n  Public n As Long\nEnd Class\nDim x As New Box\nSet x.n = Nothing', 13);
  await raises('Class Box\n  Public v\nEnd Class\nDim x As New Box\nSet x.v = 5', 424);
});

test('each instance has its own fields', async function () {
  assert.deepEqual(await lines('Class C\n  Public n\nEnd Class\nDim a As New C, b As New C\na.n = 1 : b.n = 2\nDebug.Print a.n; b.n'), ['12']);
});

test('array fields: fixed and dynamic, each instance its own', async function () {
  const source = [
    'Class Grid',
    '  Public cells(1 To 2, 1 To 3) As Long',
    '  Private list() As String',
    '  Public Sub Fill(n)',
    '    Dim i',
    '    ReDim list(n)',
    '    For i = 0 To n : list(i) = "s" & i : Next',
    '  End Sub',
    '  Public Function Last()',
    '    Last = list(UBound(list))',
    '  End Function',
    'End Class',
    'Dim a As New Grid, b As New Grid',
    'a.cells(1, 2) = 5 : b.cells(1, 2) = 7',
    'a.Fill 2 : b.Fill 4',
    'Debug.Print a.cells(1, 2); b.cells(1, 2); UBound(a.cells, 2); a.Last(); b.Last()'
  ].join('\n');
  assert.deepEqual(await lines(source), ['573s2s4']);
  await raises('Class Grid\n  Public cells(1 To 2) As Long\nEnd Class\nDim a As New Grid\na.cells(3) = 1', 9);
  await raises('Class Grid\n  Public cells(1 To 2) As Long\nEnd Class\nDim a As New Grid\na.cells(1) = "x"', 13);
});

test('Const inside a class is private unless marked Public', async function () {
  const source = 'Class C\n  Const Low = 1\n  Public Const High = Low + 9\n  Public Function Span()\n    Span = High - Low\n  End Function\nEnd Class\nDim c As New C\nDebug.Print c.High; c.Span()';
  assert.deepEqual(await lines(source), ['109']);
  await refused('Class C\n  Const Low = 1\nEnd Class\nDim c As New C\nDebug.Print c.Low', 5, /'C\.Low' is Private and cannot be used here/);
  await refused('Class C\n  Public Const High = 1\nEnd Class\nDim c As New C\nc.High = 2', 5, /'C\.High' is a constant and cannot be assigned to/);
  await raises('Class C\n  Const Low = 1\nEnd Class\nDim c As Object\nSet c = New C\nDebug.Print c.Low', 438);
});

test('a field that is declared As New gets its own object in every instance', async function () {
  const source = [
    'Class Basket',
    '  Private items As New Collection',
    '  Public tags As New Dictionary',
    '  Public Sub Add(x)',
    '    items.Add x',
    '  End Sub',
    '  Public Function Count()',
    '    Count = items.Count',
    '  End Function',
    'End Class',
    'Dim a As New Basket, b As New Basket',
    'a.Add 1 : a.Add 2 : b.Add 3',
    'a.tags("x") = 1',
    'Debug.Print a.Count(); b.Count(); a.tags.Count; b.tags.Count; a.tags Is b.tags'
  ].join('\n');
  assert.deepEqual(await lines(source), ['2110False']);
});

/* ---- Methods ------------------------------------------------------------ */

test('methods: Sub and Function, Public by default, Friend means Public, arguments as for any procedure', async function () {
  const source = [
    'Class Calc',
    '  Private acc',
    '  Sub Add(ByVal n, Optional ByVal times = 1)',
    '    acc = acc + n * times',
    '  End Sub',
    '  Friend Function Sum(ParamArray values())',
    '    Dim v',
    '    For Each v In values : Sum = Sum + v : Next',
    '  End Function',
    '  Public Function Total()',
    '    Total = acc',
    '  End Function',
    '  Public Sub Swap(ByRef a, ByRef b)',
    '    Dim t : t = a : a = b : b = t',
    '  End Sub',
    '  Public Function Fact(n)',
    '    If n <= 1 Then Fact = 1 Else Fact = n * Fact(n - 1)',
    '  End Function',
    'End Class',
    'Dim c As New Calc, o As Object, x, y',
    'c.Add 2 : c.Add 3, 4 : c.Add times:=2, n:=10 : Call c.Add(1)',
    'x = 1 : y = 2 : c.Swap x, y',
    'Debug.Print c.Total(); c.Total; c.Sum(1, 2, 3); c.Sum(); x; y; c.Fact(5)',
    'Set o = c',
    'o.Add 5 : o.Add n:=1, times:=3 : o.Swap x, y',
    'Debug.Print o.Total(); o.Sum(4, 5); x; y; o.Fact(4)'
  ].join('\n');
  assert.deepEqual(await lines(source), ['3535621120', '4391224']);
});

test('wrong arguments to a method are errors 449, 450 and 448, early or late bound', async function () {
  const cls = 'Class C\n  Sub One(a)\n  End Sub\n  Sub Opt(Optional a)\n  End Sub\nEnd Class\nDim c As New C, o As Object\nSet o = c\n';
  await raises(cls + 'c.One', 449);
  await raises(cls + 'c.One 1, 2', 450);
  await raises(cls + 'c.One b:=1', 448);
  await raises(cls + 'o.One', 449);
  await raises(cls + 'o.One 1, 2', 450);
  await raises(cls + 'o.One b:=1', 448);
  await raises(cls + 'o.Opt 1, a:=2', 450);
  assert.deepEqual(await lines(cls + 'c.Opt\no.Opt\nc.Opt 1\no.Opt a:=1\nDebug.Print "ok"'), ['ok']);
});

test('a member is reached by bare name or through Me; a local or parameter hides a member', async function () {
  const source = [
    'Class C',
    '  Public n, m',
    '  Public Sub Init(ByVal n)',
    '    Me.n = n',
    '    Dim m',
    '    m = 99',
    '    Me.m = n + 1',
    '  End Sub',
    '  Public Function Both()',
    '    Both = n & "," & m & "," & Me.n & "," & Twice(n)',
    '  End Function',
    '  Private Function Twice(x)',
    '    Twice = x * 2',
    '  End Function',
    '  Public Function Self() As C',
    '    Set Self = Me',
    '  End Function',
    'End Class',
    'Dim c As New C',
    'c.Init 5',
    'Debug.Print c.Both(); c.Self() Is c; c.Self().Self().n'
  ].join('\n');
  assert.deepEqual(await lines(source), ['5,6,5,10True5']);
  await refused('x = Me.Name', 1, /Me can only be used inside a class/);
  await refused('Sub S()\n  Set x = Me\nEnd Sub', 2, /Me can only be used inside a class/);
});

test('a member hides a module-level name; module procedures and variables are reachable from a class', async function () {
  const source = [
    'Dim counter, shadow',
    'shadow = "module"',
    'Function Helper(x)',
    '  Helper = x + 1',
    'End Function',
    'Class C',
    '  Public shadow',
    '  Public Sub Work()',
    '    counter = Helper(counter)',
    '    shadow = "field"',
    '  End Sub',
    'End Class',
    'Dim c As New C',
    'c.Work : c.Work',
    'Debug.Print counter; shadow; c.shadow'
  ].join('\n');
  assert.deepEqual(await lines(source), ['2modulefield']);
});

/* ---- Properties ---------------------------------------------------------- */

const PERSON = [
  'Class Person',
  '  Private mName As String, mFriend As Person, mAge',
  '  Private cells(3, 3)',
  '  Public Property Get Name() As String',
  '    Name = mName',
  '  End Property',
  '  Public Property Let Name(ByVal value As String)',
  '    mName = UCase(value)',
  '  End Property',
  '  Public Property Get Pal() As Person',
  '    Set Pal = mFriend',
  '  End Property',
  '  Public Property Set Pal(ByVal value As Person)',
  '    Set mFriend = value',
  '  End Property',
  '  Public Property Get Cell(r, c)',
  '    Cell = cells(r, c)',
  '  End Property',
  '  Public Property Let Cell(r, c, value)',
  '    cells(r, c) = value',
  '  End Property',
  '  Public Property Get Age()',
  '    Age = mAge',
  '    Exit Property',
  '    Age = -1',
  '  End Property',
  '  Public Property Let Age(value)',
  '    If value < 0 Then Exit Property',
  '    mAge = value',
  '  End Property',
  'End Class',
  ''
].join('\n');

test('Property Get, Let and Set, with Exit Property', async function () {
  const source = PERSON + [
    'Dim a As New Person, b As New Person',
    'a.Name = "ann" : b.Name = "bob"',
    'Set a.Pal = b',
    'a.Age = 30 : a.Age = -5',
    'Debug.Print a.Name; a.Pal.Name; a.Pal Is b; b.Pal Is Nothing; a.Age; TypeName(a.Name)'
  ].join('\n');
  assert.deepEqual(await lines(source), ['ANNBOBTrueTrue30String']);
});

test('properties may take parameters', async function () {
  assert.deepEqual(await lines(PERSON + 'Dim a As New Person, o As Object\na.Cell(1, 2) = "x"\nSet o = a\no.Cell(2, 3) = "y"\nDebug.Print a.Cell(1, 2); o.Cell(2, 3); "["; a.Cell(0, 0); "]"'), ['xy[]']);
  await raises(PERSON + 'Dim a As New Person\nDebug.Print a.Cell(1)', 449);
  await raises(PERSON + 'Dim o As Object\nSet o = New Person\no.Cell(1) = 5', 449);
});

test('a property is used late bound the same way', async function () {
  const source = PERSON + 'Dim o As Object, v\nSet o = New Person\nSet v = New Person\no.Name = "x" : v.Name = "y"\nSet o.Pal = v\nDebug.Print o.Name; o.Pal.Name; v.Name';
  assert.deepEqual(await lines(source), ['XYY']);
});

test('a missing accessor is a compile error when the class is known, and error 438 otherwise', async function () {
  const cls = 'Class C\n  Public Property Get RO()\n    RO = 1\n  End Property\n  Public Property Let WO(v)\n  End Property\n  Public Property Set SO(v)\n  End Property\nEnd Class\n';
  await refusedAll([
    [cls + 'Dim c As New C\nc.RO = 2', 11, /The property 'C\.RO' cannot be assigned to: it has no Property Let/],
    [cls + 'Dim c As New C\nx = c.WO', 11, /The property 'C\.WO' cannot be read: it has no Property Get/],
    [cls + 'Dim c As New C\nSet c.RO = Nothing', 11, /The property 'C\.RO' cannot be assigned with Set: it has no Property Set/],
    [cls + 'Dim c As New C\nc.SO = 5', 11, /The property 'C\.SO' cannot be assigned to: it has no Property Let/],
    [cls + 'Dim c As New C\nSet c.WO = Nothing', 11, /The property 'C\.WO' cannot be assigned with Set: it has no Property Set/]
  ]);
  const late = cls + 'Dim c As Object\nSet c = New C\n';
  await raises(late + 'c.RO = 2', 438);
  await raises(late + 'x = c.WO', 438);
  await raises(late + 'Set c.RO = Nothing', 438);
  await raises(late + 'c.SO = 5', 438);
  await raises(late + 'Set c.WO = Nothing', 438);
});

test('the accessors of a property may differ in visibility', async function () {
  const cls = 'Class C\n  Private m\n  Public Property Get Value()\n    Value = m\n  End Property\n  Private Property Let Value(v)\n    m = v\n  End Property\n  Public Sub Init()\n    Value = 5\n    Me.Value = Value + 1\n  End Sub\nEnd Class\n';
  assert.deepEqual(await lines(cls + 'Dim c As New C\nc.Init\nDebug.Print c.Value'), ['6']);
  await refused(cls + 'Dim c As New C\nc.Value = 1', 15, /'C\.Value' is Private for assignment and cannot be used here/);
  await raises(cls + 'Dim c As Object\nSet c = New C\nc.Value = 1', 438);
});

test('Property procedures: what the parser refuses', async function () {
  await refusedAll([
    ['Property Get Name()\nEnd Property', 1, /Property procedures are only allowed inside a class/],
    ['Class C\n  Property Name()\n  End Property\nEnd Class', 2, /Expected Get, Let or Set after Property/],
    ['Class C\n  Property Let Name()\n  End Property\nEnd Class', 2, /Property Let needs a parameter for the value being assigned/],
    ['Class C\n  Property Set Name(Optional v)\n  End Property\nEnd Class', 2, /The value parameter of a Property Set cannot be Optional or a ParamArray/],
    ['Class C\n  Property Let Name(v) As String\n  End Property\nEnd Class', 2, /Only Property Get can have a type/],
    ['Class C\n  Property Get Name()\n  End Property\n  Property Get Name()\n  End Property\nEnd Class', 4, /Property Get Name is already declared in this class/],
    ['Class C\n  Public Name\n  Property Get Name()\n  End Property\nEnd Class', 3, /'Name' is already declared in this class/],
    ['Class C\n  Sub S()\n    Exit Property\n  End Sub\nEnd Class', 3, /Exit Property is only allowed inside a Property/],
    ['Class C\n  Property Get P()\n    Exit Function\n  End Property\nEnd Class', 3, /Exit Function is only allowed inside a Function/]
  ]);
});

/* ---- Default member ------------------------------------------------------ */

const BAG = [
  'Class Bag',
  '  Private d As New Dictionary',
  '  Public Default Property Get Item(ByVal key)',
  '    If IsObject(d(key)) Then Set Item = d(key) Else Item = d(key)',
  '  End Property',
  '  Public Property Let Item(ByVal key, ByVal value)',
  '    d(key) = value',
  '  End Property',
  '  Public Property Set Item(ByVal key, ByVal value)',
  '    Set d(key) = value',
  '  End Property',
  'End Class',
  ''
].join('\n');

test('the Default member: obj(args) reads it and assigns to it', async function () {
  const source = BAG + [
    'Dim b As New Bag, o As Object',
    'b("x") = 5',
    'Set b("self") = b',
    'Debug.Print b("x"); b.Item("x"); b("self")("x"); TypeName(b("self"))',
    'Set o = b',
    'o("y") = 7',
    'Set o("again") = o',
    'Debug.Print o("y"); b("y"); o("again") Is b; o("again")("again")("x")'
  ].join('\n');
  assert.deepEqual(await lines(source), ['555Bag', '77True5']);
});

test('a Function can be the Default member; Default on a Let applies to the whole property', async function () {
  assert.deepEqual(await lines('Class Sq\n  Public Default Function Of(n)\n    Of = n * n\n  End Function\nEnd Class\nDim s As New Sq\nDebug.Print s(4); s.Of(3)'), ['169']);
  const source = 'Class V\n  Private a(5)\n  Public Property Get At(i)\n    At = a(i)\n  End Property\n  Public Default Property Let At(i, v)\n    a(i) = v\n  End Property\nEnd Class\nDim v As New V\nv(2) = "two"\nDebug.Print v(2)';
  assert.deepEqual(await lines(source), ['two']);
});

test('an object without a Default member cannot be indexed or used as a value', async function () {
  const cls = 'Class C\n  Public n\nEnd Class\nDim c As New C\n';
  await raises(cls + 'Debug.Print c(1)', 438);
  await raises(cls + 'c(1) = 2', 438);
  await raises(cls + 'Debug.Print c', 438);
  await raises(cls + 'x = c + 1', 438);
  await raises('Class Sq\n  Public Default Function Of(n)\n  End Function\nEnd Class\nDim s As New Sq\ns(1) = 2', 438);
});

test('Default: the compile errors', async function () {
  await refusedAll([
    ['Class C\n  Public Default Property Get P()\n  End Property\nEnd Class', 2, /The Default member 'P' must take at least one parameter/],
    ['Class C\n  Public Default Function F()\n  End Function\nEnd Class', 2, /The Default member 'F' must take at least one parameter/],
    ['Class C\n  Default Property Get P(i)\n  End Property\n  Default Function F(i)\n  End Function\nEnd Class', 4, /Only one member can be Default; 'P' is marked Default as well/],
    ['Class C\n  Default Sub S(i)\n  End Sub\nEnd Class', 2, /Default can only mark a Property or a Function/],
    ['Class C\n  Public Default x As Long\nEnd Class', 2, /A field cannot be Default/],
    ['Class C\n  Default Sub New(i)\n  End Sub\nEnd Class', 2, /Sub New cannot be Default/]
  ]);
  /* Default on several accessors of the same property is allowed. */
  assert.deepEqual(await lines('Class C\n  Default Property Get P(i)\n    P = i\n  End Property\n  Default Property Let P(i, v)\n  End Property\nEnd Class\nDim c As New C\nDebug.Print c(3)'), ['3']);
});

test('"default" and "shared" stay usable as names', async function () {
  assert.deepEqual(await lines('Class C\n  Public default As Long\n  Private shared\n  Public Function Get2()\n    shared = 2\n    Get2 = shared\n  End Function\nEnd Class\nDim c As New C, default, shared\nc.default = 1\ndefault = 3 : shared = 4\nDebug.Print c.default; c.Get2(); default; shared'), ['1234']);
});

/* ---- Constructors --------------------------------------------------------- */

test('New: field defaults, then Class_Initialize, then Sub New', async function () {
  const source = [
    'Class C',
    '  Public n As Long, log',
    '  Private Sub Class_Initialize()',
    '    log = log & "init(" & n & ")"',
    '    n = 1',
    '  End Sub',
    '  Public Sub New(Optional ByVal start = 10)',
    '    log = log & "new(" & n & ")"',
    '    n = start',
    '  End Sub',
    'End Class',
    'Dim a As New C, b As New C(5), c',
    'Set c = New C',
    'Debug.Print a.log; a.n; b.n; c.n; New C(7).n'
  ].join('\n');
  assert.deepEqual(await lines(source), ['init(0)new(1)105107']);
});

test('New without parentheses passes no arguments; wrong arguments are 449 and 450', async function () {
  const cls = 'Class C\n  Public Sub New(a)\n  End Sub\nEnd Class\nClass D\nEnd Class\n';
  await raises(cls + 'Set x = New C', 449);
  await raises(cls + 'Set x = New C(1, 2)', 450);
  await raises(cls + 'Dim x As New C', 449);
  await raises(cls + 'Set x = New D(1)', 450);
  await raises(cls + 'Set x = New C(b:=1)', 448);
  assert.deepEqual(await lines(cls + 'Set x = New C(a:=1)\nSet y = New D()\nDebug.Print TypeName(x); TypeName(y)'), ['CD']);
});

test('Dim ... As New creates the object where the declaration stands', async function () {
  const source = 'Class C\n  Public Sub New(Optional tag = "plain")\n    Debug.Print "made " & tag\n  End Sub\nEnd Class\nDebug.Print "before"\nDim a As New C, b As New C("b")\nDebug.Print "after"\nSub S()\n  Debug.Print "in S"\n  Dim c As New C("local")\n  Debug.Print TypeName(c)\nEnd Sub\nS\nS';
  assert.deepEqual(await lines(source), ['before', 'made plain', 'made b', 'after', 'in S', 'made local', 'C', 'in S', 'made local', 'C']);
});

test('constructors and Class_Initialize: the compile errors', async function () {
  await refusedAll([
    ['Class C\n  Sub Class_Terminate()\n  End Sub\nEnd Class', 2, /Class_Terminate is not supported: objects are reclaimed by the garbage collector/],
    ['Class C\n  Sub Class_Initialize(x)\n  End Sub\nEnd Class', 2, /Class_Initialize must be a Sub without parameters/],
    ['Class C\n  Function Class_Initialize()\n  End Function\nEnd Class', 2, /Class_Initialize must be a Sub without parameters/],
    ['Class C\n  Sub New()\n  End Sub\n  Sub New(x)\n  End Sub\nEnd Class', 4, /Sub New is already declared in this class/],
    ['Class C\n  Sub Class_Initialize()\n  End Sub\n  Sub Class_Initialize()\n  End Sub\nEnd Class', 4, /Class_Initialize is already declared in this class/],
    ['Class C\n  Overridable Sub New()\n  End Sub\nEnd Class', 2, /Sub New cannot be Overridable/],
    ['Class C\n  Function New()\n  End Function\nEnd Class', 2, /'New' is a reserved word/],
    ['Sub New()\nEnd Sub', 1, /'New' is a reserved word/],
    ['Class C\nEnd Class\nDim x As C\nSet x = New C 5', 4, /Expected end of statement/],
    ['Dim n As New Long', 1, /Expected a class name|reserved word/],
    ['Dim a(3) As New Collection', 1, /An array cannot be declared As New/],
    ['Sub S()\n  Static c As New Collection\nEnd Sub', 2, /A Static variable cannot be declared As New/],
    ['Sub S(c As New Collection)\nEnd Sub', 1, /New is only allowed where a variable is declared/],
    ['Class C\n  Private Sub New()\n  End Sub\nEnd Class\nSet x = New C', 5, /Sub New of 'C' is Private and cannot be used here/]
  ]);
});

test('a Private Sub New lets only the class itself create instances', async function () {
  const source = 'Class Single1\n  Public n\n  Private Sub New()\n    n = 1\n  End Sub\n  Public Function Another() As Single1\n    Set Another = New Single1\n  End Function\nEnd Class\nClass Maker\n  Public Function Make(s As Single1)\n    Set Make = s.Another()\n  End Function\nEnd Class';
  await run(source).then(function (r) { assert.equal(r.error, null); });
});

/* ---- Visibility ------------------------------------------------------------ */

const SAFE = [
  'Class Safe',
  '  Private code As Long',
  '  Protected hint As String',
  '  Public label As String',
  '  Private Sub Scramble()',
  '    code = code + 1',
  '  End Sub',
  '  Protected Function Peek()',
  '    Peek = code',
  '  End Function',
  '  Public Sub Turn()',
  '    Scramble',
  '    Me.Scramble',
  '  End Sub',
  '  Public Function SameCode(other As Safe) As Boolean',
  '    SameCode = other.code = code',
  '  End Function',
  '  Public Function CodeOf(other) As Long',
  '    CodeOf = other.code + other.Peek()',
  '  End Function',
  'End Class',
  ''
].join('\n');

test('Private and Protected members are a compile error from outside when the class is known', async function () {
  await refusedAll([
    [SAFE + 'Dim s As New Safe\ns.code = 1', 23, /'Safe\.code' is Private and cannot be used here/],
    [SAFE + 'Dim s As New Safe\nx = s.code', 23, /'Safe\.code' is Private and cannot be used here/],
    [SAFE + 'Dim s As New Safe\ns.hint = "x"', 23, /'Safe\.hint' is Protected and cannot be used here/],
    [SAFE + 'Dim s As New Safe\ns.Scramble', 23, /'Safe\.Scramble' is Private and cannot be used here/],
    [SAFE + 'Dim s As New Safe\nx = s.Peek()', 23, /'Safe\.Peek' is Protected and cannot be used here/],
    [SAFE + 'Function Make() As Safe\nEnd Function\nx = Make().code', 24, /'Safe\.code' is Private/],
    [SAFE + 'Sub S(s As Safe)\n  s.Scramble\nEnd Sub', 23, /'Safe\.Scramble' is Private/],
    [SAFE + 'Class Other\n  Private s As Safe\n  Sub T()\n    s.Scramble\n  End Sub\nEnd Class', 25, /'Safe\.Scramble' is Private/],
    [SAFE + 'Dim s As New Safe\nWith s\n  .code = 1\nEnd With', 24, /'Safe\.code' is Private/]
  ]);
});

test('Private and Protected members are error 438 from outside when the object is late bound', async function () {
  const late = SAFE + 'Dim s As Object\nSet s = New Safe\n';
  await raises(late + 's.code = 1', 438);
  await raises(late + 'x = s.code', 438);
  await raises(late + 's.hint = "x"', 438);
  await raises(late + 's.Scramble', 438);
  await raises(late + 'x = s.Peek()', 438);
  await raises(late + 's.Nope', 438);
  await raises(late + 's.Nope = 1', 438);
  await raises(late + 's.label(1) = 1', 13);
  assert.deepEqual(await lines(late + 's.label = "ok"\ns.Turn\nDebug.Print s.label'), ['ok']);
});

test('privacy is per class, not per object', async function () {
  const source = SAFE + 'Dim a As New Safe, b As New Safe\na.Turn\nDebug.Print a.SameCode(b); a.SameCode(a); b.CodeOf(a)';
  assert.deepEqual(await lines(source), ['FalseTrue4']);
});

/* ---- Typed object variables, binding --------------------------------------- */

const ZOO = 'Class Animal\n  Public Name\n  Public Function Kind()\n    Kind = "animal"\n  End Function\nEnd Class\nClass Dog\n  Inherits Animal\n  Public Function Bark()\n    Bark = "woof"\n  End Function\nEnd Class\nClass Rock\nEnd Class\n';

test('a typed object variable starts as Nothing and accepts its class and classes derived from it', async function () {
  const source = ZOO + 'Dim a As Animal, d As Dog, o As Object, v\nDebug.Print a Is Nothing\nSet d = New Dog\nSet a = d\nSet o = a\nSet v = o\nSet a = Nothing\nSet a = v\nDebug.Print TypeName(a); a Is d; TypeName(v)';
  assert.deepEqual(await lines(source), ['True', 'DogTrueDog']);
});

test('Set with an object of another class is error 13', async function () {
  await raises(ZOO + 'Dim a As Animal, v\nSet v = New Rock\nSet a = v', 13);
  await raises(ZOO + 'Dim d As Dog\nSet d = New Animal', 13);
  await raises(ZOO + 'Dim a As Animal\nSet a = New Collection', 13);
  await raises(ZOO + 'Dim c As Collection\nSet c = New Dictionary', 13);
  await raises(ZOO + 'Sub Feed(a As Animal)\nEnd Sub\nFeed New Rock', 13);
  await raises(ZOO + 'Sub Feed(ByVal a As Animal)\nEnd Sub\nDim v\nSet v = New Rock\nFeed v', 13);
  await raises(ZOO + 'Function Make() As Dog\n  Set Make = New Animal\nEnd Function\nSet x = Make()', 13);
  await raises(ZOO + 'Dim pets(2) As Animal\nSet pets(0) = New Rock', 13);
  await raises(ZOO + 'Class Home\n  Public pet As Dog\nEnd Class\nDim h As New Home\nSet h.pet = New Animal', 13);
  await raises(ZOO + 'Dim a As Animal, v\nFor Each a In Array(New Dog, New Rock)\nNext', 13);
  assert.deepEqual(await lines(ZOO + 'Dim pets(2) As Animal\nSet pets(0) = New Dog\nSet pets(1) = Nothing\nDebug.Print TypeName(pets(0)); pets(1) Is Nothing; pets(2) Is Nothing'), ['DogTrueTrue']);
});

test('a ByRef parameter of a class type aliases a variable of the same type, and gets a copy of any other', async function () {
  const source = ZOO + [
    'Sub Swap(ByRef a As Animal)',
    '  Set a = New Dog',
    '  a.Name = "new"',
    'End Sub',
    'Dim x As Animal, y As Dog, v',
    'Set v = Nothing',
    'Set y = New Dog : y.Name = "old"',
    'Swap x : Swap y : Swap v',
    'Debug.Print x.Name; y.Name; v.Name'
  ].join('\n');
  assert.deepEqual(await lines(source), ['newoldnew']);
  await raises(ZOO + 'Sub Put(ByRef a)\n  Set a = New Rock\nEnd Sub\nDim d As Dog\nPut d', 13);
});

test('using a member of Nothing is error 91; of a value that is no object, 424', async function () {
  await raises(ZOO + 'Dim a As Animal\nDebug.Print a.Name', 91);
  await raises(ZOO + 'Dim a As Animal\na.Name = "x"', 91);
  await raises(ZOO + 'Dim a As Object\na.Foo', 91);
  await raises('Dim v\nv = 5\nv.Foo', 424);
});

test('early binding: the member must exist in the declared class', async function () {
  await refusedAll([
    [ZOO + 'Dim a As Animal\nSet a = New Dog\nDebug.Print a.Bark()', 17, /The class 'Animal' has no member 'Bark'/],
    [ZOO + 'Dim a As Animal\na.Legs = 4', 16, /The class 'Animal' has no member 'Legs'/],
    [ZOO + 'Sub S(a As Animal)\n  a.Bark\nEnd Sub', 16, /The class 'Animal' has no member 'Bark'/],
    [ZOO + 'Function F() As Animal\nEnd Function\nx = F().Bark()', 17, /The class 'Animal' has no member 'Bark'/],
    [ZOO + 'Class Home\n  Public pet As Animal\n  Sub T()\n    pet.Bark\n  End Sub\nEnd Class', 18, /The class 'Animal' has no member 'Bark'/],
    [ZOO + 'Class Home\n  Public pet As Animal\nEnd Class\nDim h As New Home\nh.pet.Bark', 19, /The class 'Animal' has no member 'Bark'/],
    [ZOO + 'Class Home\n  Sub T()\n    Me.Nope\n  End Sub\nEnd Class', 17, /The class 'Home' has no member 'Nope'/],
    [ZOO + 'Dim a As New Animal\nWith a\n  .Bark\nEnd With', 17, /The class 'Animal' has no member 'Bark'/],
    [ZOO + 'x = New Animal.Bark', 15, /Expected end of statement|has no member/]
  ].slice(0, 8));
});

test('late binding: As Object and Variants look members up at run time', async function () {
  const source = ZOO + 'Dim a As Object, v\nSet a = New Dog\nSet v = a\nDebug.Print a.Bark(); v.Bark(); a.Kind()';
  assert.deepEqual(await lines(source), ['woofwoofanimal']);
  await raises(ZOO + 'Dim a As Object\nSet a = New Animal\nDebug.Print a.Bark()', 438);
  await raises(ZOO + 'Dim v\nSet v = New Animal\nv.Legs = 4', 438);
});

test('TypeName, TypeOf ... Is, Is', async function () {
  const source = ZOO + [
    'Dim a As Animal, d As New Dog, o As Object, c As New Collection',
    'Set a = d',
    'Set o = New Rock',
    'Debug.Print TypeName(a); TypeName(o); TypeName(c); TypeName(New Dictionary); TypeName(Nothing)',
    'Debug.Print TypeOf a Is Animal; TypeOf a Is Dog; TypeOf o Is Animal; TypeOf o Is Rock; TypeOf o Is Object; TypeOf c Is Collection; TypeOf c Is Dictionary; TypeOf a Is Collection',
    'Debug.Print a Is d; a Is o; a Is Nothing; Not a Is Nothing; Nothing Is Nothing',
    'If TypeOf a Is Dog Then Debug.Print "a dog"',
    'If Not TypeOf a Is Rock Then Debug.Print "not a rock"'
  ].join('\n');
  assert.deepEqual(await lines(source), ['DogRockCollectionDictionaryNothing', 'TrueTrueFalseTrueTrueTrueFalseFalse', 'TrueFalseFalseTrueTrue', 'a dog', 'not a rock']);
  await raises(ZOO + 'Dim a As Animal\nDebug.Print TypeOf a Is Animal', 91);
  await raises(ZOO + 'Dim v\nv = 5\nDebug.Print TypeOf v Is Animal', 424);
  await raises(ZOO + 'Dim a As New Animal\nDebug.Print a Is 5', 424);
  await refused(ZOO + 'Debug.Print TypeOf x Is Nope', 15, /Unknown type 'Nope'/);
  await refused('Enum E\n  A\nEnd Enum\nDebug.Print TypeOf x Is E', 4, /TypeOf \.\.\. Is needs a class, an interface or a host type; 'E' is an Enum/);
  await refused('Debug.Print TypeOf x', 1, /Expected Is/);
});

test('an unknown type name is a compile error at link time', async function () {
  await refused('Dim x As Widget', 1, /Unknown type 'Widget': there is no class, interface, enum or host type of that name/);
  await refused('Sub S(a As Widget)\nEnd Sub', 1, /Unknown type 'Widget'/);
  await refused('Function F() As Widget\nEnd Function', 1, /Unknown type 'Widget'/);
  await refused('Set x = New Widget', 1, /Unknown class 'Widget'/);
  await refused('Class C\n  Public w As Widget\nEnd Class', 2, /Unknown type 'Widget'/);
  /* BasicScript.compile alone cannot know what another module or the host defines. */
  BasicScript.compile('Dim x As Widget\nSet x = New Widget');
});

/* ---- Not supported ---------------------------------------------------------- */

test('VB.NET features that are not part of the language are refused by name', async function () {
  await refusedAll([
    ['Class C\n  Shared Sub S()\n  End Sub\nEnd Class', 2, /Shared members are not supported/],
    ['Class C\n  Public Shared n As Long\nEnd Class', 2, /Shared members are not supported/],
    ['Class C\n  Public Shared Function F()\n  End Function\nEnd Class', 2, /Shared members are not supported/],
    ['Shared Sub S()\nEnd Sub', 1, /Shared members are not supported/],
    ['Class C\n  Public Shadows Sub S()\n  End Sub\nEnd Class', 2, /Shadows is not supported/],
    ['Class C\n  Overloads Sub S()\n  End Sub\nEnd Class', 2, /Overloads is not supported \(one procedure per name\)/],
    ['Class C\n  Sub S()\n  End Sub\n  Sub S(x)\n  End Sub\nEnd Class', 4, /'S' is already declared in this class \(one procedure per name\)/],
    ['Class Outer\n  Public x\n  Class Inner\n  End Class\nEnd Class', 3, /Nested classes are not supported/],
    ['Structure Point\n  Public X As Long\nEnd Structure', 1, /Structure is not supported; use a Class/],
    ['Dim l As List(Of String)', 1, /Generics \(Of \.\.\.\) are not supported/],
    ['Class Box(Of T)\nEnd Class', 1, /Generics \(Of \.\.\.\) are not supported/],
    ['Set l = New List(Of String)', 1, /Generics \(Of \.\.\.\) are not supported/],
    ['Namespace Tools\nEnd Namespace', 1, /Namespace is not supported/],
    ['Imports System.Text', 1, /Imports is not supported/],
    ['Try\n  x = 1\nCatch ex As Exception\nEnd Try', 1, /Try \.\.\. Catch is not supported; use On Error/],
    ['AddHandler b.Click, AddressOf OnClick', 1, /AddHandler is not supported/],
    ['RemoveHandler b.Click, AddressOf OnClick', 1, /RemoveHandler is not supported/],
    ['x = AddressOf OnClick', 1, /AddressOf is not supported/],
    ['Class C\n  Sub b_Click() Handles b.Click\n  End Sub\nEnd Class', 2, /Handles is not supported/],
    ['Sub b_Click() Handles b.Click\nEnd Sub', 1, /Handles is not supported/],
    ['Class C\n  Sub Draw() Implements IShape.Draw\n  End Sub\nEnd Class', 2, /A member does not name the interface it implements/]
  ]);
});

test('the words of refused features stay usable as names where VB.NET would not read them', async function () {
  const source = 'Dim shared, structure, namespace, imports, catch, addhandler, handles, error, of, overloads, shadows\nshared = 1 : structure = 2 : namespace = 3 : imports = 4 : catch = 5 : addhandler = 6 : handles = 7 : error = 8 : of = 9\nDebug.Print shared + structure + namespace + imports + catch + addhandler + handles + error + of\nSub Try(x)\n  Debug.Print "try " & x\nEnd Sub\nTry 1';
  assert.deepEqual(await lines(source), ['45', 'try 1']);
});
