Interface IShape
    Function Area() As Double
End Interface
Dim s As IShape
Debug.Print "never printed"
Set s = New IShape
