' Waits.bas: asks the application for something that takes a minute.
' The script computes nothing while it waits, and its time runs all the same.
Option Explicit

Sub Main()
    Debug.Print "Asking the archive..."
    Archive.Fetch
    Debug.Print "This line is not reached"
End Sub
