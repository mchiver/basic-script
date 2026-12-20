Option Explicit
Debug.Print "never printed"
Sub NeverCalled()
  Dim ok
  ok = 1
  typo = ok + 1
End Sub
