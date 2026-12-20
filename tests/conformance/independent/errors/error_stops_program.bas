Sub Fail()
  Dim a(1)
  a(5) = 1
End Sub
Debug.Print "a";
Debug.Print "b"
Fail
Debug.Print "c"
Fail
