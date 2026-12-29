' Customer.bas: a form that holds the control of AddressBox.bas twice.
' Each has street, postcode and town boxes of its own, and they do not clash.
Option Explicit

Page Customer
    Title = "Customer"

    TextBox txtName
        Label = "Name"
    End TextBox

    Panel pnlHome
        Caption = "Home"
        Border = True
        AddressBox addrHome
        End AddressBox
    End Panel

    Panel pnlDelivery
        Caption = "Delivery"
        Border = True
        CheckBox chkSame
            Caption = "The same as home"
        End CheckBox
        AddressBox addrDelivery
        End AddressBox
    End Panel

    Alert altSummary
        Text = "Fill in both addresses."
        Style = "info"
    End Alert

    ' The control's own event, heard like any control's: name_Event.
    Sub addrHome_Changed()
        If chkSame.Value = True Then addrDelivery.CopyFrom addrHome
        Summarise
    End Sub

    Sub addrDelivery_Changed()
        Summarise
    End Sub

    Sub chkSame_Change()
        addrDelivery.Enabled = Not (chkSame.Value = True)
        If chkSame.Value = True Then addrDelivery.CopyFrom addrHome
        Summarise
    End Sub

    Private Sub Summarise()
        If addrHome.IsComplete And addrDelivery.IsComplete Then
            altSummary.Text = "Lives at " & addrHome.Address & ". Deliver to " & addrDelivery.Address & "."
            altSummary.Style = "success"
        Else
            altSummary.Text = "Fill in both addresses."
            altSummary.Style = "info"
        End If
    End Sub
End Page

Sub Main()
    Dim form As New Customer
    form.Show
End Sub
