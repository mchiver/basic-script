Dim d As New Dictionary
d("Key") = 1 : d("KEY") = 2
Debug.Print d.Count; d.CompareMode
Dim t As New Dictionary
t.CompareMode = vbTextCompare
t("Key") = 1 : t("KEY") = 2
Debug.Print t.Count; t("key"); Join(t.Keys, ","); t.CompareMode
On Error Resume Next
t.CompareMode = vbBinaryCompare
Debug.Print Err.Number
