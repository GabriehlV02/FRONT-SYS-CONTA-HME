using System;
using System.IO;
using System.Security.Cryptography;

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
        var sample = new byte[64];
        BitConverter.GetBytes((uint)8).CopyTo(sample, 0);
        BitConverter.GetBytes((uint)32).CopyTo(sample, 4);
        BitConverter.GetBytes((uint)24).CopyTo(sample, 8);
        BitConverter.GetBytes((uint)40).CopyTo(sample, 12);
        Assert(HmeBiometria.AnalizarBir(sample)[1].bytes == 24, "Debe identificar los bloques del BIR.");
        foreach (byte[] invalid in new[] { new byte[8], new byte[64], (byte[])sample.Clone(), (byte[])sample.Clone() })
        {
            if (invalid.Length == 64 && invalid[0] == 8)
            {
                if (reads++ % 2 == 0) BitConverter.GetBytes(uint.MaxValue).CopyTo(invalid, 8);
                else BitConverter.GetBytes((uint)36).CopyTo(invalid, 12);
            }
            bool rejected = false;
            try { HmeBiometria.AnalizarBir(invalid); }
            catch (InvalidDataException) { rejected = true; }
            Assert(rejected, "Debe rechazar BIR truncado, sin cabecera, fuera de limites o superpuesto.");
        }
        string saved = Path.Combine(Path.GetTempPath(), "hme-bir-test-" + Guid.NewGuid().ToString("N") + ".dpapi");
        try
        {
            HmeBiometria.GuardarMuestraProtegida(sample, saved);
            byte[] restored = ProtectedData.Unprotect(File.ReadAllBytes(saved), null, DataProtectionScope.CurrentUser);
            Assert(Convert.ToBase64String(restored) == Convert.ToBase64String(sample), "La muestra debe recuperarse con DPAPI.");
            bool refused = false;
            try { HmeBiometria.GuardarMuestraProtegida(sample, saved); }
            catch (IOException) { refused = true; }
            Assert(refused, "No debe sobrescribir una muestra anterior.");
            byte[] altered = File.ReadAllBytes(saved);
            altered[altered.Length - 1] ^= 1;
            refused = false;
            try { ProtectedData.Unprotect(altered, null, DataProtectionScope.CurrentUser); }
            catch (CryptographicException) { refused = true; }
            Assert(refused, "Debe rechazar muestras cifradas alteradas.");
        }
        finally { if (File.Exists(saved)) File.Delete(saved); }
        Console.WriteLine("OK: identificacion, limites BIR, cifrado DPAPI, integridad y proteccion contra sobrescritura.");
    }
}
