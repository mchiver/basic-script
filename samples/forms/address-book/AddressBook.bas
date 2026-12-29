' AddressBook.bas: a larger program with forms. People in a table that can be
' searched and sorted, and a second form to add or change one.
'
' Three files: People.bas keeps the people, PersonDialog.bas changes one,
' and this one shows them.
Option Explicit

Page AddressBook
    Title = "Address book"

    Row rowTop
        Column colSearch
            Width = 6
            TextBox txtSearch
                Label = "Search"
                Placeholder = "a name or a town"
            End TextBox
        End Column
        Column colNew
            Width = 2
            Button btnNew
                Caption = "New..."
            End Button
        End Column
        Column colChange
            Width = 2
            Button btnChange
                Caption = "Change..."
                Style = "secondary"
            End Button
        End Column
        Column colRemove
            Width = 2
            Button btnRemove
                Caption = "Remove"
                Style = "danger"
            End Button
        End Column
    End Row

    ' The table shows the people and changes nothing itself: Locked lets a person
    ' look, select, copy and sort. A click on a heading sorts by that column.
    Table tblPeople
        Locked = True
        VisibleRows = 8

        TableColumn colName
            Caption = "Name"
        End TableColumn
        TableColumn colTown
            Caption = "Town"
        End TableColumn
        TableColumn colPhone
            Caption = "Phone"
        End TableColumn
        TableColumn colBorn
            Caption = "Born"
            Kind = "Date"
            NumberFormat = "d mmm yyyy"
        End TableColumn
        TableColumn colFriend
            Caption = "Friend"
            Kind = "Check"
        End TableColumn
    End Table

    Label lblCount
        Caption = ""
    End Label

    Private people As New People            ' everybody
    Private shown As Collection             ' those in the table now, in the order of its rows

    Sub Page_Load()
        Refill
        tblPeople.SortBy "colName", False
    End Sub

    ' Fills the table with the people the search finds.
    Private Sub Refill()
        Dim item, who As Person
        Set shown = people.Found(txtSearch.Text)
        tblPeople.Clear
        For Each item In shown
            Set who = item
            tblPeople.AddRow who.Name, who.Town, who.Phone, who.Born, who.IsFriend
        Next
        lblCount.Caption = shown.Count & " of " & people.Count & " people"
        btnChange.Enabled = shown.Count > 0
        btnRemove.Enabled = shown.Count > 0
    End Sub

    ' The person of the current row. Sorting changes what is seen and not the
    ' row numbers, so a row number is still the place in "shown".
    Private Function Current() As Person
        If tblPeople.CurrentRow >= 1 And tblPeople.CurrentRow <= shown.Count Then
            Set Current = shown(tblPeople.CurrentRow)
        End If
    End Function

    ' Raised with every letter typed.
    Sub txtSearch_Change()
        Refill
    End Sub

    Sub btnNew_Click()
        Dim who As New Person, dialog As New PersonDialog
        If dialog.Ask(who, "New person") Then
            people.Add who
            txtSearch.Text = ""
            Refill
            Debug.Print "Added " & who.Name
        End If
    End Sub

    Sub btnChange_Click()
        Dim who As Person, dialog As New PersonDialog
        Set who = Current()
        If who Is Nothing Then Exit Sub
        If dialog.Ask(who, "Change " & who.Name) Then
            Refill
            Debug.Print "Changed " & who.Name
        End If
    End Sub

    ' A double click on a row is the same as Change.
    Sub tblPeople_DblClick()
        btnChange_Click
    End Sub

    Sub btnRemove_Click()
        Dim who As Person
        Set who = Current()
        If who Is Nothing Then Exit Sub
        people.Remove who
        Refill
        Debug.Print "Removed " & who.Name
    End Sub
End Page

Sub Main()
    Dim form As New AddressBook
    form.Show
End Sub
