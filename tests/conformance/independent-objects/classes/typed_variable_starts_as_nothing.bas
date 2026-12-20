Class Thing
    Public N As Long
End Class
Dim t As Thing
Debug.Print t Is Nothing
Debug.Print TypeName(t)
Set t = New Thing
Debug.Print t Is Nothing
Set t = Nothing
Debug.Print t Is Nothing
