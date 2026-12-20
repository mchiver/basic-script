Sub Classify(x)
  Select Case x
    Case 1
      Debug.Print x; " one"
    Case 2, 3
      Debug.Print x; " two-or-three"
    Case 4 To 6
      Debug.Print x; " four-to-six"
    Case Is >= 10
      Debug.Print x; " ten-plus"
    Case Else
      Debug.Print x; " other"
  End Select
End Sub
Dim i
For Each i In Array(1, 2, 3, 4, 6, 7, 10, 99, 0, -5)
  Classify i
Next
