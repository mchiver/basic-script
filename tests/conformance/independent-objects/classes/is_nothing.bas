Class Thing
End Class
Dim a As Thing, v
Debug.Print a Is Nothing
Debug.Print Nothing Is a
Set a = New Thing
Debug.Print a Is Nothing
Debug.Print Not a Is Nothing
If Not a Is Nothing Then Debug.Print "set"
Set v = a
Set a = Nothing
If a Is Nothing Then Debug.Print "cleared"
Debug.Print v Is Nothing
