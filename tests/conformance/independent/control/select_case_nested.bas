Dim a, b
a = 1 : b = 2
Select Case a
  Case 1
    Select Case b
      Case 1
        Debug.Print "1/1"
      Case 2
        Debug.Print "1/2"
    End Select
    Debug.Print "after inner"
  Case 2
    Debug.Print "2"
End Select
