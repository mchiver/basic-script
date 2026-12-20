Dim n, s
For n = 1 To 5
  If n = 1 Then
    s = "one"
  ElseIf n = 2 Then
    s = "two"
  ElseIf n < 5 Then
    s = "few"
  Else
    s = "many"
  End If
  Debug.Print s;
Next
Debug.Print
If n > 5 Then Debug.Print "single line"
If n < 5 Then Debug.Print "no" Else Debug.Print "single line else"
If n > 5 Then Debug.Print "a";: Debug.Print "b";: Debug.Print "c"
If n < 5 Then Debug.Print "x";: Debug.Print "y" Else Debug.Print "d";: Debug.Print "e"
If n > 5 Then If n > 100 Then Debug.Print "huge" Else Debug.Print "inner else"
If n < 5 Then If n > 100 Then Debug.Print "huge" Else Debug.Print "inner else"
Debug.Print "after the nested single-line Ifs"
If n > 5 Then
  If n > 100 Then
    Debug.Print "huge"
  Else
    If n = 6 Then Debug.Print "six" Else Debug.Print "other"
  End If
End If
If n = 6 Then s = "assigned": Debug.Print s
If False Then
ElseIf True Then
  Debug.Print "empty first branch"
End If
If True Then Else Debug.Print "never"
If False Then Debug.Print "never" Else
Debug.Print "done"
