On Error Resume Next
Dim zero, missing As Object, i, x
If 1 / zero > 0 Then
    Debug.Print "If: Then part"
Else
    Debug.Print "If: Else part"
End If
Select Case 1 / zero
    Case 1
        Debug.Print "Select: first Case"
    Case Else
        Debug.Print "Select: Case Else"
End Select
Do While missing.Ready
    Debug.Print "Do While: body"
    Exit Do
Loop
For i = 1 To missing.Count
    Debug.Print "For: body"
Next
For Each x In missing
    Debug.Print "For Each: body"
Next
With missing.Child
    Debug.Print "With: body"
End With
If 1 / zero > 0 Then Debug.Print "single-line If: Then part" Else Debug.Print "single-line If: Else part"
Debug.Print "end, Err " & Err.Number
