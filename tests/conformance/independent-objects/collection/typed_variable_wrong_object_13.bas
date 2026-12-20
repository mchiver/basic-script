Dim c As Collection, d As New Dictionary, o As Object
Set c = New Collection
Debug.Print "collection ok"
Set o = d
Set c = o
Debug.Print "not reached"
