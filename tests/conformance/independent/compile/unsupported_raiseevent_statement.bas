Debug.Print "never printed"
Sub Notify()
  RaiseEvent Changed
End Sub
Debug.Print "never printed either"
