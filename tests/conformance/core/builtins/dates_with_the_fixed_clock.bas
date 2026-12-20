' The conformance clock is fixed at Monday 14 December 2026, 3:30:45 PM.
Debug.Print Now; " | "; Date; " | "; Time; " | "; Timer
Debug.Print Year(Now); Month(Now); Day(Now); Hour(Now); Minute(Now); Second(Now); Weekday(Now)
Debug.Print WeekdayName(Weekday(Date)); ", "; MonthName(Month(Date)); " "; Day(Date)
Debug.Print DateDiff("d", Date, #12/25/2026#); "days to Christmas;"; DateDiff("d", #1/1/2026#, Date) + 1; "th day of the year"
Debug.Print DateAdd("m", 1, Date); " "; DateAdd("d", 20, Date); " "; DateAdd("yyyy", -1, Date); " "; DateAdd("h", 9, Now)
Debug.Print DateSerial(Year(Date), Month(Date) + 1, 0); " is the last day of the month"
Debug.Print DateSerial(Year(Date), 1, 1); " "; DateSerial(2026, 12, 14) = Date; " "; TimeSerial(15, 30, 45) = Time
Debug.Print Date - Weekday(Date, vbMonday) + 1; " is the Monday of this week"
Debug.Print Format(Now, "yyyy-mm-dd hh:nn:ss"); " "; Format(Date, "dddd d mmmm yyyy"); " "; Format(Time, "h:nn AM/PM")
Debug.Print DatePart("q", Date); DatePart("y", Date); DatePart("ww", Date); DatePart("w", Date)
Debug.Print Int(Now) = Date; Now - Int(Now) = Time; Date + Time = Now; TypeName(Now - Date)
Dim birthday, age
birthday = #7/20/1969#
age = Year(Date) - Year(birthday)
If DateSerial(Year(Date), Month(birthday), Day(birthday)) > Date Then age = age - 1
Debug.Print age; DateDiff("yyyy", birthday, Date); DateDiff("m", birthday, Date)
Debug.Print CDbl(Date); CDbl(Time) > 0.64; CLng(Timer) = Hour(Now) * 3600 + Minute(Now) * 60 + Second(Now)
