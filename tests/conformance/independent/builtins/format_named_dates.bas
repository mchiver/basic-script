Dim d
d = DateSerial(2026, 3, 5) + TimeSerial(15, 4, 9)
Debug.Print Format(d, "Short Date")
Debug.Print Format(d, "Short Time")
Debug.Print Format(d, "Long Time")
Debug.Print Format(DateSerial(2026, 12, 14), "Short Date")
Debug.Print Format(TimeSerial(9, 5, 0), "Short Time")
Debug.Print Format(TimeSerial(9, 5, 0), "Long Time")
