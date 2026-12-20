Dim s As String
s = 5 : Debug.Print s & "|"; Len(s)
s = 1.5 : Debug.Print s
s = True : Debug.Print s
s = -0.5 : Debug.Print s
s = 1E+20 : Debug.Print s
s = DateSerial(2026, 12, 14) : Debug.Print s
s = Empty : Debug.Print "[" & s & "]"
s = 12
Debug.Print s + 1
Debug.Print s & 1
Debug.Print s + "1"
