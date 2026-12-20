Class Shape
End Class
Class Circle
    Inherits Shape
End Class

Dim s As Shape, c As New Circle, other As New Circle, o As Object
Set s = c
Debug.Print TypeName(s); TypeName(o); TypeName(New Collection)
Debug.Print TypeOf s Is Shape; TypeOf s Is Circle; TypeOf s Is Object; TypeOf New Shape Is Circle
Debug.Print s Is c; c Is other; o Is Nothing; Not s Is Nothing
If TypeOf s Is Circle And Not s Is other Then Debug.Print "a circle, but not the other one"
On Error Resume Next
Debug.Print TypeOf o Is Shape
Debug.Print Err.Number
