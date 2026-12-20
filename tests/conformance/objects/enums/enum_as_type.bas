Enum Level
    Low = 1
    Medium
    High
End Enum

Function Name(ByVal l As Level) As String
    Select Case l
        Case Low: Name = "low"
        Case Level.Medium: Name = "medium"
        Case High: Name = "high"
        Case Else: Name = "level " & l
    End Select
End Function

Dim l As Level, i As Long
For l = Low To High
    Debug.Print Name(l)
Next
l = 7.6
Debug.Print Name(l); " "; TypeName(l)
