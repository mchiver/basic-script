Dim e
Debug.Print "apple" < "banana"; "Apple" < "apple"; "a" < "B"; "abc" = "abc "; "" = ""
Debug.Print "10" < "9"; 10 < 9; "10" < 9; 10 < "9"
Debug.Print 1 = True; -1 = True; 0 = False; True > False; True < False
Debug.Print e = 0; e = ""; e = False; e < 1; e = e
Debug.Print #1/1/2026# < #1/2/2026#; #1/1/2026# = 46023; #1/1/2026# = "1/1/2026"; "2026-01-01" = #1/1/2026#
Debug.Print IsNull(Null = Null); IsNull(Null <> 1); IsNull("a" < Null)
Debug.Print 0.1 + 0.2 = 0.3; CSng(0.1 + 0.2) = CSng(0.3); Round(0.1 + 0.2, 10) = 0.3
Debug.Print "2.5" = True; "True" = True; "false" = False; "0" = False
If Null = Null Then Debug.Print "equal" Else Debug.Print "Null = Null is not True"
If Null <> Null Then Debug.Print "different" Else Debug.Print "Null <> Null is not True either"
