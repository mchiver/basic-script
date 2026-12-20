Dim x
x = 5
If x > 0 Then Debug.Print "pos" Else Debug.Print "non-pos"
If x < 0 Then Debug.Print "neg" Else Debug.Print "non-neg"
If x = 5 Then Debug.Print "five"
If x = 6 Then Debug.Print "six"
Debug.Print "next"
If x = 5 Then x = 6
Debug.Print x
