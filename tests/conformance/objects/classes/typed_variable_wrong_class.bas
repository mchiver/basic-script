Class Cat
End Class
Class Dog
End Class

Dim c As Cat, anything
Set anything = New Dog
Debug.Print TypeName(anything)
Set c = anything
Debug.Print "not reached"
