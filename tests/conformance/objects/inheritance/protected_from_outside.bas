Class Base
    Protected count As Long
End Class
Class Derived
    Inherits Base
End Class

Dim d As New Derived
d.count = 5
