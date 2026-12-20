Function Describe(Optional a, Optional b = 1, Optional c)
  Describe = IsMissing(a) & "," & IsMissing(b) & "," & IsMissing(c)
End Function
Debug.Print Describe()
Debug.Print Describe(1)
Debug.Print Describe(, 2)
Debug.Print Describe(, , 3)
Debug.Print Describe(Empty, , Null)
