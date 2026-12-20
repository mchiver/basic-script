On Error Resume Next
Debug.Print Err.Number & " [" & Err.Description & "]"
Err.Raise 5, "Account", "Deposit must be positive"
Debug.Print Err.Number & "|" & Err.Source & "|" & Err.Description
Err.Raise 1234, "Somewhere"
Debug.Print Err.Number & "|" & Err.Source & "|" & Err.Description
Err.Raise 11, , "custom text"
Debug.Print Err.Number & "|" & Err.Description
Err.Raise 11, "Src"
Debug.Print Err.Number & "|" & Err.Source & "|" & Err.Description
Err.Clear
Debug.Print Err.Number & " [" & Err.Description & "]"
