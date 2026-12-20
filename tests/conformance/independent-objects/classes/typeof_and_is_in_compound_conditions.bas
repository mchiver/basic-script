Class Cat
End Class
Class Dog
End Class
Class Fish
End Class
Function Furry(ByVal v As Object) As Boolean
    If TypeOf v Is Cat Or TypeOf v Is Dog Then Furry = True
End Function
Dim a As Object, b As Object
Debug.Print Furry(New Cat) & " " & Furry(New Dog) & " " & Furry(New Fish)
Set a = New Cat
If a Is Nothing Or b Is Nothing Then Debug.Print "one is missing"
If Not a Is Nothing And b Is Nothing Then Debug.Print "only a"
Set b = a
If a Is b And TypeOf b Is Cat And Not TypeOf b Is Dog Then Debug.Print "same cat"
