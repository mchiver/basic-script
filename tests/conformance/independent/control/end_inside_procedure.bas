Sub Inner()
  Debug.Print "inner"
  End
  Debug.Print "not reached"
End Sub
Sub Outer()
  Inner
  Debug.Print "not reached"
End Sub
Debug.Print "start"
Outer
Debug.Print "not reached"
