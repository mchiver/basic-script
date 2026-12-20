MustInherit Class Shape
    Public Title As String
    Public Sub New(ByVal title As String)
        Me.Title = title
    End Sub
    Public MustOverride Function Area() As Double
    Public Overridable Function Describe() As String
        Describe = Title & " area " & Area()
    End Function
End Class
Class Rect
    Inherits Shape
    Protected w As Double
    Protected h As Double
    Public Sub New(ByVal w As Double, ByVal h As Double)
        MyBase.New "rect"
        If w <= 0 Or h <= 0 Then Err.Raise 5, "Rect", "sides must be positive"
        Me.w = w
        Me.h = h
    End Sub
    Public Overrides Function Area() As Double
        Area = w * h
    End Function
End Class
Class Square
    Inherits Rect
    Public Sub New(ByVal side As Double)
        MyBase.New side, side
        Title = "square"
    End Sub
    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & " (side " & w & ")"
    End Function
End Class
Class Triangle
    Inherits Shape
    Private b As Double, h As Double
    Public Sub New(ByVal b As Double, ByVal h As Double)
        MyBase.New "triangle"
        Me.b = b
        Me.h = h
    End Sub
    Public Overrides Function Area() As Double
        Area = b * h / 2
    End Function
End Class

Function MakeShape(ByVal kind As String, ByVal a As Double, ByVal b As Double) As Shape
    Select Case kind
        Case "rect"
            Set MakeShape = New Rect(a, b)
        Case "square"
            Set MakeShape = New Square(a)
        Case "triangle"
            Set MakeShape = New Triangle(a, b)
        Case Else
            Err.Raise vbObjectError + 10, "MakeShape", "unknown kind " & kind
    End Select
End Function

Sub TryAdd(ByVal shapes As Collection, ByVal kind As String, ByVal a As Double, ByVal b As Double)
    On Error GoTo Failed
    shapes.Add MakeShape(kind, a, b)
    Exit Sub
Failed:
    Debug.Print "skipped " & kind & ": " & Err.Description & " [" & Err.Source & "]"
End Sub

Dim shapes As New Collection, s As Shape, total As Double, x
TryAdd shapes, "rect", 2, 3
TryAdd shapes, "square", 4, 0
TryAdd shapes, "circle", 1, 0
TryAdd shapes, "triangle", 3, 5
TryAdd shapes, "rect", -1, 2
For Each x In shapes
    Set s = x
    Debug.Print s.Describe()
    total = total + s.Area()
Next
Debug.Print shapes.Count & " shapes, total area " & total
If TypeOf shapes(2) Is Rect Then Debug.Print "a square is a rect"
