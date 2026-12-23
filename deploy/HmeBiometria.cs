using System;
using System.IO;
using System.Net;
using System.Text;
using System.Linq;
using System.Threading;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Diagnostics;
using System.Web.Script.Serialization;

public class HmeBiometria
{
    const uint WinBioTypeFingerprint = 8;
    const uint WinBioPoolPrivate = 2;
    const uint WinBioFlagBasic = 0x00010000;
    const uint WinBioFlagRaw = 0x00000001;
    const byte WinBioDataFlagRaw = 0x20;
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct Unit
    {
        public uint Id, Pool, Factor, SubType, Capabilities;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Device;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Description;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Manufacturer;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Model;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Serial;
        public uint Major, Minor;
    }
    [StructLayout(LayoutKind.Explicit, Size = 76)]
    public struct Identity
    {
        [FieldOffset(0)] public uint Type;
        [FieldOffset(4)] public Guid Value;
    }
    [DllImport("winbio.dll")] static extern int WinBioEnumBiometricUnits(uint factor, out IntPtr units, out UIntPtr count);
    [DllImport("winbio.dll")] static extern int WinBioFree(IntPtr memory);
    [DllImport("winbio.dll")] static extern int WinBioOpenSession(uint factor, uint pool, uint flags, uint[] units, UIntPtr count, ref Guid database, out uint session);
    [DllImport("winbio.dll")] static extern int WinBioCloseSession(uint session);
    [DllImport("winbio.dll")] static extern int WinBioCancel(uint session);
    [DllImport("winbio.dll")] static extern int WinBioEnrollBegin(uint session, byte finger, uint unit);
    [DllImport("winbio.dll")] static extern int WinBioEnrollCapture(uint session, out uint reject);
    [DllImport("winbio.dll")] static extern int WinBioEnrollCommit(uint session, out Identity identity, out byte isNew);
    [DllImport("winbio.dll")] static extern int WinBioEnrollDiscard(uint session);
    [DllImport("winbio.dll")] static extern int WinBioIdentify(uint session, out uint unit, out Identity identity, out byte finger, out uint reject);
    [DllImport("winbio.dll")] static extern int WinBioCaptureSample(uint session, byte purpose, byte flags, out uint unit, out IntPtr sample, out UIntPtr size, out uint reject);

    public sealed class BloqueBir
    {
        public string nombre;
        public uint bytes, desplazamiento;
    }

    public static BloqueBir[] AnalizarBir(byte[] muestra)
    {
        if (muestra == null || muestra.Length < 32 || muestra.Length > 4194304) throw new InvalidDataException("Tamano BIR no valido.");
        string[] nombres = { "cabecera", "estandar", "fabricante", "firma" };
        var bloques = new BloqueBir[4];
        for (int i = 0; i < bloques.Length; i++)
        {
            uint size = BitConverter.ToUInt32(muestra, i * 8), offset = BitConverter.ToUInt32(muestra, i * 8 + 4);
            if ((size == 0 && offset != 0) || (size > 0 && (offset < 32 || (ulong)offset + size > (ulong)muestra.Length)))
                throw new InvalidDataException("Bloque BIR fuera de limites: " + nombres[i]);
            bloques[i] = new BloqueBir { nombre = nombres[i], bytes = size, desplazamiento = offset };
            for (int j = 0; j < i; j++)
            {
                if (size > 0 && bloques[j].bytes > 0 && (ulong)offset < (ulong)bloques[j].desplazamiento + bloques[j].bytes
                    && (ulong)bloques[j].desplazamiento < (ulong)offset + size)
                    throw new InvalidDataException("Bloques BIR superpuestos.");
            }
        }
        if (bloques[0].bytes == 0 || bloques[0].desplazamiento != 32) throw new InvalidDataException("Falta la cabecera BIR estandar.");
        return bloques;
    }

    public static void GuardarMuestraProtegida(byte[] muestra, string destino)
    {
        var bloques = AnalizarBir(muestra);
        byte[] protegida = ProtectedData.Protect(muestra, null, DataProtectionScope.CurrentUser);
        try
        {
            using (var archivo = new FileStream(destino, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                archivo.Write(protegida, 0, protegida.Length);
            Console.WriteLine("Muestra cifrada guardada: " + destino);
            Console.WriteLine(Json.Serialize(new { formato = "WINBIO_BIR", bytes = muestra.Length, bloques = bloques, comparacionImplementada = false }));
        }
        finally { Array.Clear(protegida, 0, protegida.Length); }
    }

    public static int CompararMuestras(string carpeta)
    {
        var inicio = new ProcessStartInfo("docker", "run --pull never --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --pids-limit 64 --memory 512m --cpus 2 -i hme-biometria-evaluacion:local");
        inicio.UseShellExecute = false;
        inicio.CreateNoWindow = true;
        inicio.RedirectStandardInput = true;
        inicio.RedirectStandardOutput = true;
        inicio.RedirectStandardError = true;
        using (var proceso = Process.Start(inicio))
        {
            var salida = proceso.StandardOutput.ReadToEndAsync();
            var errores = proceso.StandardError.ReadToEndAsync();
            try
            {
                foreach (string nombre in new[] { "A1", "A2", "A3", "B1", "B2", "B3" })
                {
                    byte[] muestra = ProtectedData.Unprotect(File.ReadAllBytes(Path.Combine(carpeta, nombre + ".bir.dpapi")), null, DataProtectionScope.CurrentUser);
                    try
                    {
                        AnalizarBir(muestra);
                        var longitud = BitConverter.GetBytes((uint)muestra.Length);
                        proceso.StandardInput.BaseStream.Write(longitud, 0, longitud.Length);
                        proceso.StandardInput.BaseStream.Write(muestra, 0, muestra.Length);
                    }
                    finally { Array.Clear(muestra, 0, muestra.Length); }
                }
            }
            finally { proceso.StandardInput.Close(); }
            proceso.WaitForExit();
            if (proceso.ExitCode != 0) throw new Exception("El motor rechazo la evaluacion: " + errores.Result);
            var informe = Json.Deserialize<Dictionary<string, object>>(salida.Result);
            if (informe == null || !informe.ContainsKey("autoriza_login") || !object.Equals(informe["autoriza_login"], false)) throw new Exception("Informe de evaluacion invalido.");
            string destino = Path.Combine(carpeta, "evaluacion-" + DateTime.UtcNow.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N") + ".json");
            using (var archivo = new StreamWriter(new FileStream(destino, FileMode.CreateNew, FileAccess.Write, FileShare.None))) archivo.Write(salida.Result);
            Console.WriteLine(salida.Result);
            Console.WriteLine("Informe sin imagenes: " + destino);
            return 0;
        }
    }

    public static int ProbarCaptura(string configuration, string destino = null)
    {
        if (!new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator))
        {
            Console.WriteLine("Ejecuta la prueba desde PowerShell como administrador. Windows exige elevacion para capturar muestras.");
            return 2;
        }
        uint session = 0;
        IntPtr sample = IntPtr.Zero;
        try
        {
            var settings = Json.Deserialize<Dictionary<string, object>>(File.ReadAllText(configuration));
            Guid database = new Guid(Text(settings, "database"));
            uint unit = UnitId();
            int result = WinBioOpenSession(WinBioTypeFingerprint, WinBioPoolPrivate, WinBioFlagBasic | WinBioFlagRaw, new uint[] { unit }, new UIntPtr(1), ref database, out session);
            if (result < 0)
            {
                Console.WriteLine("No se pudo abrir la captura RAW del WA28: 0x" + result.ToString("X8"));
                return 3;
            }
            Console.WriteLine("Coloca un dedo en el WA28. Limite: 30 segundos. " + (destino == null ? "No se guarda la muestra." : "Se guardara cifrada para analizar su formato."));
            UIntPtr size;
            uint reject;
            using (var timer = new Timer(_ => WinBioCancel(session), null, 30000, Timeout.Infinite))
            {
                result = WinBioCaptureSample(session, 0, WinBioDataFlagRaw, out unit, out sample, out size, out reject);
            }
            if (result != 0)
            {
                Console.WriteLine("El controlador no entrego una muestra: 0x" + result.ToString("X8") + "; rechazo: " + reject);
                return 4;
            }
            if (sample == IntPtr.Zero || size.ToUInt64() == 0 || size.ToUInt64() > 4194304)
            {
                Console.WriteLine("El controlador devolvio una muestra vacia o de tamano inesperado.");
                return 5;
            }
            if (destino != null)
            {
                byte[] muestra = new byte[(int)size.ToUInt64()];
                try
                {
                    Marshal.Copy(sample, muestra, 0, muestra.Length);
                    GuardarMuestraProtegida(muestra, destino);
                }
                finally { Array.Clear(muestra, 0, muestra.Length); }
            }
            else Console.WriteLine("CAPTURA RAW DISPONIBLE: " + size.ToUInt64() + " bytes BIR. Muestra descartada.");
            Console.WriteLine("Esto confirma captura, no compatibilidad de plantillas ni identificacion entre PCs.");
            return 0;
        }
        catch (Exception error)
        {
            Console.WriteLine("No se pudo probar el lector: " + error.Message);
            return 6;
        }
        finally
        {
            if (sample != IntPtr.Zero) WinBioFree(sample);
            if (session != 0) WinBioCloseSession(session);
        }
    }

    static byte[] Key;
    static Guid Database;
    static string Station;
    static readonly string[] Origins = { "http://localhost:5100", "http://localhost:5150", "http://127.0.0.1:5100", "http://127.0.0.1:5150", "https://localhost:5100", "https://localhost:5150", "https://127.0.0.1:5100", "https://127.0.0.1:5150", "https://192.168.2.42:5100", "https://192.168.2.42:5150", "https://192.168.2.118:5000", "https://192.168.2.118:5050" };
    static readonly object Gate = new object();
    static readonly object SessionGate = new object();
    static readonly Dictionary<string, long> Cancelled = new Dictionary<string, long>();
    static uint ActiveSession;
    static string ActiveNonce, ActiveOrigin;
    static readonly HashSet<string> Used = new HashSet<string>();
    static readonly Queue<KeyValuePair<string, long>> UsedExpiry = new Queue<KeyValuePair<string, long>>();
    static JavaScriptSerializer Json { get { return new JavaScriptSerializer { MaxJsonLength = 16384 }; } }
    static int Touches;
    static volatile int IdentificationAttempt;
    static volatile string Instruction = "";
    static string State = "idle";
    static string OperationOrigin;
    static long Now { get { return DateTimeOffset.UtcNow.ToUnixTimeSeconds(); } }
    static string Sign(string value)
    {
        using (var hmac = new HMACSHA256(Key)) return BitConverter.ToString(hmac.ComputeHash(Encoding.UTF8.GetBytes(value))).Replace("-", "").ToLowerInvariant();
    }
    static bool Equal(string a, string b)
    {
        if (a == null || b == null || a.Length != b.Length) return false;
        int result = 0; for (int i = 0; i < a.Length; i++) result |= a[i] ^ b[i]; return result == 0;
    }
    static Dictionary<string, object> Decode(string value)
    {
        return Json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(Convert.FromBase64String(value)));
    }
    static string Text(Dictionary<string, object> value, string key)
    {
        return value.ContainsKey(key) && value[key] != null ? Convert.ToString(value[key]) : "";
    }
    static uint UnitId()
    {
        IntPtr pointer; UIntPtr count;
        Check(WinBioEnumBiometricUnits(8, out pointer, out count));
        try
        {
            uint? selected = null;
            for (int i = 0; i < (int)count.ToUInt64(); i++)
            {
                var unit = (Unit)Marshal.PtrToStructure(IntPtr.Add(pointer, i * Marshal.SizeOf(typeof(Unit))), typeof(Unit));
                if (unit.Id != 0 && !String.IsNullOrWhiteSpace(unit.Device))
                {
                    selected = unit.Id;
                    break;
                }
            }
            if (!selected.HasValue) throw new Exception("Windows no enumera un lector de huellas compatible. Comprueba el controlador biométrico y Windows Hello.");
            return selected.Value;
        }
        finally { WinBioFree(pointer); }
    }
    static void Check(int hr)
    {
        if (hr == unchecked((int)0x80098004)) throw new Exception("Se agotó el tiempo de lectura. Vuelve a intentarlo colocando el dedo registrado sobre el lector.");
        if (hr < 0) throw new Exception("El lector no pudo completar la operación (0x" + hr.ToString("X8") + "). Comprueba su configuración o vuelve a colocar el dedo.");
    }
    internal struct IdentificationResult
    {
        internal int Code;
        internal uint Unit, Reject;
        internal Identity Identity;
        internal byte Finger;
    }
    static string QualityInstruction(uint reject)
    {
        switch (reject)
        {
            case 1: case 2: case 3: case 4: return "Centra la yema del dedo sobre el sensor y apóyala por completo.";
            case 5: case 9: return "Mantén el dedo quieto sobre el sensor hasta que termine de leerlo.";
            case 6: return "Levanta completamente el dedo y vuelve a apoyarlo.";
            case 7: case 10: return "La muestra no tiene suficiente calidad. Limpia el sensor y vuelve a apoyar el mismo dedo.";
            case 8: return "Apoya el dedo recto sobre el sensor, sin girarlo demasiado.";
            default: return "Levanta completamente el dedo y vuelve a apoyar uno de tus índices registrados.";
        }
    }
    internal static IdentificationResult IdentifyWithRetries(Func<IdentificationResult> read, Action pause)
    {
        for (int attempt = 1; attempt <= 3; attempt++)
        {
            IdentificationAttempt = attempt;
            var result = read();
            if (result.Code == 0) return result;
            if (result.Code != unchecked((int)0x80098003) && result.Code != unchecked((int)0x80098008))
            {
                Check(result.Code);
                throw new Exception("El lector no confirmó la identificación. Vuelve a intentarlo.");
            }
            Instruction = result.Code == unchecked((int)0x80098008) ? QualityInstruction(result.Reject)
                : "No coincidió esta lectura. Levanta el dedo, cambia ligeramente el apoyo y vuelve a colocar un índice registrado.";
            if (attempt < 3) pause();
        }
        throw new Exception("No se reconoció la huella tras tres lecturas. Usa el índice derecho o izquierdo registrado. Si persiste, vuelve a capturar ambas huellas desde Editar usuario.");
    }
    static uint Open()
    {
        uint session;
        int hr = WinBioOpenSession(8, 2, 0x00010000, new uint[] { UnitId() }, new UIntPtr(1), ref Database, out session);
        if (hr < 0) throw new Exception("El lector está conectado pero su registro privado aún no está disponible (0x" + hr.ToString("X8") + ").");
        return session;
    }
    static void CheckCancelled(string nonce)
    {
        lock (SessionGate) { if (Cancelled.ContainsKey(nonce)) throw new OperationCanceledException("Lectura cancelada."); }
    }
    static void CancelTicket(Dictionary<string, object> request, string origin)
    {
        var ticket = (Dictionary<string, object>)request["ticket"];
        string raw = Text(ticket, "datos");
        if (!Equal(Sign("ticket." + raw), Text(ticket, "firma"))) throw new Exception("Cancelación no autorizada.");
        var command = Decode(raw);
        string operation = Text(command, "operacion"), nonce = Text(command, "id");
        long expires = Convert.ToInt64(command["exp"]);
        Guid id;
        if (!Guid.TryParse(nonce, out id) || expires < Now || expires > Now + 610 || Text(command, "origen") != origin
            || Text(command, "estacion") != Station || (operation != "login-clinico" && operation != "login-contable"))
            throw new Exception("Cancelación no autorizada.");
        lock (SessionGate)
        {
            foreach (var expired in Cancelled.Where(entry => entry.Value < Now).Select(entry => entry.Key).ToArray()) Cancelled.Remove(expired);
            Cancelled[nonce] = expires;
            if (ActiveSession != 0 && ActiveNonce == nonce && ActiveOrigin == origin) WinBioCancel(ActiveSession);
        }
    }
    static object Capture(Dictionary<string, object> request, string origin)
    {
        var ticket = (Dictionary<string, object>)request["ticket"];
        string raw = Text(ticket, "datos");
        if (!Equal(Sign("ticket." + raw), Text(ticket, "firma"))) throw new Exception("Solicitud de captura no autorizada.");
        var command = Decode(raw);
        long expires = Convert.ToInt64(command["exp"]);
        if (expires < Now || expires > Now + 610 || Text(command, "origen") != origin || Text(command, "estacion") != Station)
            throw new Exception("La solicitud de captura venció o pertenece a otro equipo.");
        string operation = Text(command, "operacion");
        if (operation != "registrar" && operation != "login-clinico" && operation != "login-contable") throw new Exception("Operación no autorizada.");
        string nonce = Text(command, "id");
        Guid nonceId;
        if (!Guid.TryParse(nonce, out nonceId)) throw new Exception("Solicitud inválida.");
        while (UsedExpiry.Count > 0 && UsedExpiry.Peek().Value < Now) Used.Remove(UsedExpiry.Dequeue().Key);
        if (Used.Contains(nonce)) throw new Exception("La solicitud ya fue utilizada.");
        Used.Add(nonce); UsedExpiry.Enqueue(new KeyValuePair<string, long>(nonce, expires));
        CheckCancelled(nonce);
        byte finger = 0;
        if (operation == "registrar")
        {
            finger = Convert.ToByte(request["dedo"]);
            if (finger < 1 || finger > 10) throw new Exception("Selecciona un dedo válido.");
        }
        uint session = Open();
        bool enrolling = false;
        try
        {
            lock (SessionGate)
            {
                CheckCancelled(nonce);
                ActiveSession = session; ActiveNonce = nonce; ActiveOrigin = origin;
            }
            using (var timer = new Timer(_ => { lock (SessionGate) { if (ActiveSession == session && ActiveNonce == nonce) WinBioCancel(session); } }, null, operation == "registrar" ? 240000 : 90000, Timeout.Infinite))
            {
                Identity identity; byte isNew = 0; uint reject;
                if (operation == "registrar")
                {
                    Check(WinBioEnrollBegin(session, finger, UnitId())); enrolling = true;
                    Touches = 0; State = "capturing"; Instruction = "Apoya y levanta el mismo dedo. El lector necesita varias muestras para completar la huella.";
                    for (int attempts = 0; ; attempts++)
                    {
                        if (attempts >= 40) throw new Exception("No se obtuvo una captura suficiente. Vuelve a intentarlo.");
                        int hr = WinBioEnrollCapture(session, out reject);
                        if (hr == 0) { Interlocked.Increment(ref Touches); break; }
                        if (hr == 0x00090001) { Interlocked.Increment(ref Touches); Instruction = "Muestra recibida. Levanta el dedo por completo y vuelve a apoyarlo con una ligera variación."; continue; }
                        if (hr == unchecked((int)0x80098008)) { Instruction = QualityInstruction(reject); continue; }
                        Check(hr);
                    }
                    State = "saving"; Instruction = "Muestras completas. Guardando la huella en este equipo…";
                    Check(WinBioEnrollCommit(session, out identity, out isNew)); enrolling = false;
                }
                else
                {
                    State = "identifying"; Instruction = "Coloca un índice registrado sobre el lector y mantenlo quieto hasta completar la lectura.";
                    var match = IdentifyWithRetries(() => {
                        var reading = new IdentificationResult();
                        reading.Code = WinBioIdentify(session, out reading.Unit, out reading.Identity, out reading.Finger, out reading.Reject);
                        return reading;
                    }, () => Thread.Sleep(1000));
                    identity = match.Identity; finger = match.Finger;
                }
                if (identity.Type != 2) throw new Exception("El lector devolvió una identidad de Windows y no una huella del hospital.");
                CheckCancelled(nonce);
                if (expires < Now) throw new Exception("La solicitud venció. Vuelve a capturar.");
                var result = new Dictionary<string, object> { { "ticket", ticket }, { "identidad", identity.Value.ToString() }, { "dedo", finger }, { "nuevo", isNew != 0 } };
                string data = Convert.ToBase64String(Encoding.UTF8.GetBytes(Json.Serialize(result)));
                return new { datos = data, firma = Sign("resultado." + data) };
            }
        }
        finally
        {
            if (enrolling) WinBioEnrollDiscard(session);
            lock (SessionGate)
            {
                if (ActiveSession == session) { ActiveSession = 0; ActiveNonce = null; ActiveOrigin = null; }
                Cancelled.Remove(nonce);
                WinBioCloseSession(session);
            }
            State = "idle"; Touches = 0; IdentificationAttempt = 0; Instruction = "";
        }
    }
    static void Respond(HttpListenerContext context, object value, int code)
    {
        var response = context.Response;
        try {
        response.StatusCode = code;
        response.ContentType = "application/json; charset=utf-8";
        response.Headers["Cache-Control"] = "no-store";
        byte[] bytes = Encoding.UTF8.GetBytes(Json.Serialize(value));
        response.ContentLength64 = bytes.Length;
        response.OutputStream.Write(bytes, 0, bytes.Length);
        } catch (HttpListenerException) { } catch (IOException) { } catch (ObjectDisposedException) { }
        finally { try { response.Close(); } catch (ObjectDisposedException) { } catch (HttpListenerException) { } catch (IOException) { } }
    }
    static void Handle(HttpListenerContext context)
    {
        string origin = context.Request.Headers["Origin"];
        if (!Origins.Contains(origin)) { Respond(context, new { message = "Origen no autorizado." }, 403); return; }
        context.Response.Headers["Access-Control-Allow-Origin"] = origin;
        context.Response.Headers["Vary"] = "Origin";
        context.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
        context.Response.Headers["Access-Control-Allow-Headers"] = "Content-Type";
        context.Response.Headers["Access-Control-Allow-Private-Network"] = "true";
        if (context.Request.HttpMethod == "OPTIONS") { Respond(context, new { }, 200); return; }
        string path = context.Request.Url.AbsolutePath.Substring("/hme".Length);
        if (path == "/cancelar" && context.Request.HttpMethod == "POST")
        {
            try
            {
                if (context.Request.ContentLength64 < 1 || context.Request.ContentLength64 > 16384 || context.Request.ContentType == null || !context.Request.ContentType.StartsWith("application/json")) throw new Exception("Formato inválido.");
                string body; using (var reader = new StreamReader(context.Request.InputStream, Encoding.UTF8)) body = reader.ReadToEnd();
                CancelTicket(Json.Deserialize<Dictionary<string, object>>(body), origin);
                Respond(context, new { cancelada = true }, 200);
            }
            catch (Exception e) { Respond(context, new { message = e.Message }, 403); }
            return;
        }
        if (path == "/estado" && context.Request.HttpMethod == "GET")
        {
            if (Monitor.TryEnter(Gate))
            {
                try { uint s = Open(); WinBioCloseSession(s); Respond(context, new { disponible = true, estado = State, capturas = Touches }, 200); }
                catch (Exception e) { Respond(context, new { disponible = false, message = e.Message }, 200); }
                finally { Monitor.Exit(Gate); }
            }
            else { Respond(context, new { disponible = true, estado = OperationOrigin == origin ? State : "busy", capturas = OperationOrigin == origin ? Touches : 0,
                intento = OperationOrigin == origin ? IdentificationAttempt : 0, indicacion = OperationOrigin == origin ? Instruction : "El lector está ocupado." }, 200); }
            return;
        }
        if (path != "/capturar" || context.Request.HttpMethod != "POST") { Respond(context, new { message = "Ruta no disponible." }, 404); return; }
        if (!Monitor.TryEnter(Gate)) { Respond(context, new { message = "El lector está ocupado. Espera a que termine la captura." }, 409); return; }
        try
        {
            if (context.Request.ContentLength64 < 1 || context.Request.ContentLength64 > 16384 || context.Request.ContentType == null || !context.Request.ContentType.StartsWith("application/json")) throw new Exception("Formato de solicitud no válido.");
            string body; using (var reader = new StreamReader(context.Request.InputStream, Encoding.UTF8)) body = reader.ReadToEnd();
            OperationOrigin = origin;
            var request = Json.Deserialize<Dictionary<string, object>>(body);
            Respond(context, Capture(request, origin), 200);
        }
        catch (Exception e) { Respond(context, new { message = e.Message }, 422); }
        finally { OperationOrigin = null; State = "idle"; Monitor.Exit(Gate); }
    }
    public static void Main(string[] args)
    {
        if (args.Length == 2 && args[0] == "--comparar-muestras")
        {
            try { Environment.ExitCode = CompararMuestras(args[1]); }
            catch (Exception error) { Console.Error.WriteLine("No se pudo evaluar: " + error.Message); Environment.ExitCode = 1; }
            return;
        }
        if (args.Length == 3 && args[0] == "--guardar-muestra")
        {
            Environment.ExitCode = ProbarCaptura(args[1], args[2]);
            return;
        }
        if (args.Length == 2 && args[0] == "--probar-captura")
        {
            Environment.ExitCode = ProbarCaptura(args[1]);
            return;
        }
        if (args.Length != 1) throw new Exception("Falta la configuración local de biometría.");
        var settings = Json.Deserialize<Dictionary<string, object>>(File.ReadAllText(args[0]));
        var protection = Text(settings, "proteccion") == "LocalMachine" ? DataProtectionScope.LocalMachine : DataProtectionScope.CurrentUser;
        Key = ProtectedData.Unprotect(Convert.FromBase64String(Text(settings, "clave")), null, protection);
        Database = new Guid(Text(settings, "database")); Station = Text(settings, "estacion");
        if (Key.Length < 32) throw new Exception("Clave biométrica inválida.");
        var listener = new HttpListener(); listener.Prefixes.Add("http://127.0.0.1:17864/hme/"); listener.Start();
        while (true) { var context = listener.GetContext(); ThreadPool.QueueUserWorkItem(_ => Handle(context)); }
    }
}
