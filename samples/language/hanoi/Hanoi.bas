' Hanoi.bas: the Towers of Hanoi, and what procedures can do with their parameters.
Option Explicit

Dim moves As Long               ' a variable of the module: every procedure of this file sees it

' Moves a tower of discs from one peg to another. A procedure may call itself:
' to move n discs, move n - 1 out of the way, move the largest, and move the n - 1 back onto it.
' Optional parameters may be left out of a call, and then have the values written here.
Sub Move(ByVal discs As Long, Optional ByVal from As String = "A", Optional ByVal onto As String = "C", Optional ByVal spare As String = "B", Optional ByVal show As Boolean = True)
    If discs = 0 Then Exit Sub
    Move discs - 1, from, spare, onto, show
    moves = moves + 1
    If show Then Debug.Print "  " & moves & ". disc " & discs & " from " & from & " to " & onto
    Move discs - 1, spare, onto, from, show
End Sub

' A Function may call itself too. This one counts without moving anything.
Function MovesFor(ByVal discs As Long) As Long
    If discs = 0 Then
        MovesFor = 0
    Else
        MovesFor = 2 * MovesFor(discs - 1) + 1
    End If
End Function

' ByRef: the procedure works on the caller's own variables, and so can give back two answers.
' ByVal: it gets a copy, and what it does to it stays here.
Sub Largest(ByVal budget As Long, ByRef discs As Long, ByRef needed As Long)
    discs = 0
    Do While MovesFor(discs + 1) <= budget
        discs = discs + 1
    Loop
    needed = MovesFor(discs)
    budget = 0                  ' the caller's value is untouched
End Sub

' ParamArray: any number of arguments, collected into an array.
Function Longest(ParamArray towers()) As Long
    Dim tower
    For Each tower In towers
        If MovesFor(tower) > Longest Then Longest = MovesFor(tower)
    Next
End Function

Sub Main()
    Dim discs As Long, needed As Long, budget As Long

    Debug.Print "Three discs from A to C:"
    Move 3
    Debug.Print "That took " & moves & " moves; the count says " & MovesFor(3) & "."

    ' Arguments can be given by name, in any order, and the rest left out.
    moves = 0
    Debug.Print "Two discs from B to A:"
    Move 2, onto:="A", from:="B", spare:="C"

    ' An empty place skips an optional parameter; here only the last one is given.
    moves = 0
    Move 10, , , , False
    Debug.Print "Ten discs, not shown: " & moves & " moves"

    budget = 1000
    Largest budget, discs, needed
    Debug.Print "With " & budget & " moves to spend, the largest tower has " & discs & " discs and needs " & needed & "."

    Debug.Print "The longest of towers of 2, 5 and 3 discs needs " & Longest(2, 5, 3) & " moves."
    Debug.Print "With no towers at all: " & Longest()
End Sub
