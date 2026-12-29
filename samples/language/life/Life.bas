' Life.bas: Conway's game of Life. A cell lives on with two or three living neighbours,
' and an empty place with exactly three comes to life. A glider crosses the board.
Option Explicit

Const Rows = 6
Const Columns = 10

' An array of two dimensions, with bounds that are constants.
Dim board(1 To Rows, 1 To Columns) As Boolean

' The board has no edge: what leaves on one side comes back on the other. Mod does that.
Function Wrapped(ByVal index As Long, ByVal size As Long) As Long
    Wrapped = (index - 1 + size) Mod size + 1
End Function

Function Neighbours(ByVal row As Long, ByVal column As Long) As Long
    Dim r As Long, c As Long
    For r = row - 1 To row + 1
        For c = column - 1 To column + 1
            If r <> row Or c <> column Then
                If board(Wrapped(r, Rows), Wrapped(c, Columns)) Then Neighbours = Neighbours + 1
            End If
        Next
    Next
End Function

' The next generation is worked out into a second array, since every cell
' must be judged by the board as it was.
Sub Advance()
    Dim nextBoard(1 To Rows, 1 To Columns) As Boolean
    Dim r As Long, c As Long, n As Long
    For r = 1 To Rows
        For c = 1 To Columns
            n = Neighbours(r, c)
            If board(r, c) Then
                nextBoard(r, c) = (n = 2 Or n = 3)
            Else
                nextBoard(r, c) = (n = 3)
            End If
        Next
    Next
    For r = 1 To Rows
        For c = 1 To Columns
            board(r, c) = nextBoard(r, c)
        Next
    Next
End Sub

Sub Show(ByVal title As String)
    Dim r As Long, c As Long, line As String, alive As Long
    Debug.Print title
    For r = 1 To Rows
        line = ""
        For c = 1 To Columns
            If board(r, c) Then
                line = line & "#"
                alive = alive + 1
            Else
                line = line & "."
            End If
        Next
        Debug.Print line
    Next
    Debug.Print alive & " alive"
End Sub

Sub Main()
    Dim generation As Long

    ' A glider: five cells that move one place down and to the right every four generations.
    board(1, 2) = True
    board(2, 3) = True
    board(3, 1) = True
    board(3, 2) = True
    board(3, 3) = True

    Show "Generation 0"
    For generation = 1 To 8
        Advance
        If generation Mod 4 = 0 Then Show "Generation " & generation
    Next
End Sub
