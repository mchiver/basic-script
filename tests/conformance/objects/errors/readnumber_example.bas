' The example of the specification, section 8.
Function ReadNumber(ByVal text As String) As Long
    On Error GoTo Failed
    ReadNumber = CLng(text)
    Exit Function
Failed:
    Debug.Print "Error " & Err.Number & ": " & Err.Description
    ReadNumber = -1
End Function

Debug.Print ReadNumber("42")
Debug.Print ReadNumber("forty-two")
Debug.Print ReadNumber("99999999999")
Debug.Print Err.Number
