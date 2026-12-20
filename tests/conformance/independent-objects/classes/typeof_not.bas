Class Cat
End Class
Class Dog
End Class
Dim v
Set v = New Cat
If Not TypeOf v Is Dog Then Debug.Print "not a dog"
If Not TypeOf v Is Cat Then Debug.Print "not a cat" Else Debug.Print "a cat"
