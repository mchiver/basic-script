On Error Resume Next
Debug.Print Err.Number; "["; Err.Description; "]"
Dim a(3)
a(9) = 1
Debug.Print Err.Number; " "; Err.Description; " "; Err.Source; Err.Line
If Err Then Debug.Print "Err is its number: " & Err
Err = 0
Debug.Print Err.Number
Err.Raise vbObjectError + 513, "Orders", "Out of stock"
Debug.Print Err.Number - vbObjectError; Err.Source; " "; Err.Description; Err.Line
Err.Clear
Debug.Print Err.Number; "["; Err.Description; Err.Source; "]"; Err.Line
Error 53
Debug.Print Err.Number; Err.Description
Err.Raise 0
Debug.Print Err.Number
