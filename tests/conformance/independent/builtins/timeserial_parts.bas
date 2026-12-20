Dim t
t = TimeSerial(15, 30, 45)
Debug.Print t
Debug.Print Hour(t); ":"; Minute(t); ":"; Second(t)
Debug.Print TimeSerial(0, 5, 0)
Debug.Print TimeSerial(12, 0, 0)
Debug.Print TimeSerial(23, 59, 59)
Debug.Print TimeSerial(9, 7, 3)
Debug.Print TimeSerial(0, 0, 0)
Debug.Print CDbl(TimeSerial(6, 0, 0)); " "; CDbl(TimeSerial(18, 0, 0))
Debug.Print TimeSerial(1, 90, 0)
Debug.Print TypeName(t)
