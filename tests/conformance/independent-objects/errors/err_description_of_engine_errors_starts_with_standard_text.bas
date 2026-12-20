Sub Check(ByVal expected As String)
    Debug.Print Err.Number & " " & (Left(Err.Description, Len(expected)) = expected)
End Sub
On Error Resume Next
Dim z As Long, a(2) As Long, b As Byte
z = 1 \ z
Check "Division by zero"
z = CLng("abc")
Check "Type mismatch"
a(9) = 1
Check "Subscript out of range"
b = 300
Check "Overflow"
z = Mid("abc", 0)
Check "Invalid procedure call or argument"
