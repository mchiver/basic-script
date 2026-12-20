On Error Resume Next
Dim z As Long, a(1) As Long
z = 1 \ z
Debug.Print Err.Number
a(5) = 1
Debug.Print Err.Number
Err.Raise 700, "Mine", "mine"
Debug.Print Err.Number & " " & Err.Source
z = CLng("q")
Debug.Print Err.Number & " " & (Err.Source = "Mine") & " " & (Err.Description = "mine")
