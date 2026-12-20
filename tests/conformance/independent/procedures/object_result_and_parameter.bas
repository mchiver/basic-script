Function GetNothing() As Object
  Set GetNothing = Nothing
End Function
Function IsUnset(o As Object) As Boolean
  IsUnset = o Is Nothing
End Function
Dim o As Object
Set o = GetNothing()
Debug.Print o Is Nothing
Debug.Print IsUnset(o); IsUnset(Nothing)
Debug.Print GetNothing() Is Nothing
