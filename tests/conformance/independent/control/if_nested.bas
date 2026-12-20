Dim a, b
a = 1 : b = 2
If a = 1 Then
  If b = 1 Then
    Debug.Print "1-1"
  Else
    Debug.Print "1-other"
  End If
  Debug.Print "after inner"
Else
  Debug.Print "outer else"
End If
If a = 2 Then
  If b = 2 Then
    Debug.Print "wrong"
  End If
Else
  If b = 2 Then Debug.Print "else-inner"
End If
