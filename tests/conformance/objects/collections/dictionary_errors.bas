Dim d As New Dictionary
d.Add "a", 1
On Error Resume Next
d.Add "a", 2
Debug.Print "Add existing key:"; Err.Number; Err.Description
d.Remove "zz"
Debug.Print "Remove missing key:"; Err.Number; Err.Description
d("obj") = New Collection
Debug.Print "object without Set:"; Err.Number
Set d("obj") = New Collection
Debug.Print TypeName(d("obj")); d.Count
