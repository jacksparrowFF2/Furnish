using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

internal static class FurnishLauncher
{
    private const string Bundle = "Furnish-windows-x64";

    [STAThread]
    private static int Main()
    {
        try
        {
            AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
            AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
            var assembly = Assembly.GetExecutingAssembly();
            var version = assembly.GetName().Version.ToString(3);
            var local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (String.IsNullOrEmpty(local) || !Path.IsPathRooted(local))
                throw new IOException("Windows 本地应用数据目录不可用。");
            var versionRoot = Path.Combine(local, "Furnish", "Standalone", version);
            var root = Path.Combine(versionRoot, Bundle);
            if (!Directory.Exists(root))
                Install(assembly, versionRoot, root);
            var exe = Path.Combine(root, "Furnish.exe");
            if (!File.Exists(exe) || !File.Exists(Path.Combine(root, "resources", "app", "main.cjs")))
                throw new IOException("Furnish 程序目录不完整。请保留 projects 下的方案文件。\n" + root);

            using (Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = root, UseShellExecute = false })) { }
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error);
            MessageBox.Show(error.Message, "Furnish 无法启动", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    private static void Install(Assembly assembly, string versionRoot, string root)
    {
        Directory.CreateDirectory(versionRoot);
        var staging = Path.Combine(versionRoot, ".extract-" + Guid.NewGuid().ToString("N"));
        try
        {
            using (var payload = assembly.GetManifestResourceStream("Furnish.Payload.zip"))
            using (var archive = new ZipArchive(payload, ZipArchiveMode.Read))
            {
                var prefix = Path.GetFullPath(staging) + Path.DirectorySeparatorChar;
                foreach (var entry in archive.Entries)
                {
                    // Win32 device paths require backslashes. Normalize and check containment first.
                    var relative = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                    var target = Path.GetFullPath(Path.Combine(staging, relative));
                    if (!target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                        throw new IOException("Furnish 安装包包含无效路径。");
                    if (relative.EndsWith("\\", StringComparison.Ordinal))
                    {
                        Directory.CreateDirectory(ExtendedPath(target));
                        continue;
                    }
                    Directory.CreateDirectory(ExtendedPath(Path.GetDirectoryName(target)));
                    entry.ExtractToFile(ExtendedPath(target));
                }
            }

            var candidate = Path.Combine(staging, Bundle);
            if (!File.Exists(Path.Combine(candidate, "Furnish.exe")) ||
                !File.Exists(Path.Combine(candidate, "resources", "app", "main.cjs")))
                throw new IOException("Furnish 安装文件不完整。");

            // Publish only the fully extracted tree. A concurrent launcher may have won the move.
            try { Directory.Move(candidate, root); }
            catch (IOException) { if (!Directory.Exists(root)) throw; }
        }
        finally
        {
            if (Directory.Exists(staging))
                Directory.Delete(ExtendedPath(staging), true);
        }
    }

    private static string ExtendedPath(string path)
    {
        path = Path.GetFullPath(path);
        if (path.StartsWith(@"\\?\", StringComparison.Ordinal))
            return path;
        if (path.StartsWith(@"\\", StringComparison.Ordinal))
            return @"\\?\UNC\" + path.Substring(2);
        return @"\\?\" + path;
    }
}
