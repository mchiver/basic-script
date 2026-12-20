' A trailing type character is accepted and ignored: these are all Variants.
Dim name$, count%, big&, ratio!, precise#, money@
name$ = "Ada"
count% = 3
big& = 100000
ratio! = 0.5
precise# = 1 / 3
money@ = 12.345678
Debug.Print name; count; big; ratio; precise; money
Debug.Print TypeName(count%); " "; TypeName(money)
Debug.Print name$ & Left$("Lovelace", 4) & Mid$("xyz", 2, 1) & UCase$("q") & Trim$("  t  ")
Debug.Print count% + big&, 10% + 5&, 2.5# * 2!
Debug.Print Len(Str$(count)), Chr$(65) & String$(2, "z") & Space$(1) & "|"
Dim a&, b&
a& = 7: b& = 2
Debug.Print a& + b&, a&+b&, a & b, a&b
