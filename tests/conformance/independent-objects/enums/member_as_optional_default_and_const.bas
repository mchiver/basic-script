Enum Level
    Low
    Medium
    High
End Enum
Const Usual As Long = Level.Medium
Function Describe(Optional ByVal l As Level = High) As String
    Describe = "level " & l
End Function
Debug.Print Describe()
Debug.Print Describe(Low)
Debug.Print Describe(Usual)
