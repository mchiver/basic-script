Dim d
d = DateSerial(2026, 12, 14)
Debug.Print d
Debug.Print Year(d); "-"; Month(d); "-"; Day(d)
Debug.Print Weekday(d)
Debug.Print Hour(d); Minute(d); Second(d)
Debug.Print CDbl(d)
Debug.Print DateSerial(2026, 1, 5)
Debug.Print DateSerial(1899, 12, 31); " "; CDbl(DateSerial(1899, 12, 31))
Debug.Print CDbl(DateSerial(1900, 1, 1)); CDbl(DateSerial(2000, 1, 1))
Debug.Print Weekday(DateSerial(2000, 1, 1)); Weekday(DateSerial(2024, 2, 29)); Weekday(DateSerial(2026, 12, 13))
