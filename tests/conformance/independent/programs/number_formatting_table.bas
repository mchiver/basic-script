Dim i
For i = 1 To 5
  Debug.Print Right("   " & i, 3); " | "; Format(i / 3, "0.000"); " | "; Format(i * 1234.5, "#,##0.0"); " | "; String(i, "*")
Next
