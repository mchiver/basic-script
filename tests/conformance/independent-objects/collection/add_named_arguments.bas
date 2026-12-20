Dim c As New Collection, x, s As String
c.Add item:="b", key:="kb"
c.Add key:="kc", item:="c"
c.Add item:="a", before:=1
c.Add item:="z", after:=3
c.Add item:="y", key:="ky", before:="kc"
For Each x In c
    s = s & x
Next
Debug.Print s
Debug.Print c("kb") & c("kc") & c("ky")
