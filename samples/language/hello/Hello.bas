' Hello.bas: a first program. It greets, counts in two ways, and prints a small table.
Option Explicit             ' every name must be declared before it is used

Const Largest = 4           ' a name for a value that never changes

' A Function gives back what is assigned to its own name.
Function Greeting(ByVal who As String) As String
    If who = "" Then
        Greeting = "Hello!"
    Else
        Greeting = "Hello, " & who & "!"
    End If
End Function

' A Sub does something and gives nothing back.
Sub CountUp()
    Dim i As Long, line As String
    For i = 1 To Largest
        line = line & " " & i
    Next
    Debug.Print "Counting up:  " & line
End Sub

Sub CountDown()
    Dim n As Long, line As String
    n = Largest
    Do While n > 0
        line = line & " " & n
        n = n - 1
    Loop
    Debug.Print "Counting down:" & line
End Sub

' The times table up to Largest, each number in a column four characters wide.
Sub Table()
    Dim row As Long, column As Long, line As String
    For row = 1 To Largest
        line = ""
        For column = 1 To Largest
            line = line & Right("    " & row * column, 4)
        Next
        Debug.Print line
    Next
End Sub

' A program starts here: whoever runs it calls Main.
Sub Main()
    Debug.Print Greeting("world")
    Debug.Print Greeting("")
    CountUp
    CountDown
    Table
End Sub
