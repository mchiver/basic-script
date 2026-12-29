' Rules.bas: the game itself. It knows the nine squares, who has won, and what
' the program answers. It knows nothing of the form.
Option Explicit

Class Game
    Private squares(1 To 9) As String       ' "X", "O" or "" for each square

    Public Sub Clear()
        Erase squares
    End Sub

    Public Function At(ByVal square As Long) As String
        At = squares(square)
    End Function

    ' Puts a mark on a square. False if the square is taken.
    Public Function Play(ByVal square As Long, ByVal mark As String) As Boolean
        If squares(square) <> "" Then Exit Function
        squares(square) = mark
        Play = True
    End Function

    ' The eight lines of three: rows, columns and the two diagonals.
    Private Function Lines()
        Lines = Array(Array(1, 2, 3), Array(4, 5, 6), Array(7, 8, 9), _
                      Array(1, 4, 7), Array(2, 5, 8), Array(3, 6, 9), _
                      Array(1, 5, 9), Array(3, 5, 7))
    End Function

    ' "X" or "O" when one has three in a line, "draw" when the board is full, "" while the game goes on.
    Public Function Winner() As String
        Dim line, square As Long
        For Each line In Lines()
            If squares(line(0)) <> "" And squares(line(0)) = squares(line(1)) And squares(line(1)) = squares(line(2)) Then
                Winner = squares(line(0))
                Exit Function
            End If
        Next
        For square = 1 To 9
            If squares(square) = "" Then Exit Function
        Next
        Winner = "draw"
    End Function

    ' The square that completes a line of two for a mark, or 0.
    Private Function Completing(ByVal mark As String) As Long
        Dim line, i As Long, own As Long, free As Long
        For Each line In Lines()
            own = 0
            free = 0
            For i = 0 To 2
                If squares(line(i)) = mark Then own = own + 1
                If squares(line(i)) = "" Then free = line(i)
            Next
            If own = 2 And free > 0 Then
                Completing = free
                Exit Function
            End If
        Next
    End Function

    ' What the program plays: win if it can, else stop the other from winning,
    ' else the middle, a corner, or whatever is left.
    Public Function Reply(ByVal mark As String, ByVal other As String) As Long
        Dim square
        Reply = Completing(mark)
        If Reply = 0 Then Reply = Completing(other)
        If Reply > 0 Then Exit Function
        For Each square In Array(5, 1, 3, 7, 9, 2, 4, 6, 8)
            If squares(square) = "" Then
                Reply = square
                Exit Function
            End If
        Next
    End Function
End Class
