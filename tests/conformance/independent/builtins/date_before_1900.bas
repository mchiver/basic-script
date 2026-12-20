Dim d
d = DateSerial(1850, 6, 15)
Debug.Print d
Debug.Print Year(d); "/"; Month(d); "/"; Day(d)
Debug.Print CDbl(DateSerial(1899, 12, 29))
Debug.Print DateSerial(1899, 12, 29)
Debug.Print DateDiff("d", DateSerial(1850, 6, 15), DateSerial(1850, 6, 25))
