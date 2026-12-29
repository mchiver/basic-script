' The greeter's words. Main.bas calls Greeting as if it were its own.
' No other plugin sees this function: each plugin is a program by itself.
Option Explicit

Function Greeting(ByVal who As String) As String
    ' Not always the same words: which, depends on the length of the name.
    Greeting = Choose(Len(who) Mod 3 + 1, "Welcome, ", "Hello, ", "Good to see you, ") & who & "."
End Function
