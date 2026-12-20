Dim d
d = DateSerial(2026, 12, 14) + TimeSerial(15, 30, 45)
Debug.Print d
Debug.Print Year(d); Month(d); Day(d); Hour(d); Minute(d); Second(d)
Debug.Print Weekday(d)
d = DateSerial(2026, 3, 5) + TimeSerial(9, 5, 0)
Debug.Print d
d = DateSerial(2026, 3, 5) + TimeSerial(0, 0, 1)
Debug.Print d
Debug.Print Int(CDbl(d)) = CDbl(DateSerial(2026, 3, 5))
