Dim h, m, s, t, bad, d, checked
For h = 0 To 23
  For m = 0 To 59 Step 7
    For s = 0 To 59
      t = TimeSerial(h, m, s)
      If Hour(t) <> h Or Minute(t) <> m Or Second(t) <> s Then bad = bad + 1
      d = DateSerial(2026, 12, 14) + t
      If Hour(d) <> h Or Minute(d) <> m Or Second(d) <> s Then bad = bad + 1
      If Day(d) <> 14 Then bad = bad + 1
      checked = checked + 1
    Next
  Next
Next
Debug.Print checked
Debug.Print bad + 0
Debug.Print DateSerial(2026, 12, 14) + TimeSerial(10, 0, 1)
Debug.Print DateSerial(2026, 12, 14) + TimeSerial(23, 59, 59)
Debug.Print DateAdd("s", 86399, DateSerial(2026, 12, 14))
Debug.Print DateAdd("s", 86400, DateSerial(2026, 12, 14))
Debug.Print DateDiff("s", DateSerial(2026, 12, 14), DateSerial(2026, 12, 15))
