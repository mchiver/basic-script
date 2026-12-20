Sub NoArgs()
  Debug.Print "no args"
End Sub
Sub OneArg(a)
  Debug.Print "one "; a
End Sub
Sub TwoArgs(a, b)
  Debug.Print "two "; a; b
End Sub
NoArgs
Call NoArgs
Call NoArgs()
OneArg 1
OneArg -1
OneArg (1 + 2) * 3
Call OneArg(4)
TwoArgs 1, 2
Call TwoArgs(3, 4)
TwoArgs (1), (2)
