Dim v
v = 1 : Debug.Print TypeName(v)
v = "a" : Debug.Print TypeName(v)
v = True : Debug.Print TypeName(v)
v = 1.5 : Debug.Print TypeName(v)
v = DateSerial(2026, 1, 1) : Debug.Print TypeName(v)
v = Null : Debug.Print TypeName(v)
v = Array(1, 2) : Debug.Print IsArray(v)
v = Empty : Debug.Print TypeName(v)
Dim w As Variant
w = "text" : Debug.Print w
w = 2.5 : Debug.Print w
