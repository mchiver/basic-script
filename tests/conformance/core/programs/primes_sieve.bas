Option Explicit
Const Limit = 100
Dim composite(Limit) As Boolean
Dim i As Long, j As Long, count As Long, line As String
For i = 2 To Limit
  If Not composite(i) Then
    count = count + 1
    line = line & i & " "
    For j = i * i To Limit Step i
      composite(j) = True
    Next j
  End If
Next i
Debug.Print Trim(line)
Debug.Print count; "primes up to"; Limit
