Dim c As New Collection
c.Add "a", "key"
On Error Resume Next
c.Add "b", "KEY"
Debug.Print "duplicate key:"; Err.Number
c.Add "b", , 1, 1
Debug.Print "before and after:"; Err.Number
Debug.Print c("missing")
Debug.Print "missing key:"; Err.Number
Debug.Print c(0)
Debug.Print "index 0:"; Err.Number
Debug.Print c(2)
Debug.Print "index beyond Count:"; Err.Number
c.Remove 5
Debug.Print "Remove beyond Count:"; Err.Number
c.Remove "nope"
Debug.Print "Remove missing key:"; Err.Number
c.Fly
Debug.Print "unknown member:"; Err.Number
Debug.Print c.Count
