// Portable Windows edition. The Edge app window runs the released Unity WebGL player.
// Build with the .NET Framework 4.x compiler from Windows. No elevation or URL ACLs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Crumbdown")]
[assembly: AssemblyProduct("Crumbdown")]
[assembly: AssemblyCompany("Pyramid")]
[assembly: AssemblyFileVersion("0.1.0.4")]
[assembly: AssemblyVersion("0.1.0.4")]

internal static class Crumbdown
{
    const int Port = 43865;
    const string Host = "127.0.0.1:43865";
    const string Origin = "http://" + Host;
    static readonly string Root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Game");
    static readonly TcpListener Server = new TcpListener(IPAddress.Loopback, Port);
    static readonly ManualResetEvent Started = new ManualResetEvent(false);
    static int windows;
    static int connections;

    // Match the exact release files. No filesystem paths come directly from a request.
    // build.ps1 reads this same manifest to keep the ZIP and the server in sync.
    static readonly string[] Files = {
        "race.html",
        "auth-callback.html",
        "Credits.txt",
        "Build/Browser.loader.js",
        "Build/Browser.data.unityweb",
        "Build/Browser.framework.js.unityweb",
        "Build/Browser.wasm.unityweb",
        "StreamingAssets/CloseEnough/Intro.mp4",
        "StreamingAssets/CloseEnough/LastCrumb.wav",
        "StreamingAssets/CloseEnough/Overtone.wav",
        "StreamingAssets/CloseEnough/SugarFall.wav",
        "StreamingAssets/CloseEnough/SugarRun/alternate_clearance.json",
        "StreamingAssets/CloseEnough/SugarRun/cameras.json",
        "StreamingAssets/CloseEnough/SugarRun/landscape.sgs",
        "StreamingAssets/CloseEnough/SugarRun/meshes.json",
        "StreamingAssets/CloseEnough/SugarRun/relocate.json",
        "TemplateData/crumbdown.svg",
        "TemplateData/fullscreen-button.png",
        "TemplateData/icon.png",
        "TemplateData/progress-bar-empty-dark.png",
        "TemplateData/progress-bar-full-dark.png",
        "TemplateData/style.css",
        "TemplateData/unity-logo-dark.png",
        "TemplateData/unity-logo-title-footer.png",
    };
    static readonly string[] Notices = {
        "legal.html",
        "privacy.html",
        "terms.html",
        "legal.css",
    };
    static readonly Dictionary<string, string> Assets = new Dictionary<string, string>(StringComparer.Ordinal);
    static void Register(string[] entries, bool optional)
    {
        foreach (string name in entries)
        {
            string file = Path.Combine(Root, name.Replace('/', Path.DirectorySeparatorChar));
            if (!File.Exists(file) || new FileInfo(file).Length == 0)
            {
                if (optional) continue;
                throw new IOException("Extract the entire ZIP into one folder, then double-click Crumbdown.exe. Missing game file: " + name);
            }
            Assets.Add("/" + name, file);
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool headless = args.Length == 1 && args[0] == "--serve-only";
        try
        {
            Register(Files, false);
            Register(Notices, true);
            Server.ExclusiveAddressUse = true;
            try { Server.Start(24); }
            catch (SocketException) { throw new IOException("Close the other copy of Crumbdown and try again. Local port " + Port + " is unavailable."); }
            if (headless) Listen();
            else
            {
                var thread = new Thread(Listen);
                thread.IsBackground = true;
                thread.Start();
                Launch();
            }
            return 0;
        }
        catch (Exception e)
        {
            if (headless) Console.Error.WriteLine(e.Message);
            else MessageBox.Show(e.Message, "Crumbdown", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 1;
        }
        finally { Server.Stop(); }
    }

    static void Launch()
    {
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string edge = null;
        foreach (string folder in new[] {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            local })
        {
            if (String.IsNullOrEmpty(folder)) continue;
            string candidate = Path.Combine(folder, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(candidate)) { edge = candidate; break; }
        }
        if (edge == null) throw new IOException("This edition requires Microsoft Edge. You can also play Crumbdown in your desktop browser on the game website.");
        if (String.IsNullOrEmpty(local)) throw new IOException("Windows could not locate your local profile for game saves.");
        string profile = Path.Combine(local, @"Pyramid\Crumbdown\Edge");
        Directory.CreateDirectory(profile);
        var info = new ProcessStartInfo(edge, "--no-first-run --disable-background-mode --user-data-dir=\"" +
            profile + "\" --app=" + Origin + "/race.html") { UseShellExecute = false };
        using (var browser = Process.Start(info))
        {
            // Edge can forward a launch to an existing process. Track the actual page
            // lifetime instead of killing the browser or waiting on its process ID.
            if (!Started.WaitOne(90000)) throw new IOException("The game window did not open in Microsoft Edge. Close it and try again, or play from the website.");
            int idle = 0;
            while (idle < 8)
            {
                Thread.Sleep(1000);
                idle = Interlocked.CompareExchange(ref windows, 0, 0) > 0 ? 0 : idle + 1;
            }
        }
    }

    static void Listen()
    {
        while (true)
        {
            TcpClient client;
            try { client = Server.AcceptTcpClient(); }
            catch (SocketException) { return; }
            catch (ObjectDisposedException) { return; }
            if (Interlocked.Increment(ref connections) > 32)
            {
                client.Close();
                Interlocked.Decrement(ref connections);
                continue;
            }
            ThreadPool.QueueUserWorkItem(Handle, client);
        }
    }

    static void Handle(object state)
    {
        using (var client = (TcpClient)state)
        {
            try
            {
                client.ReceiveTimeout = 10000;
                client.SendTimeout = 30000;
                using (NetworkStream stream = client.GetStream()) Serve(stream, client.Client);
            }
            catch (IOException) {} // Aborted requests are normal when seeking or closing.
            catch (SocketException) {}
            catch (ObjectDisposedException) {}
            catch (UnauthorizedAccessException) {}
            finally { Interlocked.Decrement(ref connections); }
        }
    }

    static void Write(Stream output, string value)
    {
        byte[] bytes = Encoding.ASCII.GetBytes(value);
        output.Write(bytes, 0, bytes.Length);
    }

    static void Empty(Stream stream, string status, string extra = "")
    {
        Write(stream, "HTTP/1.1 " + status + "\r\nConnection: close\r\nContent-Length: 0\r\n" + extra + "\r\n");
    }

    static string Mime(string path)
    {
        if (path.EndsWith(".wasm.unityweb", StringComparison.Ordinal)) return "application/wasm";
        if (path.EndsWith(".js.unityweb", StringComparison.Ordinal)) return "application/javascript";
        switch (Path.GetExtension(path))
        {
            case ".html": return "text/html; charset=utf-8";
            case ".txt": return "text/plain; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".js": return "application/javascript";
            case ".json": return "application/json";
            case ".svg": return "image/svg+xml";
            case ".png": return "image/png";
            case ".wav": return "audio/wav";
            case ".mp4": return "video/mp4";
            default: return "application/octet-stream";
        }
    }

    static bool ByteRange(string value, long size, out long start, out long end)
    {
        start = 0;
        end = size - 1;
        if (!value.StartsWith("bytes=", StringComparison.OrdinalIgnoreCase)) return false;
        string[] pair = value.Substring(6).Split('-');
        if (pair.Length != 2) return false;
        if (pair[0].Length == 0)
        {
            long suffix;
            if (!Int64.TryParse(pair[1], NumberStyles.None, CultureInfo.InvariantCulture, out suffix) || suffix == 0) return false;
            start = Math.Max(0, size - suffix);
            return true;
        }
        if (!Int64.TryParse(pair[0], NumberStyles.None, CultureInfo.InvariantCulture, out start)) return false;
        if (pair[1].Length > 0 && !Int64.TryParse(pair[1], NumberStyles.None, CultureInfo.InvariantCulture, out end)) return false;
        end = Math.Min(end, size - 1);
        return start <= end;
    }

    static void Serve(Stream stream, Socket socket)
    {
        var buffer = new byte[16384];
        int used = 0;
        string request = null;
        while (used < buffer.Length)
        {
            int count = stream.Read(buffer, used, buffer.Length - used);
            if (count == 0) return;
            used += count;
            string text = Encoding.ASCII.GetString(buffer, 0, used);
            int stop = text.IndexOf("\r\n\r\n", StringComparison.Ordinal);
            if (stop >= 0) { request = text.Substring(0, stop); break; }
        }
        if (request == null) { Empty(stream, "431 Request Header Fields Too Large"); return; }
        string[] lines = request.Split(new[] { "\r\n" }, StringSplitOptions.None);
        string[] first = lines[0].Split(' ');
        if (first.Length != 3) { Empty(stream, "400 Bad Request"); return; }
        if (first[0] != "GET" && first[0] != "HEAD") { Empty(stream, "405 Method Not Allowed", "Allow: GET, HEAD\r\n"); return; }
        string host = null, range = null;
        for (int i = 1; i < lines.Length; i++)
        {
            int colon = lines[i].IndexOf(':');
            if (colon <= 0) { Empty(stream, "400 Bad Request"); return; }
            string key = lines[i].Substring(0, colon).Trim().ToLowerInvariant();
            string value = lines[i].Substring(colon + 1).Trim();
            if (key == "host")
            {
                if (host != null) { Empty(stream, "400 Bad Request"); return; }
                host = value;
            }
            if (key == "range") range = value;
            if ((key == "origin" && value != Origin) || (key == "sec-fetch-site" && value == "cross-site"))
            { Empty(stream, "403 Forbidden"); return; }
        }
        if (host != Host) { Empty(stream, "403 Forbidden"); return; }
        string path = first[1].Split('?')[0];
        if (path == "/") { Empty(stream, "302 Found", "Location: /race.html\r\n"); return; }
        if (path == "/window" && first[0] == "GET")
        {
            Write(stream, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
            Interlocked.Increment(ref windows);
            Started.Set();
            try
            {
                do { Write(stream, ": open\n\n"); }
                while (!socket.Poll(2000000, SelectMode.SelectRead));
            }
            finally { Interlocked.Decrement(ref windows); }
            return;
        }
        string file;
        if (!Assets.TryGetValue(path, out file)) { Empty(stream, "404 Not Found"); return; }
        using (FileStream input = File.OpenRead(file))
        {
            long size = input.Length, start = 0, end = size - 1;
            bool gzip = path.EndsWith(".unityweb", StringComparison.Ordinal);
            bool partial = !gzip && range != null;
            if (partial && !ByteRange(range, size, out start, out end))
            { Empty(stream, "416 Range Not Satisfiable", "Content-Range: bytes */" + size + "\r\n"); return; }
            long bytes = end - start + 1;
            Write(stream, "HTTP/1.1 " + (partial ? "206 Partial Content" : "200 OK") +
                "\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer" +
                "\r\nCache-Control: no-store\r\nContent-Type: " + Mime(path) + "\r\nContent-Length: " + bytes + "\r\n" +
                (gzip ? "Content-Encoding: gzip\r\n" : "Accept-Ranges: bytes\r\n") +
                (partial ? "Content-Range: bytes " + start + "-" + end + "/" + size + "\r\n" : "") + "\r\n");
            if (first[0] == "HEAD") return;
            input.Position = start;
            while (bytes > 0)
            {
                int count = input.Read(buffer, 0, (int)Math.Min(bytes, buffer.Length));
                if (count == 0) break;
                stream.Write(buffer, 0, count);
                bytes -= count;
            }
        }
    }
}
