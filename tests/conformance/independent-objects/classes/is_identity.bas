Class Thing
    Public N As Long
End Class
Dim a As Thing, b As Thing, c As Thing
Set a = New Thing
Set b = New Thing
Set c = a
Debug.Print a Is b
Debug.Print a Is c
Debug.Print c Is a
c.N = 5
Debug.Print a.N
Debug.Print a Is a
