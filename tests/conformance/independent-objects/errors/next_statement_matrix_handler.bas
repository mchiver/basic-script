' The "next statement" rule of section 8, one case per procedure, with On Error GoTo H and Resume Next in the handler.
' The two programs next_statement_matrix_resume_next and next_statement_matrix_handler must print the same.
Function F(ByVal n As Long) As Long
    If n = 2 Then Err.Raise 700
    F = n
End Function
Sub Fail1()
    Debug.Print "fail1"
    Err.Raise 701
    Debug.Print "never"
End Sub
Sub T_simple()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Debug.Print "a"
    z = 1 \ z
    Debug.Print "b"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_colon()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Debug.Print "a" : z = 1 \ z : Debug.Print "b"
    Debug.Print "c"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_ifblock_cond()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If 1 \ z = 1 Then
        Debug.Print "then"
    ElseIf z = 0 Then
        Debug.Print "elseif"
    Else
        Debug.Print "else"
    End If
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_elseif_cond()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 1 Then
        Debug.Print "then"
    ElseIf 1 \ z = 1 Then
        Debug.Print "elseif"
    ElseIf z = 0 Then
        Debug.Print "elseif2"
    Else
        Debug.Print "else"
    End If
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_last_in_then()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 0 Then
        Debug.Print "then"
        z = 1 \ z
    ElseIf z = 0 Then
        Debug.Print "elseif"
    Else
        Debug.Print "else"
    End If
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_last_in_elseif()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 1 Then
        Debug.Print "then"
    ElseIf z = 0 Then
        Debug.Print "elseif"
        z = 1 \ z
    Else
        Debug.Print "else"
    End If
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_last_in_else()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 1 Then
        Debug.Print "then"
    Else
        Debug.Print "else"
        z = 1 \ z
    End If
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_single_if_cond_else()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If 1 \ z = 1 Then Debug.Print "then" Else Debug.Print "else"
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_single_if_then_fail()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 0 Then z = 1 \ z : Debug.Print "then2" Else Debug.Print "else"
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_single_if_else_fail()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 1 Then Debug.Print "then" Else z = 1 \ z : Debug.Print "else2"
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_single_if_last_then_fail()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 0 Then Debug.Print "then" : z = 1 \ z Else Debug.Print "else"
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_select_expr()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Select Case 1 \ z
        Case 7
            Debug.Print "first"
        Case 0
            Debug.Print "zero"
        Case Else
            Debug.Print "else"
    End Select
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_select_last_in_case()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Select Case z
        Case 0
            Debug.Print "zero"
            z = 1 \ z
        Case 1
            Debug.Print "one"
        Case Else
            Debug.Print "else"
    End Select
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_select_in_case_else()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Select Case z
        Case 1
            Debug.Print "one"
        Case Else
            z = 1 \ z
            Debug.Print "else"
    End Select
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_for_body_last()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    For i = 1 To 2
        Debug.Print "i" & i
        z = 1 \ z
    Next
    Debug.Print "after" & i
    Exit Sub
H:
    Resume Next
End Sub
Sub T_for_body_mid()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    For i = 1 To 2
        z = 1 \ z
        Debug.Print "i" & i
    Next
    Debug.Print "after" & i
    Exit Sub
H:
    Resume Next
End Sub
Sub T_do_while_cond()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    i = 0
    Do While F(i) < 3
        i = i + 1
        Debug.Print "body" & i
    Loop
    Debug.Print "after" & i
    Exit Sub
H:
    Resume Next
End Sub
Sub T_do_loop_until_cond()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    i = 0
    Do
        i = i + 1
        Debug.Print "body" & i
    Loop Until 1 \ z = 1
    Debug.Print "after" & i
    Exit Sub
H:
    Resume Next
End Sub
Sub T_do_loop_while_cond_twice()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    i = 0
    Do
        i = i + 1
        Debug.Print "body" & i
    Loop While F(i) < 3
    Debug.Print "after" & i
    Exit Sub
H:
    Resume Next
End Sub
Sub T_while_wend_body()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    i = 0
    While i < 2
        i = i + 1
        z = 1 \ z
    Wend
    Debug.Print "after" & i
    Exit Sub
H:
    Resume Next
End Sub
Sub T_with_body()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    With c
        .Add 1
        .Add 2, , 99
        Debug.Print .Count
    End With
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_nested_if_in_for_in_select()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Select Case z
        Case 0
            For i = 1 To 2
                If i = 1 Then
                    z = 1 \ z
                    Debug.Print "in if"
                End If
                Debug.Print "i" & i
            Next
            Debug.Print "end case"
        Case Else
            Debug.Print "else"
    End Select
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_call_fail()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Debug.Print "a"
    Fail1
    Debug.Print "b"
    z = F(2) + 1
    Debug.Print "c" & z
    Exit Sub
H:
    Resume Next
End Sub
Sub T_call_in_if_cond()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If F(2) = 1 Then
        Debug.Print "then"
    Else
        Debug.Print "else"
    End If
    If z = 0 Then Fail1 : Debug.Print "x"
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_exit_after_fail()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    For i = 1 To 3
        z = 1 \ z
        If i = 2 Then Exit For
    Next
    Debug.Print "after" & i
    Exit Sub
H:
    Resume Next
End Sub
Sub T_goto_after_fail()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    z = 1 \ z
    GoTo L1
    Debug.Print "skipped"
L1:
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_fail_before_label()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Debug.Print "a"
    z = 1 \ z
L2:
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_for_each_body()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    For Each v In Array(1, 2)
        z = 1 \ z
        Debug.Print "v" & v
        z = 1 \ z
    Next
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_set_fail()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Set c = 5
    Debug.Print "after " & TypeName(c)
    c.Add 1, "k"
    c.Add 2, "k"
    Debug.Print c.Count
    Exit Sub
H:
    Resume Next
End Sub
Sub T_multi_line_stmt()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    z = 1 _
        \ z
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_if_then_single_nested_block()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    If z = 0 Then
        If 1 \ z = 1 Then Debug.Print "inner then" Else Debug.Print "inner else"
        Debug.Print "rest of then"
    Else
        Debug.Print "else"
    End If
    Debug.Print "after"
    Exit Sub
H:
    Resume Next
End Sub
Sub T_last_stmt_of_proc()
    Dim z As Long, i As Long, v, c As New Collection
    On Error GoTo H
    Debug.Print "a"
    z = 1 \ z
    Exit Sub
H:
    Resume Next
End Sub
Debug.Print "== simple"
T_simple
Debug.Print "== colon"
T_colon
Debug.Print "== ifblock_cond"
T_ifblock_cond
Debug.Print "== elseif_cond"
T_elseif_cond
Debug.Print "== last_in_then"
T_last_in_then
Debug.Print "== last_in_elseif"
T_last_in_elseif
Debug.Print "== last_in_else"
T_last_in_else
Debug.Print "== single_if_cond_else"
T_single_if_cond_else
Debug.Print "== single_if_then_fail"
T_single_if_then_fail
Debug.Print "== single_if_else_fail"
T_single_if_else_fail
Debug.Print "== single_if_last_then_fail"
T_single_if_last_then_fail
Debug.Print "== select_expr"
T_select_expr
Debug.Print "== select_last_in_case"
T_select_last_in_case
Debug.Print "== select_in_case_else"
T_select_in_case_else
Debug.Print "== for_body_last"
T_for_body_last
Debug.Print "== for_body_mid"
T_for_body_mid
Debug.Print "== do_while_cond"
T_do_while_cond
Debug.Print "== do_loop_until_cond"
T_do_loop_until_cond
Debug.Print "== do_loop_while_cond_twice"
T_do_loop_while_cond_twice
Debug.Print "== while_wend_body"
T_while_wend_body
Debug.Print "== with_body"
T_with_body
Debug.Print "== nested_if_in_for_in_select"
T_nested_if_in_for_in_select
Debug.Print "== call_fail"
T_call_fail
Debug.Print "== call_in_if_cond"
T_call_in_if_cond
Debug.Print "== exit_after_fail"
T_exit_after_fail
Debug.Print "== goto_after_fail"
T_goto_after_fail
Debug.Print "== fail_before_label"
T_fail_before_label
Debug.Print "== for_each_body"
T_for_each_body
Debug.Print "== set_fail"
T_set_fail
Debug.Print "== multi_line_stmt"
T_multi_line_stmt
Debug.Print "== if_then_single_nested_block"
T_if_then_single_nested_block
Debug.Print "== last_stmt_of_proc"
T_last_stmt_of_proc
Debug.Print "end"
