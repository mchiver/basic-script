' Settings.bas: a form with a button that opens a dialog of options, in front
' of it, and waits until the dialog is closed with OK or Cancel.
Option Explicit

Page Settings
    Title = "Settings"

    Alert altNow
        Text = ""
        Style = "info"
    End Alert

    Button btnOptions
        Caption = "Options..."
    End Button

    Private chosen As New Choices           ' in Options.bas

    Sub Page_Load()
        altNow.Text = chosen.Summary()
    End Sub

    Sub btnOptions_Click()
        Dim dialog As New OptionsDialog
        dialog.Fill chosen

        ' vbModal: the dialog is shown in front, this form cannot be used meanwhile,
        ' and the statement after Show runs when the dialog has closed.
        dialog.Show vbModal

        ' The dialog is closed, and its object is still there to be asked.
        If dialog.Accepted Then
            dialog.Store chosen
            altNow.Text = chosen.Summary()
            Debug.Print "Changed: " & chosen.Summary()
        Else
            Debug.Print "Left as it was."
        End If
    End Sub
End Page

Sub Main()
    Dim form As New Settings
    form.Show
End Sub
