' Misspelt.bas: a mistake the compiler finds before anything runs.
' The Then is missing, and so the End If below it has no If to end.
Option Explicit

Sub Main()
    Dim total As Long
    total = 5
    If total > 3
        Debug.Print "large"
    End If
End Sub
