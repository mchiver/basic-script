Dim v
v = Array(1, "two", 3.5, True)
Debug.Print LBound(v); UBound(v)
Debug.Print v(0); v(1); v(2); v(3)
Debug.Print IsArray(v); TypeName(v(1)); TypeName(v(3))
v(1) = 20
Debug.Print v(1) + 1
Debug.Print UBound(Array("a"))
