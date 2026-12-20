Class Cat
End Class
Class Dog
End Class
Dim v
Set v = New Cat
If TypeOf v Is Cat Then Debug.Print "a cat"
If TypeOf v Is Dog Then Debug.Print "a dog" Else Debug.Print "not a dog"
Set v = New Dog
If TypeOf v Is Dog Then
    Debug.Print "now a dog"
End If
Dim b As Boolean
b = TypeOf v Is Cat
Debug.Print b
Debug.Print TypeOf v Is Dog
