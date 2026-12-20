Class Person
    Private mAge As Long
    Public Property Get Age() As Long
        Age = mAge
    End Property
    Public Property Let Age(ByVal value As Long)
        If value < 0 Then value = 0
        mAge = value
    End Property
End Class
Dim p As Person
Set p = New Person
Debug.Print p.Age
p.Age = 30
Debug.Print p.Age
p.Age = -5
Debug.Print p.Age
p.Age = p.Age + 41
Debug.Print p.Age
