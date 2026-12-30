'use strict';

/*
 * Inheritance and interfaces (docs/specs/basic-spec-objects.md, sections 2 and 3): Inherits,
 * Overridable / Overrides / MustOverride, virtual calls, MyBase, MustInherit, constructor
 * chaining and construction order, Protected, Interface and Implements.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { lines, raises, refused, refusedAll, compileFailure } = require('./helpers/basic');

const SHAPES = [
  'MustInherit Class Shape',
  '    Public Name As String',
  '    Public Sub New(ByVal name As String)',
  '        Me.Name = name',
  '    End Sub',
  '    Public MustOverride Function Area() As Double',
  '    Public Overridable Function Describe() As String',
  '        Describe = Name & " with area " & Area()',
  '    End Function',
  'End Class',
  '',
  'Class Circle',
  '    Inherits Shape',
  '    Private r As Double',
  '    Public Sub New(ByVal radius As Double)',
  '        MyBase.New "circle"',
  '        r = radius',
  '    End Sub',
  '    Public Overrides Function Area() As Double',
  '        Area = 3 * r * r',
  '    End Function',
  '    Public Overrides Function Describe() As String',
  '        Describe = MyBase.Describe() & "!"',
  '    End Function',
  'End Class',
  ''
].join('\n');

/* ---- Inheriting ----------------------------------------------------------- */

test('the example of the specification', async function () {
  assert.deepEqual(await lines(SHAPES + 'Dim s As Shape\nSet s = New Circle(2)\nDebug.Print s.Describe(); s.Area(); s.Name'), ['circle with area 12!12circle']);
});

test('a derived class has every field, method, property and event of its bases', async function () {
  const source = [
    'Class A',
    '  Public n',
    '  Private hidden',
    '  Public Event Changed(v)',
    '  Public Sub SetHidden(v)',
    '    hidden = v',
    '    RaiseEvent Changed(v)',
    '  End Sub',
    '  Public Property Get Hidden2()',
    '    Hidden2 = hidden * 2',
    '  End Property',
    'End Class',
    'Class B',
    '  Inherits A',
    '  Public m',
    'End Class',
    'Class C',
    '  Inherits B',
    '  Public Sub Announce()',
    '    RaiseEvent Changed("from C")',
    '  End Sub',
    'End Class',
    'Dim WithEvents c As C',
    'Sub c_Changed(v)',
    '  Debug.Print "changed " & v',
    'End Sub',
    'Set c = New C',
    'c.n = 1 : c.m = 2 : c.SetHidden 21',
    'c.Announce',
    'Debug.Print c.n; c.m; c.Hidden2; TypeOf c Is A; TypeOf c Is B; TypeName(c)'
  ].join('\n');
  assert.deepEqual(await lines(source), ['changed 21', 'changed from C', '1242TrueTrueC']);
});

test('Private members of a base exist but are not reachable from the derived class', async function () {
  const base = 'Class A\n  Private secret\n  Private Sub Hide()\n  End Sub\n  Public Function Reveal()\n    Reveal = secret\n  End Function\n  Public Sub Keep(v)\n    secret = v\n  End Sub\nEnd Class\n';
  await refused(base + 'Class B\n  Inherits A\n  Sub T()\n    Me.secret = 1\n  End Sub\nEnd Class', 15, /'B\.secret' is Private and cannot be used here/);
  await refused(base + 'Class B\n  Inherits A\n  Sub T()\n    Me.Hide\n  End Sub\nEnd Class', 15, /'B\.Hide' is Private and cannot be used here/);
  await refused(base + 'Class B\n  Inherits A\n  Sub T()\n    MyBase.Hide\n  End Sub\nEnd Class', 15, /'A\.Hide' is Private and cannot be used here/);
  /* By its bare name the private member of the base is simply not there: the name means something else, or nothing. */
  assert.deepEqual(await lines(base + 'Class B\n  Inherits A\n  Function T()\n    secret = 5\n    T = secret\n  End Function\nEnd Class\nDim b As New B\nb.Keep 1\nDebug.Print b.T(); b.Reveal()'), ['51']);
  await refused('Option Explicit\n' + base + 'Class B\n  Inherits A\n  Sub T()\n    secret = 5\n  End Sub\nEnd Class', 16, /Variable not defined: secret/);
});

test('Protected members are reachable from the class and from classes derived from it', async function () {
  const source = [
    'Class A',
    '  Protected level',
    '  Protected Sub Raise1()',
    '    level = level + 1',
    '  End Sub',
    '  Protected Overridable Function Tag()',
    '    Tag = "a"',
    '  End Function',
    '  Public Function Show()',
    '    Show = Tag() & level',
    '  End Function',
    'End Class',
    'Class B',
    '  Inherits A',
    '  Public Sub Up()',
    '    Raise1',
    '    Me.Raise1',
    '    level = level + 10',
    '  End Sub',
    '  Protected Overrides Function Tag()',
    '    Tag = "b" & MyBase.Tag()',
    '  End Function',
    '  Public Function LevelOf(other As A)',
    '    LevelOf = other.level',
    '  End Function',
    'End Class',
    'Dim b As New B, a As New A',
    'b.Up',
    'Debug.Print b.Show(); a.Show(); b.LevelOf(b)'
  ].join('\n');
  assert.deepEqual(await lines(source), ['ba12a12']);
  const base = 'Class A\n  Protected level\n  Protected Sub P()\n  End Sub\nEnd Class\nClass B\n  Inherits A\nEnd Class\n';
  await refused(base + 'Dim b As New B\nb.level = 1', 10, /'B\.level' is Protected and cannot be used here/);
  await refused(base + 'Dim b As New B\nb.P', 10, /'B\.P' is Protected and cannot be used here/);
  await raises(base + 'Dim b As Object\nSet b = New B\nb.P', 438);
  await raises(base + 'Dim b As Object\nSet b = New B\nb.level = 2', 438);
});

/* ---- Overriding ------------------------------------------------------------ */

test('calls are virtual: the most derived override runs, also for a bare name inside the base', async function () {
  const source = [
    'Class A',
    '  Public Overridable Function Who()',
    '    Who = "A"',
    '  End Function',
    '  Public Function Hello()',
    '    Hello = "hello " & Who() & "/" & Me.Who()',
    '  End Function',
    '  Public Overridable Property Get Size()',
    '    Size = 1',
    '  End Property',
    '  Public Function Twice()',
    '    Twice = Size * 2',
    '  End Function',
    'End Class',
    'Class B',
    '  Inherits A',
    '  Public Overrides Function Who()',
    '    Who = "B"',
    '  End Function',
    '  Public Overrides Property Get Size()',
    '    Size = 5',
    '  End Property',
    'End Class',
    'Class C',
    '  Inherits B',
    '  Public Overrides Function Who()',
    '    Who = "C over " & MyBase.Who()',
    '  End Function',
    'End Class',
    'Dim a As A, o As Object',
    'Set a = New A : Debug.Print a.Hello(); a.Twice()',
    'Set a = New B : Debug.Print a.Hello(); a.Twice()',
    'Set a = New C : Debug.Print a.Hello(); a.Twice()',
    'Set o = a : Debug.Print o.Who(); o.Size'
  ].join('\n');
  assert.deepEqual(await lines(source), ['hello A/A2', 'hello B/B10', 'hello C over B/C over B10', 'C over B5']);
});

test('MyBase.Member runs the nearest base implementation, not virtually', async function () {
  const source = [
    'Class A',
    '  Public Overridable Function F()',
    '    F = "A"',
    '  End Function',
    '  Public Overridable Property Get P()',
    '    P = "pA"',
    '  End Property',
    '  Public Overridable Property Let P(v)',
    '    Debug.Print "A.P = " & v',
    '  End Property',
    '  Public x',
    'End Class',
    'Class B',
    '  Inherits A',
    'End Class',
    'Class C',
    '  Inherits B',
    '  Public Overrides Function F()',
    '    F = "C+" & MyBase.F()',
    '  End Function',
    '  Public Overrides Property Get P()',
    '    P = "pC+" & MyBase.P',
    '  End Property',
    '  Public Overrides Property Let P(v)',
    '    MyBase.P = v & "!"',
    '    MyBase.x = v',
    '  End Property',
    'End Class',
    'Class D',
    '  Inherits C',
    '  Public Overrides Function F()',
    '    F = "D+" & MyBase.F()',
    '  End Function',
    'End Class',
    'Dim d As New D',
    'd.P = "v"',
    'Debug.Print d.F(); d.P; d.x'
  ].join('\n');
  assert.deepEqual(await lines(source), ['A.P = v!', 'D+C+ApC+pAv']);
});

test('overriding: the compile errors', async function () {
  const base = 'Class A\n  Public Sub Plain()\n  End Sub\n  Public Overridable Sub Open1()\n  End Sub\n  Public Overridable Function Fn(a)\n  End Function\n  Public Overridable Property Get P()\n  End Property\n  Public field1\n  Private secret\n  Private Sub Hidden()\n  End Sub\n  Public Event Ev()\n  Public Const K = 1\nEnd Class\nClass B\n  Inherits A\n';
  const end = '\nEnd Class';
  await refusedAll([
    [base + '  Public Sub Plain()\n  End Sub' + end, 19, /'Plain' is already a Sub of the base class 'A'; mark the Sub Overrides to replace it/],
    [base + '  Public Overrides Sub Plain()\n  End Sub' + end, 19, /'A\.Plain' is not Overridable and cannot be overridden/],
    [base + '  Public Sub Open1()\n  End Sub' + end, 19, /'Open1' is already a Sub of the base class 'A'; mark the Sub Overrides to replace it/],
    [base + '  Public Overrides Sub Nothing1()\n  End Sub' + end, 19, /'Nothing1' is marked Overrides, but no base class has a member of that name/],
    [base + '  Public Overrides Function Open1()\n  End Function' + end, 19, /'Open1' must be a Sub, like the member it overrides/],
    [base + '  Public Overrides Sub Fn(a)\n  End Sub' + end, 19, /'Fn' must be a Function, like the member it overrides/],
    [base + '  Public Overrides Function Fn(a, b)\n  End Function' + end, 19, /'Fn' must take 1 parameter, like the member it overrides/],
    [base + '  Public Overrides Function Fn()\n  End Function' + end, 19, /'Fn' must take 1 parameter, like the member it overrides/],
    [base + '  Public Overrides Property Get P(i)\n  End Property' + end, 19, /'P' must take 0 parameters, like the member it overrides/],
    [base + '  Public Overrides Property Let P(v)\n  End Property' + end, 19, /'P' cannot override: in the base class 'A' it is a property without a Property Let/],
    [base + '  Public Overrides Sub P()\n  End Sub' + end, 19, /'P' cannot override: in the base class 'A' it is a property/],
    [base + '  Public field1' + end, 19, /'field1' is already a field of the base class 'A' and cannot be declared again/],
    [base + '  Public Overrides Sub field1()\n  End Sub' + end, 19, /'field1' cannot override: in the base class 'A' it is a field/],
    [base + '  Public secret' + end, 19, /'secret' is already a field of the base class 'A' and cannot be declared again/],
    [base + '  Public Sub Hidden()\n  End Sub' + end, 19, /'Hidden' is already a Sub of the base class 'A'/],
    [base + '  Public Sub secret()\n  End Sub' + end, 19, /'secret' is already a field of the base class 'A'/],
    [base + '  Public Event Ev()' + end, 19, /'Ev' is already an event of the base class 'A' and cannot be declared again/],
    [base + '  Public Const K = 2' + end, 19, /'K' is already a constant of the base class 'A' and cannot be declared again/],
    [base + '  Public Plain' + end, 19, /'Plain' is already a Sub of the base class 'A' and cannot be declared again; only a procedure marked Overrides can replace an Overridable one/],
    ['Class A\n  Overrides Sub S()\n  End Sub\nEnd Class', 2, /'S' is marked Overrides, but the class has no base class/],
    ['Class A\n  Private Overridable Sub S()\n  End Sub\nEnd Class', 2, /A Private member cannot be Overridable: derived classes could not see it/],
    ['Class A\n  Public Overridable x As Long\nEnd Class', 2, /A field cannot be Overridable/],
    ['Class A\n  Public Overridable Event E()\nEnd Class', 2, /An event cannot be Overridable/],
    ['Overridable Sub S()\nEnd Sub', 1, /Overridable is only allowed inside a class/],
    ['Public Overrides Function F()\nEnd Function', 1, /Overrides is only allowed inside a class/]
  ]);
});

test('an override of an override needs no second Overridable', async function () {
  const source = 'Class A\n  Overridable Function F()\n    F = 1\n  End Function\nEnd Class\nClass B\n  Inherits A\n  Overrides Function F()\n    F = 2\n  End Function\nEnd Class\nClass C\n  Inherits B\n  Overrides Function F()\n    F = 3 + MyBase.F()\n  End Function\nEnd Class\nDim a As A\nSet a = New C\nDebug.Print a.F()';
  assert.deepEqual(await lines(source), ['5']);
});

test('Inherits: the compile errors', async function () {
  await refusedAll([
    ['Class A\n  Public x\n  Inherits B\nEnd Class\nClass B\nEnd Class', 3, /Inherits must be the first statement in the class/],
    ['Class A\n  Inherits A\nEnd Class', 2, /Class 'A' cannot inherit from itself, directly or indirectly/],
    ['Class A\n  Inherits B\nEnd Class\nClass B\n  Inherits C\nEnd Class\nClass C\n  Inherits A\nEnd Class', 8, /cannot inherit from itself, directly or indirectly/],
    ['Class A\n  Inherits B, C\nEnd Class\nClass B\nEnd Class\nClass C\nEnd Class', 2, /A class can inherit from one class only/],
    ['Class A\n  Inherits B\n  Inherits C\nEnd Class\nClass B\nEnd Class\nClass C\nEnd Class', 3, /A class can inherit from one class only/],
    ['Class A\n  Inherits Nope\nEnd Class', 2, /Unknown class 'Nope'/],
    ['Interface I\nEnd Interface\nClass A\n  Inherits I\nEnd Class', 4, /'I' is an interface and cannot be inherited from; use Implements/],
    ['Enum E\n  X\nEnd Enum\nClass A\n  Inherits E\nEnd Class', 5, /'E' is an Enum and cannot be inherited from/],
    ['Class A\n  Inherits Collection\nEnd Class', 2, /'Collection' is a built-in class and cannot be inherited from/],
    ['x = 1\nInherits B', 2, /Inherits is only allowed as the first statement of a class or an interface/]
  ]);
});

/* ---- MustInherit, MustOverride -------------------------------------------------- */

test('MustInherit and MustOverride', async function () {
  assert.deepEqual(await lines(SHAPES + 'Class Sq\n  Inherits Shape\n  Public Sub New()\n    MyBase.New "sq"\n  End Sub\n  Public Overrides Function Area() As Double\n    Area = 4\n  End Function\nEnd Class\nDim s As Shape\nSet s = New Sq\nDebug.Print s.Describe()'), ['sq with area 4']);
  await refusedAll([
    [SHAPES + 'Set s = New Shape("x")', 26, /'Shape' is MustInherit and cannot be created with New/],
    [SHAPES + 'Dim s As New Shape("x")', 26, /'Shape' is MustInherit and cannot be created with New/],
    ['Class A\n  Public MustOverride Sub S()\nEnd Class', 2, /MustOverride is only allowed in a MustInherit class; 'A' is not one/],
    [SHAPES + 'Class Blob\n  Inherits Shape\n  Public Sub New()\n    MyBase.New "blob"\n  End Sub\nEnd Class', 26, /Class 'Blob' must override Shape\.Area \(it is MustOverride\), or be declared MustInherit/],
    ['MustInherit Class A\n  MustOverride Property Get P()\n  MustOverride Property Let P(v)\nEnd Class\nClass B\n  Inherits A\n  Overrides Property Get P()\n  End Property\nEnd Class', 5, /Class 'B' must override Property Let A\.P/],
    ['MustInherit Class A\n  MustOverride Sub S()\n  End Sub\nEnd Class', 3, /End Sub without Sub/],
    ['MustInherit Class A\n  MustOverride Overridable Sub S()\nEnd Class', 2, /A MustOverride member is overridable as it is; remove Overridable/],
    ['MustInherit Class A\n  Private MustOverride Sub S()\nEnd Class', 2, /A Private member cannot be MustOverride/],
    ['MustInherit Class A\n  MustOverride Sub S()\nEnd Class\nClass B\n  Inherits A\n  Overrides Sub S()\n    MyBase.S\n  End Sub\nEnd Class', 7, /'A\.S' is MustOverride: there is no implementation to call/],
    ['MustOverride Sub S()', 1, /MustOverride is only allowed inside a class/],
    ['Sub S()\n  MustInherit Class A\n  End Class\nEnd Sub', 2, /A class must be declared at module level/]
  ]);
  /* A MustInherit class in between may leave the member for the next one. */
  const source = 'MustInherit Class A\n  MustOverride Function F()\n  Function G()\n    G = F() + 1\n  End Function\nEnd Class\nMustInherit Class B\n  Inherits A\nEnd Class\nClass C\n  Inherits B\n  Overrides Function F()\n    F = 41\n  End Function\nEnd Class\nDim a As A\nSet a = New C\nDebug.Print a.G()';
  assert.deepEqual(await lines(source), ['42']);
});

/* ---- Constructors ----------------------------------------------------------------- */

test('construction order: field defaults, MyBase.New arguments most derived first, Class_Initialize base first, Sub New bodies base first', async function () {
  const source = [
    'Class Part',
    '  Public Sub New(tag)',
    '    Debug.Print "field " & tag',
    '  End Sub',
    'End Class',
    'Class Base',
    '  Private p1 As New Part("of Base")',
    '  Public n As Long',
    '  Private Sub Class_Initialize()',
    '    Debug.Print "Base.Class_Initialize n=" & n',
    '    n = n + 1',
    '  End Sub',
    '  Public Sub New(ByVal x)',
    '    Debug.Print "Base.New " & x & " n=" & n',
    '  End Sub',
    'End Class',
    'Class Derived',
    '  Inherits Base',
    '  Private p2 As New Part("of Derived")',
    '  Private Sub Class_Initialize()',
    '    Debug.Print "Derived.Class_Initialize n=" & n',
    '    n = n + 10',
    '  End Sub',
    '  Public Sub New(ByVal y)',
    '    MyBase.New Arg("Derived", y * 2)',
    '    Debug.Print "Derived.New " & y & " n=" & n',
    '  End Sub',
    '  Protected Function Arg(who, v)',
    '    Debug.Print who & " evaluates its MyBase.New arguments, n=" & n',
    '    Arg = v',
    '  End Function',
    'End Class',
    'Class Most',
    '  Inherits Derived',
    '  Public Sub New()',
    '    MyBase.New Arg("Most", 5)',
    '    Debug.Print "Most.New"',
    '  End Sub',
    'End Class',
    'Dim m As New Most',
    'Debug.Print TypeName(m); m.n'
  ].join('\n');
  assert.deepEqual(await lines(source), [
    'field of Base', 'field of Derived',
    'Most evaluates its MyBase.New arguments, n=0', 'Derived evaluates its MyBase.New arguments, n=0',
    'Base.Class_Initialize n=0', 'Derived.Class_Initialize n=1',
    'Base.New 10 n=11', 'Derived.New 5 n=11', 'Most.New', 'Most11'
  ]);
});

test('constructors chain: without MyBase.New the base constructor runs first with no arguments', async function () {
  const source = 'Class A\n  Public log\n  Public Sub New(Optional who = "nobody")\n    log = log & "A(" & who & ")"\n  End Sub\nEnd Class\nClass B\n  Inherits A\nEnd Class\nClass C\n  Inherits B\n  Public Sub New()\n    log = log & "C"\n  End Sub\nEnd Class\nClass D\n  Inherits C\n  Public Sub New(x)\n    MyBase.New\n    log = log & "D" & x\n  End Sub\nEnd Class\nDim b As New B, c As New C, d As New D(1)\nDebug.Print b.log; " "; c.log; " "; d.log';
  assert.deepEqual(await lines(source), ['A(nobody) A(nobody)C A(nobody)CD1']);
});

test('a class without Sub New passes no arguments on; New with arguments is error 450 then', async function () {
  await raises('Class A\n  Public Sub New(Optional x)\n  End Sub\nEnd Class\nClass B\n  Inherits A\nEnd Class\nSet x = New B(1)', 450);
});

test('constructor chaining: the compile errors', async function () {
  const base = 'Class A\n  Public Sub New(ByVal x)\n  End Sub\nEnd Class\n';
  await refusedAll([
    [base + 'Class B\n  Inherits A\n  Public Sub New()\n    y = 1\n  End Sub\nEnd Class', 7, /Sub New of 'B' must begin with MyBase\.New and its arguments: Sub New of the base class 'A' has required parameters/],
    [base + 'Class B\n  Inherits A\nEnd Class', 5, /Sub New of 'B' must begin with MyBase\.New and its arguments/],
    [base + 'Class B\n  Inherits A\n  Public Sub New()\n    y = 1\n    MyBase.New 1\n  End Sub\nEnd Class', 9, /MyBase\.New must be the first statement of Sub New/],
    [base + 'Class B\n  Inherits A\n  Public Sub T()\n    MyBase.New 1\n  End Sub\n  Public Sub New()\n    MyBase.New 1\n  End Sub\nEnd Class', 8, /MyBase\.New must be the first statement of Sub New/],
    ['Class A\n  Public Sub New()\n    MyBase.New\n  End Sub\nEnd Class', 3, /MyBase\.New: the class 'A' has no base class/],
    ['Class A\n  Sub T()\n    MyBase.Foo\n  End Sub\nEnd Class', 3, /MyBase: the class 'A' has no base class/],
    ['Class A\nEnd Class\nClass B\n  Inherits A\n  Sub T()\n    MyBase.Foo\n  End Sub\nEnd Class', 6, /The base class 'A' has no member 'Foo'/],
    ['Sub T()\n  MyBase.Foo\nEnd Sub', 2, /MyBase can only be used inside a class/],
    ['Class A\nEnd Class\nClass B\n  Inherits A\n  Sub T()\n    Set x = MyBase\n  End Sub\nEnd Class', 6, /Expected '\.' after MyBase/],
    ['Class A\n  Private Sub New()\n  End Sub\nEnd Class\nClass B\n  Inherits A\nEnd Class', 5, /Sub New of the base class 'A' is Private, so 'B' cannot be created/]
  ]);
  await raises(base + 'Class B\n  Inherits A\n  Public Sub New()\n    MyBase.New\n  End Sub\nEnd Class\nSet x = New B', 449);
  await raises(base + 'Class B\n  Inherits A\n  Public Sub New()\n    MyBase.New 1, 2\n  End Sub\nEnd Class\nSet x = New B', 450);
});

test('an error in a constructor leaves no object behind, and the failing New is the failed statement', async function () {
  const source = 'Class A\n  Public Sub New(x)\n    If x < 0 Then Err.Raise 5, , "negative"\n  End Sub\nEnd Class\nDim a As A\nOn Error Resume Next\nSet a = New A(-1)\nDebug.Print a Is Nothing; Err.Number; Err.Description; Err.Line\nSet a = New A(1)\nDebug.Print a Is Nothing';
  assert.deepEqual(await lines(source), ['True5negative3', 'False']);
});

/* ---- Interfaces ---------------------------------------------------------------------- */

const ISHAPE = [
  'Interface IShape',
  '    Function Area() As Double',
  '    Sub Draw(ByVal target)',
  '    Property Get Name() As String',
  '    Property Let Name(ByVal value As String)',
  'End Interface',
  ''
].join('\n');

const SQUARE = [
  'Class Square',
  '    Implements IShape',
  '    Private mName As String',
  '    Public Side',
  '    Public Function Area() As Double',
  '        Area = Side * Side',
  '    End Function',
  '    Public Sub Draw(ByVal target)',
  '        Debug.Print "drawing " & mName & " on " & target',
  '    End Sub',
  '    Public Property Get Name() As String',
  '        Name = mName',
  '    End Property',
  '    Public Property Let Name(ByVal value As String)',
  '        mName = value',
  '    End Property',
  '    Public Sub Extra()',
  '    End Sub',
  'End Class',
  ''
].join('\n');

test('a class implements an interface by having matching public members', async function () {
  const source = ISHAPE + SQUARE + 'Dim s As IShape, q As New Square\nq.Side = 3\nSet s = q\ns.Name = "sq"\ns.Draw "paper"\nDebug.Print s.Area(); s.Name; TypeOf s Is IShape; TypeOf q Is IShape; TypeOf s Is Square; TypeName(s); s Is q';
  assert.deepEqual(await lines(source), ['drawing sq on paper', '9sqTrueTrueTrueSquareTrue']);
});

test('through an interface variable only the interface members can be used', async function () {
  await refused(ISHAPE + SQUARE + 'Dim s As IShape\nSet s = New Square\ns.Extra', 28, /The interface 'IShape' has no member 'Extra'/);
  await refused(ISHAPE + SQUARE + 'Dim s As IShape\nSet s = New Square\ns.Side = 2', 28, /The interface 'IShape' has no member 'Side'/);
  await refused(ISHAPE + SQUARE + 'Sub Use(s As IShape)\n  Debug.Print s.Side\nEnd Sub', 27, /The interface 'IShape' has no member 'Side'/);
  await refused('Interface IRead\n  Property Get V()\nEnd Interface\nDim r As IRead\nr.V = 1', 5, /The property 'IRead\.V' cannot be assigned to: it has no Property Let/);
  /* As Object looks the member up at run time. */
  assert.deepEqual(await lines(ISHAPE + SQUARE + 'Dim s As IShape, o As Object\nSet s = New Square\nSet o = s\no.Side = 2\nDebug.Print o.Area()'), ['4']);
});

test('a variable As an interface refuses objects whose class does not implement it: error 13', async function () {
  await raises(ISHAPE + SQUARE + 'Class Other\nEnd Class\nDim s As IShape\nSet s = New Other', 13);
  await raises(ISHAPE + SQUARE + 'Dim s As IShape\nSet s = New Collection', 13);
  await raises(ISHAPE + SQUARE + 'Sub Use(s As IShape)\nEnd Sub\nUse New Collection', 13);
  assert.deepEqual(await lines(ISHAPE + SQUARE + 'Class Other\nEnd Class\nDebug.Print TypeOf New Other Is IShape; TypeOf New Square Is IShape'), ['FalseTrue']);
});

test('inherited members count, a derived class implements what its base implements, and interfaces may extend others', async function () {
  const source = [
    'Interface INamed',
    '  Property Get Name()',
    'End Interface',
    'Interface IPet',
    '  Inherits INamed',
    '  Function Sound()',
    'End Interface',
    'Interface IAged',
    '  Function Age()',
    'End Interface',
    'Class Animal',
    '  Public Property Get Name()',
    '    Name = "animal"',
    '  End Property',
    '  Public Function Age()',
    '    Age = 3',
    '  End Function',
    'End Class',
    'Class Dog',
    '  Inherits Animal',
    '  Implements IPet, IAged',
    '  Public Function Sound()',
    '    Sound = "woof"',
    '  End Function',
    'End Class',
    'Class Puppy',
    '  Inherits Dog',
    'End Class',
    'Dim p As IPet, n As INamed, a As IAged, d As New Puppy',
    'Set p = d : Set n = d : Set a = d : Set n = p',
    'Debug.Print p.Sound(); p.Name; n.Name; a.Age(); TypeOf d Is INamed; TypeOf d Is IPet; TypeOf New Animal Is INamed'
  ].join('\n');
  assert.deepEqual(await lines(source), ['woofanimalanimal3TrueTrueFalse']);
});

test('several Implements lines are allowed', async function () {
  assert.deepEqual(await lines('Interface A\n  Sub S()\nEnd Interface\nInterface B\n  Sub T()\nEnd Interface\nClass C\n  Implements A\n  Implements B\n  Sub S()\n  End Sub\n  Sub T()\n  End Sub\nEnd Class\nDebug.Print TypeOf New C Is A; TypeOf New C Is B'), ['TrueTrue']);
});

test('Implements is checked at link time: each missing or mismatched member is a compile error', async function () {
  const cls = function (body) { return ISHAPE + 'Class Sq\n  Implements IShape\n' + body + 'End Class'; };
  const area = '  Public Function Area() As Double\n  End Function\n';
  const draw = '  Public Sub Draw(ByVal target)\n  End Sub\n';
  const get = '  Public Property Get Name() As String\n  End Property\n';
  const let1 = '  Public Property Let Name(ByVal value As String)\n  End Property\n';
  assert.deepEqual(await lines(cls(area + draw + get + let1) + '\nDebug.Print "ok"'), ['ok']);
  await refusedAll([
    [cls(draw + get + let1), 8, /Class 'Sq' does not implement 'IShape\.Area': it needs a public Function Area with 0 parameters/],
    [cls('  Public Sub Area()\n  End Sub\n' + draw + get + let1), 8, /does not implement 'IShape\.Area': its member Area is a Sub, not a Function/],
    [cls('  Public Area\n' + draw + get + let1), 8, /does not implement 'IShape\.Area': its member Area is a field, not a Function/],
    [cls('  Public Function Area(x) As Double\n  End Function\n' + draw + get + let1), 8, /does not implement 'IShape\.Area': its Function takes 1 parameter instead of 0/],
    [cls(area + '  Private Sub Draw(ByVal target)\n  End Sub\n' + get + let1), 8, /does not implement 'IShape\.Draw': its Sub Draw is Private, not Public/],
    [cls(area + '  Protected Sub Draw(ByVal target)\n  End Sub\n' + get + let1), 8, /does not implement 'IShape\.Draw': its Sub Draw is Protected, not Public/],
    [cls(area + draw + get), 8, /does not implement 'IShape\.Name': its property has no Property Let Name/],
    [cls(area + draw + let1), 8, /does not implement 'IShape\.Name': its property has no Property Get Name/],
    [cls(area + draw + '  Public Name As String\n'), 8, /does not implement 'IShape\.Name': its member Name is a field, not a property/],
    [cls(area + draw + get + '  Private Property Let Name(ByVal value As String)\n  End Property\n'), 8, /does not implement 'IShape\.Name': its Property Let Name is Private, not Public/],
    [cls(area + draw + get + let1).replace('Implements IShape', 'Implements IShap'), 8, /Unknown interface 'IShap'/],
    [ISHAPE + 'Class Sq\n  Public x\n  Implements IShape\nEnd Class', 9, /Implements must come before the members of the class/],
    [ISHAPE + 'Class Other\nEnd Class\nClass Sq\n  Implements Other\nEnd Class', 10, /'Other' is not an interface; use Inherits for a class/],
    ['Implements IShape', 1, /Implements is only allowed at the start of a class/],
    ['Interface IE\n  Event Changed(v)\nEnd Interface\nClass C\n  Implements IE\nEnd Class', 5, /does not implement 'IE\.Changed': it needs an Event Changed with 1 parameter/],
    ['Interface IE\n  Event Changed(v)\nEnd Interface\nClass C\n  Implements IE\n  Public Event Changed()\nEnd Class', 5, /does not implement 'IE\.Changed': its event takes 0 parameters instead of 1/]
  ]);
});

test('an interface holds signature lines only, and cannot be created', async function () {
  await refusedAll([
    ['Interface I\n  Public x As Long\nEnd Interface', 2, /An interface holds only signature lines \(Sub, Function, Property Get \| Let \| Set, Event\); found 'x'/],
    ['Interface I\n  Dim x\nEnd Interface', 2, /The members of an interface are always public/],
    ['Interface I\n  Sub S()\n  End Sub\nEnd Interface', 3, /A member of an interface is a signature line only: no body and no End Sub/],
    ['Interface I\n  Private Sub S()\nEnd Interface', 2, /The members of an interface are always public/],
    ['Interface I\n  Const K = 1\nEnd Interface', 2, /An interface holds only signature lines/],
    ['Interface I\n  Sub S()\n  Function S()\nEnd Interface', 3, /'S' is already declared in this interface/],
    ['Interface I\n  Property Get P()\n  Property Get P()\nEnd Interface', 3, /Property Get P is already declared in this interface/],
    ['Interface I\n  Sub S()\n  Inherits J\nEnd Interface\nInterface J\nEnd Interface', 3, /Inherits must be the first statement in the interface/],
    ['Interface I\n  Inherits I\nEnd Interface', 2, /Interface 'I' cannot inherit from itself, directly or indirectly/],
    ['Interface I\n  Inherits J\nEnd Interface\nInterface J\n  Inherits I\nEnd Interface', 5, /cannot inherit from itself, directly or indirectly/],
    ['Class C\nEnd Class\nInterface I\n  Inherits C\nEnd Interface', 4, /'C' is not an interface; an interface can only inherit from interfaces/],
    ['Interface I\n  Inherits Nope\nEnd Interface', 2, /Unknown interface 'Nope'/],
    ['Interface I\nEnd Interface\nSet x = New I', 3, /'I' is an interface and cannot be created with New/],
    ['Interface I\nEnd Interface\nDim x As New I', 3, /'I' is an interface and cannot be created with New/],
    ['Interface I\n  Sub S()', 1, /Interface without End Interface/],
    ['Sub S()\n  Interface I\n  End Interface\nEnd Sub', 2, /An interface must be declared at module level, outside any procedure/],
    ['Class C\n  Interface I\n  End Interface\nEnd Class', 2, /An interface must be declared at module level, outside any class/],
    ['Interface I\nEnd Interface\nx = I', 3, /'I' is an interface, not a value/]
  ]);
});

test('a Private interface is visible in its own module only; a public one everywhere', async function () {
  assert.deepEqual(await lines({
    'A.bas': 'Public Interface IOne\n  Function F()\nEnd Interface\nPrivate Interface ITwo\n  Function G()\nEnd Interface',
    'B.bas': 'Class C\n  Implements IOne\n  Function F()\n    F = 1\n  End Function\nEnd Class\nDim i As IOne\nSet i = New C\nDebug.Print i.F()'
  }), ['1']);
  const e = await compileFailure({ 'A.bas': 'Private Interface ITwo\nEnd Interface', 'B.bas': 'Dim i As ITwo' });
  assert.match(e.message, /Unknown type 'ITwo'/);
});

test('classes, interfaces, enums and events across modules, each compiled on its own, in either load order', async function () {
  const a = "Public Enum Level\n  Low = 1\n  High\nEnd Enum\nPublic Interface INamed\n  Property Get Name()\n  Event Renamed(n)\nEnd Interface\nPublic MustInherit Class Base\n  Implements INamed\n  Public Event Renamed(n)\n  Protected mName\n  Public Property Get Name()\n    Name = mName\n  End Property\n  Public MustOverride Function Kind()\n  Public Overridable Sub Rename(n)\n    mName = n\n    RaiseEvent Renamed(n)\n  End Sub\n  Public Sub New(n)\n    mName = n\n  End Sub\nEnd Class\nPublic Const Limit = 10\n";
  const b = "Option Explicit\nClass Thing\n  Inherits Base\n  Implements INamed\n  Public Rank As Level\n  Public Sub New()\n    MyBase.New \"thing\"\n    Rank = High\n  End Sub\n  Public Overrides Function Kind()\n    Kind = \"thing \" & mName & \" \" & MyBase.Name\n  End Function\n  Public Overrides Sub Rename(n)\n    MyBase.Rename n & \"!\"\n    RaiseEvent Renamed(\"again\")\n  End Sub\nEnd Class\nConst Twice = Limit * 2\nConst Top = Level.High\nDim WithEvents t As Thing, n As INamed, l As Level\nSub t_Renamed(n)\n  Debug.Print \"renamed \" & n\nEnd Sub\nSet t = New Thing\nSet n = t\nt.Rename \"x\"\nl = Low\nFor l = Low To High\n  Debug.Print l;\nNext\nDebug.Print\nDebug.Print n.Name; \" \"; t.Kind(); t.Rank; Twice; Top; TypeOf t Is Base; TypeOf t Is INamed\nSelect Case t.Rank\n  Case Level.High : Debug.Print \"high\"\nEnd Select\n";
  const expected = ['renamed x!', 'renamed again', '12', 'x! thing x! x!2202TrueTrue', 'high'];
  assert.deepEqual(await lines({ 'A.bas': a, 'B.bas': b }), expected);
  assert.deepEqual(await lines({ 'B.bas': b, 'A.bas': a }), expected);
  /* What a module cannot know on its own is checked when the modules are linked. */
  const e = await compileFailure({ 'B.bas': 'Class Thing\n  Inherits Base\n  Public Overrides Sub Nope()\n  End Sub\n  Public Sub New()\n    MyBase.New "x"\n  End Sub\nEnd Class', 'A.bas': a });
  assert.deepEqual(e.errors.map(function (x) { return x.script + ':' + x.line + ': ' + x.message; }), [
    'B.bas:1: Class \'Thing\' must override Base.Kind (it is MustOverride), or be declared MustInherit',
    'B.bas:3: \'Nope\' is marked Overrides, but no base class has a member of that name'
  ]);
});
