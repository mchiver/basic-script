Dim c As New Collection, i As Long
With c
    .Add "a"
    .Add "b"
    .Add "c"
    Debug.Print .Count
    Debug.Print .Item(2)
End With
Do While c.Count > 0
    Debug.Print c(1);
    c.Remove 1
Loop
Debug.Print
Debug.Print c.Count
