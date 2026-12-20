Dim outer, inner
inner = Array(1, 2)
outer = Array(inner, inner)
inner(0) = 99
Debug.Print outer(0)(0); outer(1)(0); inner(0)
Dim copy
copy = outer
copy(0) = "replaced"
Debug.Print TypeName(outer(0)(1)); copy(0)
