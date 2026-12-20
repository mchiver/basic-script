Function ReadNumber(ByVal text As String) As Long
    On Error GoTo Failed
    ReadNumber = CLng(text)
    Exit Function
Failed:
    Debug.Print "Error " & Err.Number
    ReadNumber = -1
End Function
Debug.Print ReadNumber("42")
Debug.Print ReadNumber("abc")
Debug.Print ReadNumber("7")
