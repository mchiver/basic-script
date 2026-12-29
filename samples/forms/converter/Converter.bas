' Converter.bas: converts a temperature while it is typed, in either direction,
' and says what is wrong with a value that cannot be.
Option Explicit

Const AbsoluteZero = -273.15        ' in Celsius: nothing is colder

Page Converter
    Title = "Temperature"

    ' A Row lays its Columns side by side.
    Row rowBoxes
        Column colCelsius
            NumberBox nbxCelsius
                Label = "Celsius"
                Decimals = 1
            End NumberBox
        End Column
        Column colFahrenheit
            NumberBox nbxFahrenheit
                Label = "Fahrenheit"
                Decimals = 1
            End NumberBox
        End Column
    End Row

    Alert altSays
        Text = "Type a temperature in either box."
        Style = "info"
    End Alert

    Button btnClear
        Caption = "Clear"
        Enabled = False
    End Button

    ' Change is raised each time the person changes the value.
    Sub nbxCelsius_Change()
        If IsEmpty(nbxCelsius.Value) Or IsNull(nbxCelsius.Value) Then Exit Sub
        nbxFahrenheit.Value = nbxCelsius.Value * 9 / 5 + 32
        Describe
    End Sub

    Sub nbxFahrenheit_Change()
        If IsEmpty(nbxFahrenheit.Value) Or IsNull(nbxFahrenheit.Value) Then Exit Sub
        nbxCelsius.Value = (nbxFahrenheit.Value - 32) * 5 / 9
        Describe
    End Sub

    ' Validating is raised when the person leaves a box they changed. A text in
    ' Error marks the box as wrong and is shown beside it; an empty one clears the mark.
    Sub nbxCelsius_Validating()
        nbxCelsius.Error = ""
        If nbxCelsius.Value < AbsoluteZero Then nbxCelsius.Error = "Nothing is colder than " & AbsoluteZero & " degrees."
    End Sub

    Sub btnClear_Click()
        nbxCelsius.Value = Empty
        nbxFahrenheit.Value = Empty
        nbxCelsius.Error = ""
        ' Reset takes what a box holds now as its starting point, so neither counts as changed.
        nbxCelsius.Reset
        nbxFahrenheit.Reset
        altSays.Text = "Type a temperature in either box."
        altSays.Style = "info"
        btnClear.Enabled = False
        nbxCelsius.SetFocus
    End Sub

    ' Says in words what the number means, and colours the box that says it.
    Private Sub Describe()
        Dim degrees As Double
        degrees = nbxCelsius.Value
        btnClear.Enabled = True
        Select Case degrees
            Case Is < AbsoluteZero
                altSays.Text = "That cannot be."
                altSays.Style = "danger"
            Case Is <= 0
                altSays.Text = "Water freezes."
                altSays.Style = "info"
            Case Is < 100
                altSays.Text = "Water is liquid."
                altSays.Style = "success"
            Case Else
                altSays.Text = "Water boils."
                altSays.Style = "warning"
        End Select
    End Sub
End Page

Sub Main()
    Dim form As New Converter
    form.Show
End Sub
