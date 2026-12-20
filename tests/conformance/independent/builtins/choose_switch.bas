Debug.Print Choose(1, "a", "b", "c"); Choose(2, "a", "b", "c"); Choose(3, "a", "b", "c")
Debug.Print IsNull(Choose(0, "a", "b")); IsNull(Choose(3, "a", "b")); IsNull(Choose(-1, "a"))
Debug.Print Choose(2, 10, 20, 30) + 1
Debug.Print Switch(False, "a", True, "b")
Debug.Print Switch(1 > 2, "first", 2 > 1, "second", True, "third")
Debug.Print IsNull(Switch(False, "a", False, "b"))
Dim x
x = 15
Debug.Print Switch(x < 10, "small", x < 20, "medium", x >= 20, "large")
