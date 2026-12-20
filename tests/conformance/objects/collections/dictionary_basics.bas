Dim d As New Dictionary, k, text
d.Add "apple", 3
d("pear") = 5
d.Item("fig") = 1
d("apple") = d("apple") + 1
Debug.Print d.Count; d("apple"); d.Exists("pear"); d.Exists("Pear"); d.Exists("plum")
Debug.Print IsEmpty(d("plum")); d.Count
d.Remove "plum"
For Each k In d
    text = text & k & "=" & d(k) & " "
Next
Debug.Print text
Debug.Print Join(d.Keys, ","); UBound(d.Items); d.Items(0) + d.Items(1) + d.Items(2)
d(1) = "number" : d("1") = "text"
Debug.Print d(1); d("1"); d.Count
d.RemoveAll
Debug.Print d.Count; TypeName(d)
