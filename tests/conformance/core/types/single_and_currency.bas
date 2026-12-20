Dim s As Single, c As Currency, total As Currency, i
s = 1 / 3: Debug.Print s
s = 2 / 3: Debug.Print s
s = 1234567.891: Debug.Print s
s = 0.000123456789: Debug.Print s
s = 100: Debug.Print s
s = s / 3: Debug.Print s; " "; s * 3
c = 1 / 3: Debug.Print c
c = 2 / 3: Debug.Print c
c = 1.00005: Debug.Print c
c = 1.00015: Debug.Print c
c = 1.00025: Debug.Print c
c = -1.00005: Debug.Print c
For i = 1 To 10: total = total + 0.1: Next
Debug.Print total; " "; total = 1
Dim dbl As Double
For i = 1 To 10: dbl = dbl + 0.1: Next
Debug.Print dbl; " "; dbl = 1
