Public Const Version = "1.0"
Private Const Secret = 42
Function Info()
  Info = Version & "/" & Secret
End Function
Debug.Print Info()
