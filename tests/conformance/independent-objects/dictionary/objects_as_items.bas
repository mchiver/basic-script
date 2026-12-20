Class Pet
    Public Title As String
End Class
Dim d As New Dictionary, p As Pet, q As Pet
Set p = New Pet
p.Title = "Rex"
d.Add "rex", p
Set d("tom") = New Pet
d("tom").Title = "Tom"
Debug.Print d("rex").Title & " " & d("tom").Title
Set q = d("rex")
Debug.Print q Is p
Set d("rex") = d("tom")
Debug.Print d("rex").Title & " " & d.Count
Debug.Print IsObject(d("rex"))
Dim v
For Each v In d.Items
    Debug.Print TypeName(v)
Next
