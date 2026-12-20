Dim total As Long
Dim label As String
Class Acc
    Public total As Long
    Public Sub AddOne()
        total = total + 1
        label = label & "+"
    End Sub
End Class
Dim a As New Acc
total = 50
a.AddOne
a.AddOne
Debug.Print total & " " & a.total & " " & label
