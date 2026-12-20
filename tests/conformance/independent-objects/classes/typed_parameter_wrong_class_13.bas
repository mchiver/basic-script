Class Cat
End Class
Class Dog
End Class
Sub Stroke(ByVal c As Cat)
    Debug.Print "stroked a " & TypeName(c)
End Sub
Dim v
Set v = New Cat
Stroke v
Set v = New Dog
Stroke v
Debug.Print "not reached"
