Dim p
p = Split("a,b,c", ",")
Debug.Print LBound(p); UBound(p); p(0); p(1); p(2)
p = Split("one two  three")
Debug.Print UBound(p); p(0); "[" & p(2) & "]"; p(3)
p = Split("abc", ",")
Debug.Print UBound(p); p(0)
p = Split("a,,b", ",")
Debug.Print UBound(p); "[" & p(1) & "]"
p = Split("a--b--c", "--")
Debug.Print UBound(p); p(2)
p = Split(",a,", ",")
Debug.Print UBound(p); "[" & p(0) & "]"; p(1); "[" & p(2) & "]"
p = Split("a.b|c", ".")
Debug.Print UBound(p); p(1)
Debug.Print TypeName(p(0)); IsArray(p)
