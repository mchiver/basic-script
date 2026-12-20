Enum Level
    Low
    Medium
    High
End Enum
Function Describe(ByVal l As Level) As String
    Select Case l
        Case Low
            Describe = "low"
        Case Level.Medium
            Describe = "medium"
        Case High
            Describe = "high"
        Case Else
            Describe = "unknown " & l
    End Select
End Function
Function NextLevel(ByVal l As Level) As Level
    If l < High Then NextLevel = l + 1 Else NextLevel = High
End Function
Dim i As Long
For i = Low To High + 1
    Debug.Print i & " " & Describe(i)
Next
Debug.Print Describe(NextLevel(Low)) & " " & Describe(NextLevel(High))
