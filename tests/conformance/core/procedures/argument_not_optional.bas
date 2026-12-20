Sub Two(a, Optional b = 0)
  Debug.Print a; b
End Sub
Two 1
Two 1, 2
Debug.Print "next: the required argument is missing"
Two , 2
