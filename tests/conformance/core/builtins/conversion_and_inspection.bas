Debug.Print CBool("True"); CBool(0); CBool(-3); CByte(65.5); CInt("7"); CLng(1E5); CSng(2 / 3); CDbl("1e-2"); CCur(9.99995); CStr(1 / 4)
Debug.Print CDate("March 5, 2026"); " "; CDate(46000); " "; CDate("11:15 PM"); " "; CDate("2026-03-05 08:00")
Debug.Print TypeName(CVar(1)); TypeName(CStr(1)); TypeName(CDbl(1)); TypeName(CDate(1)); TypeName(CBool(1)); TypeName(CCur(1.5)); TypeName(CSng(1.5)); TypeName(CByte(1))
Dim e, n, s, d, a(1), o As Object
n = 5: s = "5": d = #1/1/2026#
Debug.Print IsNumeric(n); IsNumeric(s); IsNumeric("five"); IsNumeric(e); IsNumeric(d); IsNumeric("1e5"); IsNumeric(" 12 "); IsNumeric("12 3")
Debug.Print IsDate(d); IsDate("1/1/2026"); IsDate("Jan 1, 2026"); IsDate("13/13/2026"); IsDate(n); IsDate("10:30")
Debug.Print IsEmpty(e); IsEmpty(n); IsNull(Null); IsNull(e); IsArray(a); IsArray(s); IsObject(o); IsObject(e)
Debug.Print VarType(e); VarType(Null); VarType(n); VarType(100000); VarType(1.5); VarType(d); VarType(s); VarType(o); VarType(True); VarType(a)
Debug.Print TypeName(e); " "; TypeName(Null); " "; TypeName(n); " "; TypeName(s); " "; TypeName(d); " "; TypeName(a); " "; TypeName(o); " "; TypeName(1 = 1)
Debug.Print IIf(n > 3, "big", "small"); IIf(n > 30, "big", "small"); Choose(2, "a", "b", "c"); IsNull(Choose(5, "a")); Switch(n < 3, "low", n < 10, "mid", True, "high")
Debug.Print RGB(255, 128, 0); Hex(RGB(1, 2, 3)); vbRed = RGB(255, 0, 0); vbBlue
