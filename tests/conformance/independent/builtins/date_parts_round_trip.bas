Dim y, m, d, dt, bad, checked
For y = 1999 To 2028
  For m = 1 To 12
    For d = 1 To 28 Step 9
      dt = DateSerial(y, m, d)
      If Year(dt) <> y Or Month(dt) <> m Or Day(dt) <> d Then bad = bad + 1
      If Hour(dt) <> 0 Or Minute(dt) <> 0 Or Second(dt) <> 0 Then bad = bad + 1
      If DateSerial(y, m, d + 1) - dt <> 1 Then bad = bad + 1
      If Weekday(dt + 7) <> Weekday(dt) Then bad = bad + 1
      checked = checked + 1
    Next
  Next
Next
Debug.Print checked
Debug.Print bad + 0
Debug.Print DateSerial(2026, 3, 8) + 1
Debug.Print DateSerial(2026, 11, 1) + 1
Debug.Print DateDiff("d", DateSerial(2026, 3, 7), DateSerial(2026, 3, 9))
Debug.Print DateDiff("h", DateSerial(2026, 3, 8), DateSerial(2026, 3, 9))
Debug.Print DateAdd("h", 24, DateSerial(2026, 3, 8))
