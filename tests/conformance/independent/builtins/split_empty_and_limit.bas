Dim p
p = Split("", ",")
Debug.Print LBound(p); UBound(p)
p = Split("a,b,c,d", ",", 2)
Debug.Print UBound(p); p(0); "/"; p(1)
p = Split("a,b,c,d", ",", -1)
Debug.Print UBound(p)
