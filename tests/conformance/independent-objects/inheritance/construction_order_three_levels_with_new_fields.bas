Class Part
    Public Sub New()
        Debug.Print "part made"
    End Sub
End Class
Class A1
    Public PartA As New Part
    Private Sub Class_Initialize()
        Debug.Print "A init " & Describe()
    End Sub
    Public Sub New(ByVal n As Long)
        Debug.Print "A new " & n
    End Sub
    Public Overridable Function Describe() As String
        Describe = "A"
    End Function
End Class
Class B1
    Inherits A1
    Public PartB As New Part
    Public Count As Long
    Private Sub Class_Initialize()
        Count = 10
        Debug.Print "B init"
    End Sub
    Public Sub New(ByVal n As Long)
        MyBase.New n * 2
        Count = Count + n
        Debug.Print "B new " & n
    End Sub
    Public Overrides Function Describe() As String
        Describe = "B has part: " & Not (PartB Is Nothing)
    End Function
End Class
Class C1
    Inherits B1
    Public Sub New()
        MyBase.New 3
        Debug.Print "C new " & Count
    End Sub
End Class
Dim c As New C1
Debug.Print c.Count & " " & (c.PartA Is c.PartB)
