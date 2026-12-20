Class Pet
    Public Title As String
End Class
Dim v(2), i As Long
For i = 0 To 2
    Set v(i) = New Pet
    v(i).Title = "pet" & i
Next
Debug.Print v(0).Title & " " & v(1).Title & " " & v(2).Title
Debug.Print v(0) Is v(1)
Dim a
a = Array(v(2), v(0))
Debug.Print a(0).Title
Debug.Print a(1) Is v(0)
