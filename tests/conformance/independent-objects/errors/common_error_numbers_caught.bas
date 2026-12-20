Class Thing
    Public Size As Long
    Private hidden As Long
    Public Sub Take(ByVal n As Long)
    End Sub
End Class
Sub Report(ByVal what As String)
    Debug.Print what & ": " & Err.Number
    Err.Clear
End Sub
On Error Resume Next
Dim t As Thing, o As Object, v, c As New Collection, d As New Dictionary, n As Long
n = t.Size
Report "member of Nothing"
Set o = New Thing
n = o.Weight
Report "missing member"
n = o.hidden
Report "private member"
o.Take
Report "missing argument"
o.Take 1, 2
Report "too many arguments"
v = 5
n = v.Size
Report "member of a number"
Set v = c
Set t = v
Report "wrong class"
Set t = 5
Report "set non-object"
c.Add 1, "k"
c.Add 2, "k"
Report "duplicate collection key"
n = c("zz")
Report "missing collection key"
n = c(9)
Report "collection index"
d.Add "k", 1
d.Add "k", 2
Report "duplicate dictionary key"
d.Remove "zz"
Report "missing dictionary key"
For Each v In o
    Exit For
Next
Report "for each over object"
NoSuchProcedure 1
Report "unknown procedure"
