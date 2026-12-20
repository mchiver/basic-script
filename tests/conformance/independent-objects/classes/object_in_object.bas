Class Address
    Public City As String
End Class
Class Person
    Public Title As String
    Public Home As Address
    Public Friend1 As Person
End Class
Dim a As Person, b As Person
Set a = New Person
Set b = New Person
a.Title = "Ann"
b.Title = "Bob"
Set a.Home = New Address
a.Home.City = "Oslo"
Set a.Friend1 = b
Set b.Friend1 = a
Set b.Home = a.Home
Debug.Print a.Friend1.Title
Debug.Print a.Friend1.Friend1.Title
Debug.Print b.Home.City
b.Home.City = "Rome"
Debug.Print a.Friend1.Friend1.Home.City
Debug.Print b.Friend1.Friend1 Is b
