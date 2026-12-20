Class Animal
    Private mAge As Long
    Public Property Get Age() As Long
        Age = mAge
    End Property
    Public Property Let Age(ByVal v As Long)
        mAge = v
    End Property
End Class
Class Dog
    Inherits Animal
    Public Function HumanYears() As Long
        HumanYears = Age * 7
    End Function
    Public Sub Birthday()
        Age = Age + 1
    End Sub
End Class
Dim d As Dog
Set d = New Dog
d.Age = 3
d.Birthday
Debug.Print d.Age
Debug.Print d.HumanYears()
