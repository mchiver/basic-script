Class A1
    Private Sub Class_Initialize()
        Debug.Print "A init"
    End Sub
    Public Sub New(ByVal n As Long)
        Debug.Print "A new " & n
    End Sub
End Class
Class B1
    Inherits A1
    Private Sub Class_Initialize()
        Debug.Print "B init"
    End Sub
    Public Sub New(ByVal d As Long)
        MyBase.New 10 \ d
        Debug.Print "B new " & d
    End Sub
End Class
Dim b As B1
On Error Resume Next
Set b = New B1(0)
Debug.Print (b Is Nothing) & " " & Err.Number
Err.Clear
Set b = New B1(5)
Debug.Print (b Is Nothing) & " " & Err.Number
