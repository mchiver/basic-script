Function Find(target)
  Dim i
  Find = -1
  For i = 1 To 5
    If i * 2 = target Then
      Find = i
      Exit Function
    End If
  Next
  Debug.Print "not found "; target
End Function
Debug.Print Find(6)
Debug.Print Find(7)
