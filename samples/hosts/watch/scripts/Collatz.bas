' Collatz.bas: the script that is watched. Halve an even number, triple an odd one
' and add one; sooner or later it reaches 1.
Option Explicit

Function NextOf(ByVal n As Long) As Long
    If n Mod 2 = 0 Then
        NextOf = n \ 2
    Else
        NextOf = 3 * n + 1
    End If
End Function

Sub Main()
    Dim n As Long, steps As Long
    ' The breakpoint is asked for on the line above, which has nothing to run.
    n = 6
    Do While n <> 1
        n = NextOf(n)
        steps = steps + 1
    Loop
    Debug.Print "6 reaches 1 in " & steps & " steps"
End Sub
