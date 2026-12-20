Class Thing
    Public Sub Poke()
        Debug.Print "poked"
    End Sub
End Class
Dim t
Set t = New Thing
t.Poke
t.Prod 1, 2
Debug.Print "not reached"
