Class Range1
    Public Low As Long
    Public High As Long
    Public Sub New(Optional ByVal low As Long = 1, Optional ByVal high As Long = 10)
        Me.Low = low
        Me.High = high
    End Sub
End Class
Dim r As Range1
Set r = New Range1
Debug.Print r.Low & ".." & r.High
Set r = New Range1(5)
Debug.Print r.Low & ".." & r.High
Set r = New Range1(, 7)
Debug.Print r.Low & ".." & r.High
