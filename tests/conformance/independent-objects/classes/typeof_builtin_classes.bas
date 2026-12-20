Dim c As New Collection, d As New Dictionary
Dim v
Set v = c
If TypeOf v Is Collection Then Debug.Print "collection"
If TypeOf v Is Dictionary Then Debug.Print "wrong" Else Debug.Print "not dictionary"
Set v = d
If TypeOf v Is Dictionary Then Debug.Print "dictionary"
