Debug.Print Len(vbCrLf); Len(vbCr); Len(vbLf); Len(vbTab); Len(vbNullString)
Debug.Print Asc(vbCr); Asc(vbLf); Asc(vbTab)
Debug.Print vbCrLf = vbCr & vbLf
Debug.Print vbCrLf = Chr(13) & Chr(10)
Debug.Print vbNullString = ""
Debug.Print "a" & vbTab & "b"
Debug.Print InStr("x" & vbCrLf & "y", vbLf)
Debug.Print UBound(Split("l1" & vbCrLf & "l2" & vbCrLf & "l3", vbCrLf))
