Debug.Print "never printed"
Sub Work()
    Try
        Debug.Print 1 / 0
    Catch ex As Exception
        Debug.Print "caught"
    End Try
End Sub
