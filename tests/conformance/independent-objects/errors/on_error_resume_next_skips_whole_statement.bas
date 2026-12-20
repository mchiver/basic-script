On Error Resume Next
Dim z As Long, a(2) As Long
Debug.Print "one"
Debug.Print 1 \ z
Debug.Print "two"
a(7) = 1
Debug.Print "three"
z = CLng("x") + 5
Debug.Print z
Debug.Print "four" : z = 1 \ z : Debug.Print "five"
