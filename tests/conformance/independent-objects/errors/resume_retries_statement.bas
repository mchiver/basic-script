Sub Work()
    Dim d As Long, fixes As Long
    On Error GoTo Fix
    Debug.Print "start"
    Debug.Print 100 \ d
    Debug.Print "fixes: " & fixes
    Exit Sub
Fix:
    Debug.Print "fixing " & Err.Number
    fixes = fixes + 1
    d = 4
    Resume
End Sub
Work
