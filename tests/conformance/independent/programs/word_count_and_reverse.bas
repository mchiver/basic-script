Function ReverseWords(s)
  Dim parts, i, r
  parts = Split(s, " ")
  For i = UBound(parts) To 0 Step -1
    r = r & parts(i)
    If i > 0 Then r = r & " "
  Next
  ReverseWords = r
End Function
Function CountChar(s, ch)
  Dim i
  CountChar = 0
  For i = 1 To Len(s)
    If Mid(s, i, 1) = ch Then CountChar = CountChar + 1
  Next
End Function
Function Capitalise(s)
  Dim w, r
  For Each w In Split(s, " ")
    If Len(r) > 0 Then r = r & " "
    r = r & UCase(Left(w, 1)) & LCase(Mid(w, 2))
  Next
  Capitalise = r
End Function
Debug.Print ReverseWords("the quick brown fox")
Debug.Print CountChar("mississippi", "s"); CountChar("mississippi", "z")
Debug.Print Capitalise("hELLO wORLD from basic")
