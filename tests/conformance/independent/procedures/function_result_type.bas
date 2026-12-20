Function Half(n) As Integer
  Half = n / 2
End Function
Function AsText(n) As String
  AsText = n
End Function
Function IsBig(n) As Boolean
  IsBig = n \ 100
End Function
Debug.Print Half(5); Half(7); Half(6)
Debug.Print AsText(12) + AsText(34)
Debug.Print IsBig(250); IsBig(50)
