Dim v
Debug.Print IsEmpty(v)
Debug.Print v + 1
Debug.Print "[" & v & "]"
Debug.Print v = 0
Debug.Print v = ""
Debug.Print Len(v)
Debug.Print v * 5
Debug.Print TypeName(v)
v = v + 1
Debug.Print v; IsEmpty(v)
v = Empty
Debug.Print IsEmpty(v)
Debug.Print CInt(Empty); CStr(Empty) & "|"; CBool(Empty)
