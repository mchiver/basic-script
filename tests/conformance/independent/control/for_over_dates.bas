Dim d
For d = DateSerial(2026, 12, 30) To DateSerial(2027, 1, 2)
  Debug.Print d
Next
Debug.Print TypeName(d); " "; d
For d = DateSerial(2026, 1, 1) To DateSerial(2026, 3, 1) Step 31
  Debug.Print Month(d);
Next
Debug.Print
