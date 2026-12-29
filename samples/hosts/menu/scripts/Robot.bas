' Robot.bas: a robot on a grid. The application makes one and drives it from outside.
Option Explicit

Class Robot
    Public Name As String
    Public X As Long
    Public Y As Long
    Public Stride As Long               ' how far one step goes; the application sets it

    Private heading As Long             ' 0 north, 1 east, 2 south, 3 west

    Public Sub New(ByVal name As String)
        Me.Name = name
        Stride = 1
    End Sub

    ' A property the application reads: words for the number kept inside.
    Public Property Get Facing() As String
        Facing = Choose(heading + 1, "north", "east", "south", "west")
    End Property

    ' Automatable: these are the Subs meant to be called from outside the script,
    ' as steps of automation. An application lists them and offers them.
    Automatable Sub Forward()
        Select Case heading
            Case 0: Y = Y + Stride
            Case 1: X = X + Stride
            Case 2: Y = Y - Stride
            Case 3: X = X - Stride
        End Select
    End Sub

    Automatable Sub TurnRight()
        heading = (heading + 1) Mod 4
    End Sub

    Automatable Sub TurnLeft()
        heading = (heading + 3) Mod 4
    End Sub

    ' Private and Automatable: reached by automation and by this class, and by no other code.
    Private Automatable Sub Home()
        Debug.Print Name & " goes home"
        X = 0
        Y = 0
        heading = 0
    End Sub

    ' Public, and not Automatable: other code may call it, and it is not on the menu.
    Public Function Distance() As Long
        Distance = Abs(X) + Abs(Y)
    End Function

    ' Private, and not Automatable: nobody outside the class reaches it.
    Private Sub Recalibrate()
        heading = 0
    End Sub
End Class
