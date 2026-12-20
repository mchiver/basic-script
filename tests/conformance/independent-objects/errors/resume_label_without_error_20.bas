Sub Work()
    Debug.Print "in work"
    Resume Target
Target:
    Debug.Print "not reached"
End Sub
Work
