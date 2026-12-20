Class Cat
    Public N As Long
End Class
Class Dog
    Public N As Long
End Class
Dim c As Cat, v
Set c = New Cat
Debug.Print "cat ok"
Set v = New Dog
Set c = v
Debug.Print "not reached"
