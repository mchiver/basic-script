Dim d
d = DateSerial(2026, 12, 14)
Debug.Print Weekday(d); Weekday(d, vbSunday); Weekday(d, vbMonday); Weekday(d, vbTuesday)
Debug.Print Weekday(d + 6); Weekday(d + 6, vbMonday)
Debug.Print vbSunday; vbMonday; vbTuesday; vbWednesday; vbThursday; vbFriday; vbSaturday
