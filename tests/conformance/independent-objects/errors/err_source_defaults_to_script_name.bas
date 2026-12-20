On Error Resume Next
Dim z As Long
z = 1 \ z
Debug.Print Err.Source
Err.Raise 700
Debug.Print Err.Source
Err.Raise 700, "Mine"
Debug.Print Err.Source
z = 1 \ z
Debug.Print Err.Source
