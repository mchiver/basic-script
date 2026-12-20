Function NoValue()
End Function
Function NoInt() As Integer
End Function
Function NoStr() As String
End Function
Function NoBool() As Boolean
End Function
Debug.Print IsEmpty(NoValue())
Debug.Print NoInt()
Debug.Print "[" & NoStr() & "]"
Debug.Print NoBool()
