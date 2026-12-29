' Inspector.bas: a form that shows an object of the program, lets a person change
' its properties and call its methods, and tells what was done.
Option Explicit

Page Inspector
    Title = "Inspector"

    ComboBox cboLamp
        Label = "Lamp"
    End ComboBox

    ' A PropertyGrid lists the properties of whatever its Target is, each with the
    ' editor that fits it, and under them the Subs that are declared Automatable.
    PropertyGrid prgLamp
    End PropertyGrid

    ListBox lstLog
    End ListBox

    Private lamps As New Collection

    Sub Page_Load()
        Dim item, lamp As Lamp
        lamps.Add New Lamp("Desk", 60)
        lamps.Add New Lamp("Hall", 100)
        For Each item In lamps
            Set lamp = item
            cboLamp.AddItem lamp.Name
        Next
        cboLamp.ListIndex = 0
        Choose
    End Sub

    Sub cboLamp_Change()
        Choose
    End Sub

    ' The list shows the lamp that is chosen. ListIndex counts from 0, a Collection from 1.
    Private Sub Choose()
        If cboLamp.ListIndex < 0 Then Exit Sub
        Set prgLamp.Target = lamps(cboLamp.ListIndex + 1)
    End Sub

    ' Raised when the object took a value a person typed.
    Sub prgLamp_PropertyChanged(name As String, value)
        Note name & " = " & value
    End Sub

    ' Raised when a Sub called from the list has finished without an error.
    Sub prgLamp_MethodCalled(name As String)
        Dim lamp As Lamp
        Set lamp = prgLamp.Target
        Note name & ": " & IIf(lamp.IsOn, "on", "off") & " at " & lamp.Brightness & "%, " & Format(lamp.Watts, "0.0") & " W"
    End Sub

    Private Sub Note(ByVal text As String)
        lstLog.AddItem text
        lstLog.ListIndex = lstLog.ListCount - 1
        Debug.Print text
    End Sub
End Page

Sub Main()
    Dim form As New Inspector
    form.Show
End Sub
