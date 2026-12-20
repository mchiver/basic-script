On Error Resume Next
Err.Raise 0
Debug.Print Err.Number
Err.Clear
Err.Raise -2147483649
Debug.Print Err.Number
Err.Clear
Err.Raise -2147483648
Debug.Print Err.Number
Err.Raise 2147483647
Debug.Print Err.Number
