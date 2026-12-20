Class Thing
    Public N As Long
End Class
Dim v, w
Debug.Print IsObject(v)
Set v = New Thing
Debug.Print IsObject(v)
Set w = v
w.N = 3
Debug.Print v.N
Set w = New Thing
Debug.Print w.N & " " & v.N
v = "text"
Debug.Print IsObject(v)
