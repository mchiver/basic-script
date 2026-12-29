' Good.bas: a script that does what it should.
Option Explicit

Sub Main()
    Dim i As Long, sum As Long
    For i = 1 To 100
        sum = sum + i
    Next
    Debug.Print "1 to 100 add up to " & sum
End Sub
