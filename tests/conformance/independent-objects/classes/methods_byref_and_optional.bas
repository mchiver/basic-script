Class Tool
    Public Sub Bump(ByRef n As Long, Optional ByVal amount As Long = 1)
        n = n + amount
    End Sub
    Public Function Describe(ByVal what As String, Optional ByVal times As Long = 2) As String
        Dim i As Long
        For i = 1 To times
            Describe = Describe & what
        Next
    End Function
End Class
Dim t As Tool, x As Long
Set t = New Tool
x = 10
t.Bump x
Debug.Print x
t.Bump x, 5
Debug.Print x
Debug.Print t.Describe("ab")
Debug.Print t.Describe("ab", 3)
Debug.Print t.Describe(times:=1, what:="z")
