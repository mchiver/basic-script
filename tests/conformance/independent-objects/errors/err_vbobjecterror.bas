Debug.Print vbObjectError
On Error Resume Next
Err.Raise vbObjectError + 513, "Widget", "custom failure"
Debug.Print Err.Number
Debug.Print Err.Number - vbObjectError
Debug.Print Err.Source & ": " & Err.Description
Err.Raise vbObjectError + 1
Debug.Print Err.Number & " " & Err.Description
