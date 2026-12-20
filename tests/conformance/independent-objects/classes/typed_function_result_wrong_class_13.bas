Class Cat
End Class
Class Dog
End Class
Function Pick(ByVal wantCat As Boolean) As Cat
    Dim o As Object
    If wantCat Then Set o = New Cat Else Set o = New Dog
    Set Pick = o
End Function
Dim r As Object
Set r = Pick(True)
Debug.Print TypeName(r)
Set r = Pick(False)
Debug.Print "not reached"
