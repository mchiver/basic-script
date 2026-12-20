Interface IA
    Function A1() As String
End Interface
Interface IB
    Function B1() As String
End Interface
Interface IAB
    Inherits IA, IB
    Property Get Both() As String
End Interface
Class Impl
    Implements IAB
    Public Function A1() As String
        A1 = "a"
    End Function
    Public Function B1() As String
        B1 = "b"
    End Function
    Public Property Get Both() As String
        Both = A1() & B1()
    End Property
End Class
Class Holder
    Public Thing As IAB
    Public Function Show1() As String
        Show1 = Thing.B1() & Thing.A1() & Thing.Both & Me.Thing.Both
    End Function
End Class
Dim h As New Holder
Set h.Thing = New Impl
Debug.Print h.Show1() & " " & h.Thing.B1()
With h.Thing
    Debug.Print .Both & .A1()
End With
Dim x As IB
Set x = h.Thing
Debug.Print x.B1() & " " & (TypeOf x Is IA) & " " & (TypeOf x Is Impl)
