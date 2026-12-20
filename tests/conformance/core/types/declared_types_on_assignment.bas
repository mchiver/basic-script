Dim b As Byte, i As Integer, l As Long, s As Single, d As Double
Dim c As Currency, f As Boolean, t As String, dt As Date, v
b = 199.5: Debug.Print b
b = 200.5: Debug.Print b
i = -2.5: Debug.Print i
i = -3.5: Debug.Print i
l = 2147483646.5: Debug.Print l
s = 3.14159265358979: Debug.Print s
d = 3.14159265358979: Debug.Print d
c = 10 / 3: Debug.Print c
c = 0.00005: Debug.Print c
c = 0.00015: Debug.Print c
f = -0.1: Debug.Print f
f = "0": Debug.Print f
t = 10 / 4: Debug.Print t & "|"; Len(t)
t = False: Debug.Print t
dt = 46370.75: Debug.Print dt
dt = "1 Feb 2026": Debug.Print dt
v = 10 / 4: Debug.Print v; " "; TypeName(v)
v = "text": Debug.Print v; " "; TypeName(v)
v = #1/1/2026#: Debug.Print v; " "; TypeName(v)
i = "42": l = i * 1000: Debug.Print l
s = 1E10 + 1: Debug.Print s
b = True And 1: Debug.Print b
