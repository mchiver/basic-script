Dim a, b
For Each a In Array(7, -7, 7.5, 6.5, -7.5)
  For Each b In Array(2, -2, 2.5)
    Debug.Print a; "\"; b; "="; a \ b; "  "; a; "Mod"; b; "="; a Mod b
  Next
Next
Debug.Print 1E15 \ 7; 2147483648 Mod 1000; 0 \ 3; 0 Mod 3
