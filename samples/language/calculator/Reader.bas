' Reader.bas: reads the words of a sum and works it out, by the rules of BASIC:
' ^ before * and /, those before + and -, and brackets before everything.
Option Explicit

Class Reader
    ' Names a sum may use, with their values. Public: the program adds its own.
    Public Names As New Dictionary

    Private words               ' the words of the sum being read
    Private place As Long       ' which of them comes next

    Public Sub New()
        Names("pi") = 4 * Atn(1)
    End Sub

    ' The one thing the class is for. All the rest is private.
    Public Function ValueOf(ByVal text As String) As Double
        words = WordsOf(text)               ' a function of Words.bas
        place = 0
        ValueOf = Sum()
        If Word() <> "" Then Fail "'" & Word() & "' was not expected"
    End Function

    ' The word that comes next, or "" at the end.
    Private Function Word() As String
        If place <= UBound(words) Then Word = words(place)
    End Function

    Private Sub Skip(ByVal expected As String)
        If Word() <> expected Then Fail "'" & expected & "' is missing"
        place = place + 1
    End Sub

    Private Sub Fail(ByVal message As String)
        Err.Raise vbObjectError + 2, "Reader", message
    End Sub

    ' Each rule is a function that calls the rule below it, and the lowest
    ' calls the highest again for what stands in brackets.

    ' A sum: products with + and - between them.
    Private Function Sum() As Double
        Dim total As Double, sign As String
        total = Product()
        Do While Word() = "+" Or Word() = "-"
            sign = Word()
            place = place + 1
            If sign = "+" Then total = total + Product() Else total = total - Product()
        Loop
        Sum = total
    End Function

    ' A product: powers with * and / between them.
    Private Function Product() As Double
        Dim total As Double, sign As String
        total = Signed()
        Do While Word() = "*" Or Word() = "/"
            sign = Word()
            place = place + 1
            If sign = "*" Then total = total * Signed() Else total = total / Signed()
        Loop
        Product = total
    End Function

    ' A minus in front belongs to the whole power: -2 ^ 2 is -4, as in BASIC.
    Private Function Signed() As Double
        If Word() = "-" Then
            place = place + 1
            Signed = -Signed()
        Else
            Signed = Power()
        End If
    End Function

    Private Function Power() As Double
        Dim total As Double
        total = Atom()
        Do While Word() = "^"
            place = place + 1
            If Word() = "-" Then
                place = place + 1
                total = total ^ -Atom()
            Else
                total = total ^ Atom()
            End If
        Loop
        Power = total
    End Function

    ' The smallest part: a number, a name, a function of one number, or a sum in brackets.
    Private Function Atom() As Double
        Dim name As String
        name = Word()
        If name = "" Then Fail "the sum ends too soon"
        place = place + 1
        If name = "(" Then
            Atom = Sum()
            Skip ")"
        ElseIf IsDigit(Left(name, 1)) Then
            If Not IsNumeric(name) Then Fail "'" & name & "' is not a number"
            Atom = CDbl(name)
        ElseIf Word() = "(" Then
            place = place + 1
            Atom = Applied(name, Sum())
            Skip ")"
        ElseIf Names.Exists(name) Then
            Atom = Names(name)
        Else
            Fail "'" & name & "' is not known"
        End If
    End Function

    Private Function Applied(ByVal name As String, ByVal value As Double) As Double
        Select Case name
            Case "sqr":  Applied = Sqr(value)
            Case "abs":  Applied = Abs(value)
            Case "int":  Applied = Int(value)
            Case Else:   Fail "there is no function '" & name & "'"
        End Select
    End Function
End Class
