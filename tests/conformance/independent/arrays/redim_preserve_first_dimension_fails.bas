Dim g()
ReDim g(1, 1)
Debug.Print "start"
ReDim Preserve g(2, 1)
Debug.Print "not reached"
