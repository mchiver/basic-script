Class Thermostat
    Private mCelsius As Double
    Private mSensor As Object
    Public Property Get Celsius() As Double
        Celsius = mCelsius
    End Property
    Public Property Let Celsius(ByVal value As Double)
        If value < -273.15 Then Err.Raise 5, , "Below absolute zero"
        mCelsius = value
    End Property
    Public Property Get Fahrenheit() As Double
        Fahrenheit = mCelsius * 9 / 5 + 32
    End Property
    Public Property Let Fahrenheit(ByVal value As Double)
        Celsius = (value - 32) * 5 / 9
    End Property
    Public Property Get Sensor() As Object
        Set Sensor = mSensor
    End Property
    Public Property Set Sensor(ByVal value As Object)
        Set mSensor = value
    End Property
End Class

Dim t As New Thermostat, o As Object
t.Celsius = 100
Debug.Print t.Celsius; t.Fahrenheit
t.Fahrenheit = 32
Debug.Print t.Celsius
Set t.Sensor = New Collection
t.Sensor.Add "probe"
Debug.Print t.Sensor.Count; TypeName(t.Sensor)
Set o = t
o.Celsius = 20
Debug.Print o.Fahrenheit
On Error Resume Next
t.Celsius = -300
Debug.Print Err.Number; Err.Description; t.Celsius
