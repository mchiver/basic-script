' TicTacToe.bas: the game against the program. The nine squares are not written
' in the form: a loop makes them when the form opens.
Option Explicit

' A control made while the program runs has no name in the text, so no procedure
' "name_Click" can be written for it. An object with a WithEvents variable hears
' it instead: one Square for each button, all with the same few lines.
Class Square
    Private WithEvents button As Object
    Private form As Object
    Private number As Long

    Public Sub New(ByVal owner As Object, ByVal control As Object, ByVal index As Long)
        Set form = owner
        Set button = control
        number = index
    End Sub

    ' Named after the variable and the event, as on a form.
    Private Sub button_Click()
        form.Chosen number
    End Sub

    Public Sub Show(ByVal mark As String)
        button.Caption = IIf(mark = "", "·", mark)
        button.Style = Switch(mark = "X", "primary", mark = "O", "danger", True, "secondary")
    End Sub
End Class

Page TicTacToe
    Title = "Tic-tac-toe"

    Label lblSay
        Caption = "You are X. Choose a square."
        Style = "heading"
    End Label

    Layout layBoard
        Columns = "*, *, *"
    End Layout

    Button btnAgain
        Caption = "New game"
        Style = "secondary"
    End Button

    Private game As New Game                ' the rules, in Rules.bas
    Private squares As New Collection       ' the nine Square objects, in order

    Sub Page_Load()
        Dim i As Long, made As Object
        For i = 1 To 9
            ' Add gives the new control back. The Layout puts each in its next cell.
            Set made = layBoard.Add("Button", "btnSquare" & i)
            squares.Add New Square(Me, made, i)
        Next
        Draw
    End Sub

    ' Called by a Square when its button is clicked.
    Public Sub Chosen(ByVal square As Long)
        If game.Winner() <> "" Then Exit Sub
        If Not game.Play(square, "X") Then Exit Sub
        If game.Winner() = "" Then game.Play game.Reply("O", "X"), "O"
        Draw
    End Sub

    Sub btnAgain_Click()
        game.Clear
        Draw
    End Sub

    Private Sub Draw()
        Dim i As Long, square As Square
        For i = 1 To 9
            Set square = squares(i)
            square.Show game.At(i)
        Next
        Select Case game.Winner()
            Case "X":       lblSay.Caption = "You win."
            Case "O":       lblSay.Caption = "The program wins."
            Case "draw":    lblSay.Caption = "A draw."
            Case Else:      lblSay.Caption = "You are X. Choose a square."
        End Select
        If game.Winner() <> "" Then Debug.Print lblSay.Caption
    End Sub
End Page

Sub Main()
    Dim form As New TicTacToe
    form.Show
End Sub
