' AddressBox.bas: a control of one's own. A Control block is written like a form,
' and becomes a type that forms can hold, as often as they like.
Option Explicit

Control AddressBox
    TextBox txtStreet
        Label = "Street"
    End TextBox

    Row rowTown
        Column colCode
            Width = 4
            TextBox txtCode
                Label = "Postcode"
            End TextBox
        End Column
        Column colTown
            Width = 8
            TextBox txtTown
                Label = "Town"
            End TextBox
        End Column
    End Row

    ' What the control tells the form that holds it.
    Public Event Changed()

    ' What is inside belongs to the control: a form reaches it only through
    ' what the control makes public, such as this property.
    Public Property Get Address() As String
        Address = Trim(txtStreet.Text)
        If Trim(txtCode.Text & txtTown.Text) <> "" Then Address = Address & ", " & Trim(txtCode.Text & " " & txtTown.Text)
    End Property

    Public Property Get IsComplete() As Boolean
        IsComplete = txtStreet.Text <> "" And txtCode.Text <> "" And txtTown.Text <> ""
    End Property

    Public Sub CopyFrom(ByVal other As AddressBox)
        txtStreet.Text = other.Street
        txtCode.Text = other.Code
        txtTown.Text = other.Town
        RaiseEvent Changed
    End Sub

    Public Property Get Street() As String
        Street = txtStreet.Text
    End Property

    Public Property Get Code() As String
        Code = txtCode.Text
    End Property

    Public Property Get Town() As String
        Town = txtTown.Text
    End Property

    ' Whatever is typed in any of the three boxes is one event to the outside.
    Sub txtStreet_Change()
        RaiseEvent Changed
    End Sub

    Sub txtCode_Change()
        RaiseEvent Changed
    End Sub

    Sub txtTown_Change()
        RaiseEvent Changed
    End Sub
End Control
