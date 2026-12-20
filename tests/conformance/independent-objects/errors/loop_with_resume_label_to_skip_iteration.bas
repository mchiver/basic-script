Sub Work()
    Dim items, i As Long, total As Long
    items = Array("4", "x", "6", "", "10")
    On Error GoTo Bad
    For i = 0 To UBound(items)
        total = total + CLng(items(i))
        Debug.Print "added " & items(i)
NextItem:
    Next
    Debug.Print "total " & total
    Exit Sub
Bad:
    Debug.Print "bad item [" & items(i) & "]"
    Resume NextItem
End Sub
Work
