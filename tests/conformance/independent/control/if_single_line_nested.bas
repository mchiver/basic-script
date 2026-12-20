Dim a, b
a = True : b = False
If a Then If b Then Debug.Print "both" Else Debug.Print "a only"
a = False
If a Then If b Then Debug.Print "both" Else Debug.Print "a only"
Debug.Print "done"
