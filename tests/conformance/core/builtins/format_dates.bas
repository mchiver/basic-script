Dim d
d = #3/7/2026 9:05:03 AM#
Debug.Print Format(d, "d/m/yy"); " "; Format(d, "dd/mm/yyyy"); " "; Format(d, "ddd, mmm d"); " "; Format(d, "dddd, mmmm dd, yyyy")
Debug.Print Format(d, "h:n:s"); " "; Format(d, "hh:nn:ss"); " "; Format(d, "h:nn AM/PM"); " "; Format(d, "hh:nn am/pm"); " "; Format(d, "h:nn A/P")
Debug.Print Format(d, "hh:mm"); " "; Format(d, "mm:ss"); " "; Format(d, "m/d h:mm"); " "; Format(d, "yyyymmdd\Thhnnss")
Debug.Print Format(d, "Short Date"); " | "; Format(d, "Long Date"); " | "; Format(d, "Medium Date")
Debug.Print Format(d, "Short Time"); " | "; Format(d, "Long Time"); " | "; Format(d, "Medium Time"); " | "; Format(d, "General Date")
Debug.Print Format(d, "q"); Format(d, "y"); " "; Format(d, "w"); " "; Format(d, "ww"); " "; Format(d, """Day ""d ""of ""mmmm")
Debug.Print Format(#12/31/2026 11:59:59 PM#, "yyyy-mm-dd hh:nn:ss AM/PM"); " "; Format(#1/1/2026#, "h AM/PM"); " "; Format(#1/1/2026 12:00:00 PM#, "h AM/PM")
Debug.Print Format("3/7/2026", "mmmm yyyy"); " "; Format(46000, "Short Date"); " "; Format(0.75, "hh:nn"); " "; Format(#6:00:00 PM#, "Long Time")
Debug.Print Format(d, "yy") + 1; Format(d, "m") * 2; Len(Format(d, "Long Date"))
