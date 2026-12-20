Sub Report()
    Debug.Print "report sees " & Err.Number & " [" & Err.Description & "]"
End Sub
On Error Resume Next
Report
Err.Raise 9, , "nine"
Report
Err.Clear
Report
