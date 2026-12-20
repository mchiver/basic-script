Dim s, i
s = String(100000, "x")
Debug.Print Len(s)
s = ""
For i = 1 To 2000
  s = s & "ab"
Next
Debug.Print Len(s); Left(s, 4); Right(s, 3)
Debug.Print Len(Replace(s, "ab", "c"))
Debug.Print UBound(Split(s, "a"))
Debug.Print Len(Space(5000) & "x")
Debug.Print InStr(s & "z", "z")
