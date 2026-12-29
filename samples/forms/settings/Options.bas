' Options.bas: what a person has chosen, and the dialog that changes it.
Option Explicit

' The choices themselves, apart from any form.
Class Choices
    Public Name As String
    Public Age As Long
    Public TextSize As String
    Public Compact As Boolean
    Public Newsletter As Boolean
    Public Email As String

    Public Sub New()
        Name = "Ann"
        Age = 30
        TextSize = "Medium"
    End Sub

    Public Function Summary() As String
        Summary = Name & ", " & Age & "; " & LCase(TextSize) & " text" & IIf(Compact, ", compact", "") & "; " & IIf(Newsletter, "newsletter to " & Email, "no newsletter")
    End Function
End Class

Page OptionsDialog
    Title = "Options"

    ' Tabs holds Tab sheets. Each Tab is a container like any other.
    Tabs tabsOptions
        Tab tabYou
            Caption = "You"
            ' A Row lays its Columns side by side; Width is in twelfths of the row.
            Row rowYou
                Column colName
                    Width = 8
                    TextBox txtName
                        Label = "Name"
                        Required = True
                    End TextBox
                End Column
                Column colAge
                    Width = 4
                    NumberBox nbxAge
                        Label = "Age"
                        Min = 0
                        Max = 120
                    End NumberBox
                End Column
            End Row
        End Tab

        Tab tabLook
            Caption = "Look"
            ComboBox cboSize
                Label = "Text size"
            End ComboBox
            CheckBox chkCompact
                Caption = "Compact lists"
            End CheckBox
        End Tab

        Tab tabNews
            Caption = "News"
            ' A Panel groups controls, here in a box with a caption.
            Panel pnlNews
                Caption = "Newsletter"
                Border = True
                CheckBox chkNews
                    Caption = "Send me the newsletter"
                End CheckBox
                TextBox txtEmail
                    Label = "E-mail address"
                    Placeholder = "name@example.com"
                End TextBox
            End Panel
        End Tab
    End Tabs

    Row rowButtons
        Column colOK
            Width = 2
            Button btnOK
                Caption = "OK"
                Style = "primary"
            End Button
        End Column
        Column colCancel
            Width = 2
            Button btnCancel
                Caption = "Cancel"
                Style = "secondary"
            End Button
        End Column
    End Row

    ' What the dialog gives back: whether it was closed with OK.
    Public Accepted As Boolean

    ' Puts the choices into the controls. Called before the dialog is shown.
    Public Sub Fill(ByVal from As Choices)
        cboSize.List = Array("Small", "Medium", "Large")
        txtName.Text = from.Name
        nbxAge.Value = from.Age
        cboSize.Text = from.TextSize
        chkCompact.Value = from.Compact
        chkNews.Value = from.Newsletter
        txtEmail.Text = from.Email
        txtEmail.Enabled = from.Newsletter
    End Sub

    ' Takes the choices out of the controls. Called after OK.
    Public Sub Store(ByVal into As Choices)
        into.Name = txtName.Text
        into.Age = nbxAge.Value
        into.TextSize = cboSize.Text
        into.Compact = chkCompact.Value
        into.Newsletter = chkNews.Value
        into.Email = txtEmail.Text
    End Sub

    Sub chkNews_Change()
        txtEmail.Enabled = chkNews.Value
        ' A dot on the tab says that something is switched on behind it.
        tabNews.Marked = chkNews.Value
    End Sub

    ' A check of the script's own, beside those the properties state (Required, Min, Max).
    Sub txtEmail_Validating()
        txtEmail.Error = ""
        If chkNews.Value And InStr(txtEmail.Text, "@") = 0 Then txtEmail.Error = "An address has an @ in it."
    End Sub

    Sub btnOK_Click()
        ' Validate of a form checks every input on it, on every tab, and goes to
        ' the first that is wrong. The tab it is on is brought to the front here.
        If Not Validate() Then
            ShowTabOfError
            Exit Sub
        End If
        Accepted = True
        Me.Close
    End Sub

    Sub btnCancel_Click()
        Me.Close
    End Sub

    Private Sub ShowTabOfError()
        If txtName.Error <> "" Or nbxAge.Error <> "" Then
            tabsOptions.Current = "tabYou"
        ElseIf txtEmail.Error <> "" Then
            tabsOptions.Current = "tabNews"
        End If
    End Sub
End Page
