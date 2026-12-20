Dim o As Object
Debug.Print o Is Nothing
Set o = Nothing
Debug.Print o Is Nothing
Debug.Print TypeName(o)
Debug.Print IsObject(o)
o = 5
Debug.Print "not reached"
