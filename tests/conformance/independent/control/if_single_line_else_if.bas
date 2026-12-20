Sub Test(x, y)
  If x Then Debug.Print 1 Else If y Then Debug.Print 2 Else Debug.Print 3
End Sub
Test True, False
Test False, True
Test False, False
