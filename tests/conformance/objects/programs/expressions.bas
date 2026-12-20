' A small expression tree: an interface, classes implementing it, recursion and error handling.
Interface INode
    Function Value() As Double
    Function Text() As String
End Interface

Class Number
    Implements INode
    Private n As Double
    Public Sub New(ByVal v As Double)
        n = v
    End Sub
    Public Function Value() As Double
        Value = n
    End Function
    Public Function Text() As String
        Text = CStr(n)
    End Function
End Class

MustInherit Class Binary
    Implements INode
    Protected left As INode, right As INode
    Public Sub New(ByVal l As INode, ByVal r As INode)
        Set left = l
        Set right = r
    End Sub
    Protected MustOverride Function Symbol() As String
    Protected MustOverride Function Apply(ByVal a As Double, ByVal b As Double) As Double
    Public Function Value() As Double
        Value = Apply(left.Value(), right.Value())
    End Function
    Public Function Text() As String
        Text = "(" & left.Text() & " " & Symbol() & " " & right.Text() & ")"
    End Function
End Class

Class Add
    Inherits Binary
    Public Sub New(ByVal l As INode, ByVal r As INode)
        MyBase.New l, r
    End Sub
    Protected Overrides Function Symbol() As String
        Symbol = "+"
    End Function
    Protected Overrides Function Apply(ByVal a As Double, ByVal b As Double) As Double
        Apply = a + b
    End Function
End Class

Class Divide
    Inherits Binary
    Public Sub New(ByVal l As INode, ByVal r As INode)
        MyBase.New l, r
    End Sub
    Protected Overrides Function Symbol() As String
        Symbol = "/"
    End Function
    Protected Overrides Function Apply(ByVal a As Double, ByVal b As Double) As Double
        Apply = a / b
    End Function
End Class

Function Num(ByVal v As Double) As INode
    Set Num = New Number(v)
End Function

Sub Show(ByVal node As INode)
    On Error GoTo Failed
    Debug.Print node.Text() & " = " & node.Value()
    Exit Sub
Failed:
    Debug.Print node.Text() & " fails: " & Err.Description
End Sub

Dim tree As INode
Set tree = New Add(Num(1), New Divide(Num(9), New Add(Num(1), Num(2))))
Show tree
Show New Divide(tree, New Add(Num(2), Num(-2)))
Show New Add(New Add(Num(0.1), Num(0.2)), Num(0.3))
Debug.Print TypeOf tree Is INode; TypeOf tree Is Binary; TypeOf tree Is Add; TypeName(tree)
