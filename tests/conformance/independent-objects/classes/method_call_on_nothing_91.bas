Class Thing
    Public Sub Poke()
        Debug.Print "poke"
    End Sub
End Class
Dim t As Object
Debug.Print "start"
t.Poke
Debug.Print "not reached"
