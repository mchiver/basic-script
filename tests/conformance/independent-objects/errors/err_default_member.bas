On Error Resume Next
If Err Then Debug.Print "unexpected" Else Debug.Print "no error"
Err.Raise 13
If Err Then Debug.Print "error set"
If Err = 13 Then Debug.Print "is 13"
Dim n As Long
n = Err
Debug.Print n
Err = 0
Debug.Print Err.Number
If Err <> 0 Then Debug.Print "unexpected" Else Debug.Print "cleared"
