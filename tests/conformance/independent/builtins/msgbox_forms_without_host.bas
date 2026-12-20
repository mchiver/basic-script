Dim r
r = MsgBox("first", vbYesNo)
Debug.Print r
r = MsgBox("second", vbOKCancel + vbQuestion, "Title")
Debug.Print r = vbOK
Call MsgBox("third")
Debug.Print "[" & InputBox("prompt") & "]"
Debug.Print InputBox("prompt", "title", 42) + 1
