Dim d, i
d = #1/31/2026#
For i = 1 To 4
  Debug.Print DateAdd("m", i, d); " ";
Next
Debug.Print
Debug.Print DateAdd("yyyy", 4, #2/29/2024#); " "; DateAdd("yyyy", 1, #2/29/2024#); " "; DateAdd("q", -1, #5/31/2026#)
Debug.Print DateAdd("n", 90, #1/1/2026 11:00:00 PM#); " "; DateAdd("s", -1, #1/1/2026#); " "; DateAdd("ww", 2, #12/25/2026#)
Debug.Print DateDiff("d", #2/1/2024#, #3/1/2024#); DateDiff("d", #2/1/2026#, #3/1/2026#); DateDiff("m", #1/31/2026#, #3/1/2026#); DateDiff("yyyy", #12/31/2026#, #1/1/2027#)
Debug.Print DateDiff("h", #1/1/2026#, #1/2/2026#); DateDiff("n", #1/1/2026 9:00:00 AM#, #1/1/2026 5:30:00 PM#); DateDiff("s", #1/1/2026#, #1/1/2026 0:01:40#)
Debug.Print DateDiff("w", #1/1/2026#, #1/31/2026#); DateDiff("ww", #1/1/2026#, #1/31/2026#); DateDiff("q", #1/1/2026#, #10/1/2026#)
Debug.Print Weekday(#1/1/2026#); WeekdayName(Weekday(#1/1/2026#)); " "; Weekday(#1/1/2026#, vbMonday); Weekday(#7/4/2026#)
Debug.Print DateSerial(2026, 2, 29); " "; DateSerial(2026, 14, 1); " "; DateSerial(2026, 1, -1); " "; DateSerial(2025, 12, 31) + 1
Debug.Print TimeSerial(23, 59, 60); " "; TimeSerial(1, 30, 0) * 24; " "; Hour(TimeSerial(13, 0, 0)); Minute(#12:34:56#); Second(#12:34:56#)
Debug.Print DateValue("5 March 2026 10:00") + TimeValue("5 March 2026 10:00") = CDate("5 March 2026 10:00")
Debug.Print #3/1/2024# - #2/1/2024#; #3/1/2026# - #2/1/2026#; #1/1/2027# - #1/1/2026#; #1/1/2025# - #1/1/2024#
Function IsLeap(y)
  IsLeap = Day(DateSerial(y, 3, 0)) = 29
End Function
Debug.Print IsLeap(2024); IsLeap(2026); IsLeap(1900); IsLeap(2000)
Function DaysInMonth(y, m)
  DaysInMonth = Day(DateSerial(y, m + 1, 0))
End Function
For i = 1 To 12: Debug.Print DaysInMonth(2026, i);: Next
Debug.Print
