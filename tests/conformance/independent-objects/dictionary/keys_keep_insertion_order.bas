Dim d As New Dictionary, v, s As String
d("zebra") = 1
d("apple") = 2
d("mango") = 3
d("apple") = 20
d.Remove "zebra"
d("zebra") = 10
Debug.Print Join(d.Keys, " ")
For Each v In d.Items
    s = s & v & " "
Next
Debug.Print Trim(s)
