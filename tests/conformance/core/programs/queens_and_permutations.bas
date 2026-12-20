Option Explicit
Dim columns(7) As Long, solutions As Long, firstSolution As String
Function Safe(ByVal row As Long, ByVal col As Long) As Boolean
  Dim r As Long
  For r = 0 To row - 1
    If columns(r) = col Or Abs(columns(r) - col) = row - r Then Exit Function
  Next
  Safe = True
End Function
Sub Place(ByVal row As Long)
  Dim col As Long, r As Long
  If row = 8 Then
    solutions = solutions + 1
    If solutions = 1 Then
      For r = 0 To 7: firstSolution = firstSolution & columns(r): Next
    End If
    Exit Sub
  End If
  For col = 0 To 7
    If Safe(row, col) Then
      columns(row) = col
      Place row + 1
    End If
  Next
End Sub
Place 0
Debug.Print solutions; "solutions; the first is "; firstSolution

Dim results As String, count As Long
Sub Permute(ByVal prefix As String, ByVal rest As String)
  Dim i As Long
  If Len(rest) = 0 Then
    count = count + 1
    results = results & prefix & " "
    Exit Sub
  End If
  For i = 1 To Len(rest)
    Permute prefix & Mid(rest, i, 1), Left(rest, i - 1) & Mid(rest, i + 1)
  Next
End Sub
Permute "", "abc"
Debug.Print count; Trim(results)
count = 0: results = ""
Permute "", "abcde"
Debug.Print count; Left(results, 11); Right(Trim(results), 5)
