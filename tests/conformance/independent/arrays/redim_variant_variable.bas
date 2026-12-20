Dim v
ReDim v(3)
v(3) = "ok"
Debug.Print v(3); UBound(v); IsArray(v)
ReDim Preserve v(5)
Debug.Print v(3); UBound(v)
