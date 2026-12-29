' People.bas: the people of the address book and the list that keeps them.
' Nothing here knows of a form.
Option Explicit

Class Person
    Public Name As String
    Public Town As String
    Public Phone As String
    Public Born As Variant          ' a Date, or Empty when it is not known
    Public IsFriend As Boolean

    ' True if a text occurs in the name or the town, whatever its capitals.
    Public Function Matches(ByVal text As String) As Boolean
        Matches = InStr(1, Name & " " & Town, text, vbTextCompare) > 0
    End Function
End Class

Class People
    Private list As New Collection

    Public Sub New()
        Dim line, fields, who As Person
        For Each line In Array( _
            "Ann Archer;Ely;555 0101;1990-05-17;1", _
            "Bob Baker;Bath;555 0134;;0", _
            "Cy Carter;Ely;555 0177;1984-11-02;1", _
            "Dee Draper;York;555 0190;2001-01-30;0")
            fields = Split(line, ";")
            Set who = New Person
            who.Name = fields(0)
            who.Town = fields(1)
            who.Phone = fields(2)
            If fields(3) <> "" Then who.Born = CDate(fields(3))
            who.IsFriend = (fields(4) = "1")
            list.Add who
        Next
    End Sub

    Public Sub Add(ByVal who As Person)
        list.Add who
    End Sub

    Public Sub Remove(ByVal who As Person)
        Dim i As Long
        For i = 1 To list.Count
            If list(i) Is who Then
                list.Remove i
                Exit Sub
            End If
        Next
    End Sub

    Public Property Get Count() As Long
        Count = list.Count
    End Property

    ' Those whose name or town has the text in it, as a new Collection. "" finds all.
    Public Function Found(ByVal text As String) As Collection
        Dim item, who As Person
        Set Found = New Collection
        For Each item In list
            Set who = item
            If text = "" Or who.Matches(text) Then Found.Add who
        Next
    End Function
End Class
