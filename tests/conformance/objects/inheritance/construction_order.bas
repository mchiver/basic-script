Class Log
    Public Sub New(ByVal text As String)
        Debug.Print "field: " & text
    End Sub
End Class
Class Base
    Private first As New Log("Base")
    Public Level As Long
    Private Sub Class_Initialize()
        Debug.Print "Class_Initialize of Base, Level " & Level
        Level = 1
    End Sub
    Public Sub New(ByVal n As Long)
        Debug.Print "New of Base(" & n & "), Level " & Level
        Level = n
    End Sub
End Class
Class Derived
    Inherits Base
    Private second As New Log("Derived")
    Private Sub Class_Initialize()
        Debug.Print "Class_Initialize of Derived, Level " & Level
        Level = 2
    End Sub
    Public Sub New()
        MyBase.New Pick()
        Debug.Print "New of Derived, Level " & Level
    End Sub
    Private Function Pick() As Long
        Debug.Print "arguments of MyBase.New, Level " & Level
        Pick = 10
    End Function
End Class

Dim d As New Derived
Debug.Print "created, Level " & d.Level
