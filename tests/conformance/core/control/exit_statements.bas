Sub Search(target)
  Dim i, j
  For i = 1 To 3
    For j = 1 To 3
      If i * j = target Then
        Debug.Print "found"; i; j
        Exit Sub
      End If
      If j = 2 Then Exit For
    Next
    Debug.Print "row"; i; "done, j ="; j
  Next
  Debug.Print "not found"
End Sub
Function FirstOver(limit)
  Dim n
  FirstOver = -1
  For n = 1 To 100
    If n * n > limit Then
      FirstOver = n
      Exit Function
    End If
  Next
  FirstOver = 0
End Function
Search 4
Search 9
Debug.Print FirstOver(50); FirstOver(100000)
Dim i, n
For i = 1 To 3
  Do
    n = n + 1
    If n > 100 Then Exit For
    If n Mod 2 = 0 Then Exit Do
  Loop
Next
Debug.Print i; n
Do
  For i = 1 To 10
    If i = 4 Then Exit Do
  Next
Loop
Debug.Print "Exit Do from inside For:"; i
