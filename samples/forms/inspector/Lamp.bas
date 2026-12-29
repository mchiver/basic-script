' Lamp.bas: the object the form looks at. It knows nothing of forms.
Option Explicit

Class Lamp
    ' Public variables are properties anyone may read and set.
    Public Name As String
    Public IsOn As Boolean

    Private mBrightness As Long             ' kept between 0 and 100 by the property below

    Public Sub New(ByVal name As String, ByVal brightness As Long)
        Me.Name = name
        mBrightness = brightness
    End Sub

    Public Property Get Brightness() As Long
        Brightness = mBrightness
    End Property

    ' A property that checks what it is given. The error is shown under the line in the list.
    Public Property Let Brightness(ByVal value As Long)
        If value < 0 Or value > 100 Then Err.Raise 5, "Lamp", "Brightness is between 0 and 100"
        mBrightness = value
    End Property

    ' A property that is read and never set: it has no Property Let.
    Public Property Get Watts() As Double
        If IsOn Then Watts = mBrightness * 9 / 100
    End Property

    ' Automatable says that a Sub is meant to be called from outside the program:
    ' by a person through a list such as the PropertyGrid's, by a host, by an agent.
    Automatable Sub Toggle()
        IsOn = Not IsOn
    End Sub

    Automatable Sub Brighter()
        If mBrightness <= 90 Then mBrightness = mBrightness + 10 Else mBrightness = 100
    End Sub

    Automatable Sub Dimmer()
        If mBrightness >= 10 Then mBrightness = mBrightness - 10 Else mBrightness = 0
    End Sub

    ' Public, and not offered in the list: nobody is meant to press it by hand.
    Sub Overload()
        Err.Raise 5, "Lamp", "The bulb has blown"
    End Sub
End Class
