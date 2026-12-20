Class Account
    Public Balance As Long
End Class
Enum Colour
    Red = 1
    Blue = 2
End Enum

Dim account As Account, colour As Colour
Set account = New Account
account.Balance = 5
colour = Colour.Blue
Debug.Print account.Balance; colour; TypeName(account); Colour.Red
