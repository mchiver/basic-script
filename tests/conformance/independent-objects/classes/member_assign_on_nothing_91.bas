Class Thing
    Public N As Long
End Class
Dim t As Thing
Set t = New Thing
t.N = 1
Set t = Nothing
Debug.Print "start"
t.N = 2
Debug.Print "not reached"
