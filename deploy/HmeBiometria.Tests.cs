using System;

public static class HmeBiometriaTests
{
    static void Assert(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
    }
    public static void Main()
    {
        int unknown = unchecked((int)0x80098003), quality = unchecked((int)0x80098008);
        var identity = new HmeBiometria.Identity { Type = 2, Value = Guid.NewGuid() };
        int reads = 0, pauses = 0;
        var match = HmeBiometria.IdentifyWithRetries(() => {
            reads++;
            return new HmeBiometria.IdentificationResult { Code = reads == 3 ? 0 : unknown, Identity = identity, Finger = 2 };
        }, () => pauses++);
        Assert(reads == 3 && pauses == 2 && match.Identity.Value == identity.Value, "Debe aceptar una coincidencia real en el tercer intento.");
        reads = 0;
        match = HmeBiometria.IdentifyWithRetries(() => new HmeBiometria.IdentificationResult { Code = ++reads == 1 ? quality : 0, Identity = identity }, () => { });
        Assert(reads == 2 && match.Code == 0, "Una muestra rechazada debe permitir otra lectura.");
        foreach (int code in new[] { unknown, quality, unchecked((int)0x80098004), unchecked((int)0x80098010), 0x00090001 })
        {
            reads = 0;
            bool failed = false;
            try { HmeBiometria.IdentifyWithRetries(() => { reads++; return new HmeBiometria.IdentificationResult { Code = code }; }, () => { }); }
            catch (Exception) { failed = true; }
            Assert(failed, "Ningún resultado sin coincidencia debe permitir acceso.");
            Assert(reads == (code == unknown || code == quality ? 3 : 1), "Debe limitar los intentos y detener errores no recuperables.");
        }
        Console.WriteLine("OK: recuperación tras dos fallos, calidad insuficiente, límite de intentos, cancelación y errores sin acceso.");
    }
}
