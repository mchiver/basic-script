' Explorer.bas: a tree of a small library on the left, and on the right what is
' known of the book that is chosen, on two tabs.
Option Explicit

Page Explorer
    Title = "Library"

    ' A SplitPane holds two controls, with a divider between them that a person can move.
    SplitPane splMain
        Direction = "Horizontal"
        Position = "40%"                    ' the size of the first pane
        Height = 320

        Tree treBooks
        End Tree

        ' Tabs holds Tab sheets, one behind the other.
        Tabs tabsBook
            Tab tabAbout
                Caption = "About"
                Label lblTitle
                    Caption = "Choose a book."
                    Style = "heading"
                End Label
                Label lblAuthor
                    Caption = ""
                End Label
                Label lblYear
                    Caption = ""
                End Label
            End Tab
            Tab tabNotes
                Caption = "Notes"
                TextBox txtNotes
                    Label = "Your notes on this book"
                    Multiline = True
                    Rows = 6
                    Enabled = False
                End TextBox
            End Tab
        End Tabs
    End SplitPane

    Private years As New Dictionary         ' the year of each book, by its path in the tree
    Private notes As New Dictionary         ' what was typed about each book
    Private current As String               ' the path of the book that is shown

    Sub Page_Load()
        Add "Novels/Jane Austen/Emma", 1815
        Add "Novels/Jane Austen/Persuasion", 1817
        Add "Novels/Herman Melville/Moby-Dick", 1851
        Add "Poems/Emily Dickinson/Poems", 1890
        Add "Plays/Anton Chekhov/Three Sisters", 1901
        ' Items is a list of paths: the parts of a path are the branches.
        treBooks.Items = years.Keys
        treBooks.Expand "Novels/Jane Austen"
    End Sub

    Private Sub Add(ByVal path As String, ByVal year As Long)
        years(path) = year
    End Sub

    ' Raised when a person clicks an item. A branch is an author or a kind, not a book.
    Sub treBooks_ItemSelected(path As String)
        Dim parts
        If treBooks.IsBranch(path) Then Exit Sub
        Keep
        current = path
        parts = Split(path, "/")
        lblTitle.Caption = parts(2)
        lblAuthor.Caption = "by " & parts(1) & " (" & LCase(parts(0)) & ")"
        lblYear.Caption = "First published in " & years(path)
        txtNotes.Enabled = True
        txtNotes.Text = notes(path)
        ' A dot on the caption of the tab says that there are notes behind it.
        tabNotes.Marked = notes(path) <> ""
    End Sub

    ' A double click, or Enter, on a book goes straight to its notes.
    Sub treBooks_ItemOpened(path As String)
        tabsBook.Current = "tabNotes"
        txtNotes.SetFocus
    End Sub

    Sub txtNotes_Change()
        Keep
        tabNotes.Marked = txtNotes.Text <> ""
    End Sub

    ' Puts what is in the box away under the book it belongs to.
    Private Sub Keep()
        If current <> "" Then notes(current) = txtNotes.Text
    End Sub
End Page

Sub Main()
    Dim form As New Explorer
    form.Show
End Sub
