' Calculator.bas: the form of a pocket calculator. The keys sit in the cells of a
' Layout; what they do is in the class of Calc.bas.
Option Explicit

Page Calculator
    Title = "Calculator"

    ' A Layout has columns and rows, and its controls fill the cells in the order
    ' they are written, unless one says where it sits.
    Layout layKeys
        Columns = "*, *, *, *"              ' four columns that share the width

        Label lblDisplay
            Cell = "A1:D1"                  ' the whole first row
            Caption = "0"
            Style = "heading"
        End Label

        Button btn7
            Caption = "7"
        End Button
        Button btn8
            Caption = "8"
        End Button
        Button btn9
            Caption = "9"
        End Button
        Button btnDivide
            Caption = "/"
            Style = "secondary"
        End Button

        Button btn4
            Caption = "4"
        End Button
        Button btn5
            Caption = "5"
        End Button
        Button btn6
            Caption = "6"
        End Button
        Button btnTimes
            Caption = "*"
            Style = "secondary"
        End Button

        Button btn1
            Caption = "1"
        End Button
        Button btn2
            Caption = "2"
        End Button
        Button btn3
            Caption = "3"
        End Button
        Button btnMinus
            Caption = "-"
            Style = "secondary"
        End Button

        Button btn0
            Caption = "0"
        End Button
        Button btnPoint
            Caption = "."
        End Button
        Button btnEquals
            Caption = "="
            Style = "primary"
        End Button
        Button btnPlus
            Caption = "+"
            Style = "secondary"
        End Button

        Button btnClear
            Cell = "A6:D6"
            Caption = "C"
            Style = "danger"
        End Button
    End Layout

    Private calc As New Calc

    ' Every key does the same thing with its own caption.
    Private Sub Press(ByVal key As String)
        calc.Press key
        lblDisplay.Caption = calc.Display
    End Sub

    Sub btn0_Click(): Press "0": End Sub
    Sub btn1_Click(): Press "1": End Sub
    Sub btn2_Click(): Press "2": End Sub
    Sub btn3_Click(): Press "3": End Sub
    Sub btn4_Click(): Press "4": End Sub
    Sub btn5_Click(): Press "5": End Sub
    Sub btn6_Click(): Press "6": End Sub
    Sub btn7_Click(): Press "7": End Sub
    Sub btn8_Click(): Press "8": End Sub
    Sub btn9_Click(): Press "9": End Sub
    Sub btnPoint_Click(): Press ".": End Sub
    Sub btnPlus_Click(): Press "+": End Sub
    Sub btnMinus_Click(): Press "-": End Sub
    Sub btnTimes_Click(): Press "*": End Sub
    Sub btnDivide_Click(): Press "/": End Sub
    Sub btnEquals_Click(): Press "=": End Sub
    Sub btnClear_Click(): Press "C": End Sub
End Page

Sub Main()
    Dim form As New Calculator
    form.Show
End Sub
