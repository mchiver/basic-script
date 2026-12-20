Function Build() As Dictionary
    Dim d As New Dictionary
    d("a") = 1
    Set Build = d
End Function
Sub Fill(ByVal d As Dictionary, ByVal k As String)
    d(k) = d.Count + 1
End Sub
Dim x As Dictionary
Debug.Print x Is Nothing
Set x = Build()
Fill x, "b"
Fill x, "c"
Debug.Print x.Count & " " & x("a") & x("b") & x("c")
Debug.Print Build()("a")
