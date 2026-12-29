using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class GuiyuWindow : Form {
    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr handle);
    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    private readonly WebView2 browser = new WebView2 { Dock = DockStyle.Fill };
    private readonly string url;
    private readonly Process parent;
    private readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 400 };
    private readonly EventWaitHandle wake;

    private GuiyuWindow(string address, Process owner, EventWaitHandle signal) {
        url = address;
        parent = owner;
        wake = signal;
        Text = "归羽鸽档";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1190, area.Width), Math.Min(850, area.Height));
        MinimumSize = new Size(420, 480);
        Controls.Add(browser);
        timer.Tick += delegate {
            if (parent.HasExited) { Close(); return; }
            if (wake.WaitOne(0)) {
                if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
                SetForegroundWindow(Handle);
            }
        };
        timer.Start();
    }
    private bool exporting;

    private async void ExportData(string csv = null) {
        if (exporting) return;
        exporting = true;
        string name = "Guiyu-" + DateTime.Now.ToString("yyyy-MM-dd-HHmmss") + (csv == null ? ".json" : ".csv");
        string destination = null;
        bool triedLocal = false;
        try {
            while (!IsDisposed) {
                string temp = null;
                try {
                    if (destination == null) {
                        var downloads = Microsoft.Win32.Registry.GetValue(
                            @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders",
                            "{374DE290-123F-4565-9164-39C4925E467B}", null) as string;
                        if (String.IsNullOrEmpty(downloads))
                            downloads = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
                        destination = Path.Combine(downloads, name);
                    }
                    temp = Path.Combine(Path.GetDirectoryName(destination), Path.GetRandomFileName());
                    if (csv != null) {
                        using (var writer = new StreamWriter(temp, false, new System.Text.UTF8Encoding(false)))
                            await writer.WriteAsync(csv);
                    } else using (var client = new System.Net.WebClient()) {
                        client.Proxy = null;
                        await client.DownloadFileTaskAsync(new Uri(url + "api/export"), temp);
                    }
                    // Publish only a complete file and never replace an existing export.
                    File.Move(temp, destination);
                    temp = null;
                    if (!IsDisposed) browser.CoreWebView2.PostWebMessageAsString("saved:" + (csv == null ? "全部档案和照片已保存到\n" : "CSV 基本档案已保存到\n") + destination);
                    return;
                } catch (Exception) {
                    if (IsDisposed) return;
                    if (!triedLocal) {
                        triedLocal = true;
                        try {
                            string local = Environment.GetEnvironmentVariable("LOCALAPPDATA") ??
                                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                            string folder = Directory.CreateDirectory(Path.Combine(local, "Guiyu", "Exports")).FullName;
                            destination = Path.Combine(folder, name);
                            continue;
                        } catch (IOException) {} catch (UnauthorizedAccessException) {}
                    }
                    browser.CoreWebView2.PostWebMessageAsString("failed:无法导出，请检查空间或另选位置。");
                    using (var dialog = new SaveFileDialog()) {
                        dialog.Title = "保存失败，请选择其他位置或文件名";
                        dialog.Filter = csv == null ? "JSON 文件 (*.json)|*.json" : "CSV 文件 (*.csv)|*.csv";
                        dialog.FileName = name;
                        dialog.InitialDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                        dialog.FileOk += (sender, e) => {
                            if (File.Exists(dialog.FileName)) {
                                e.Cancel = true;
                                MessageBox.Show(this, "文件已存在，请换一个文件名。", Text);
                            }
                        };
                        dialog.OverwritePrompt = false;
                        if (dialog.ShowDialog(this) != DialogResult.OK) return;
                        destination = dialog.FileName;
                    }
                } finally {
                    if (temp != null) try { File.Delete(temp); } catch (IOException) {} catch (UnauthorizedAccessException) {}
                }
            }
        } finally {
            exporting = false;
        }
    }

    protected override async void OnShown(EventArgs e) {
        base.OnShown(e);
        try {
            string profile = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Guiyu", "WebView2");
            Directory.CreateDirectory(profile);
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            if (IsDisposed) return;
            await browser.EnsureCoreWebView2Async(env);
            if (IsDisposed) return;
            var core = browser.CoreWebView2;
            core.NewWindowRequested += (s, a) => a.Handled = true;
            core.NavigationStarting += (s, a) => a.Cancel = !a.Uri.StartsWith(url, StringComparison.Ordinal);
            core.Settings.IsStatusBarEnabled = false;
            core.WebMessageReceived += (s, a) => {
                if (a.Source == url && a.WebMessageAsJson == "\"export-json\"")
                    ExportData();
                if (a.Source == url && a.WebMessageAsJson.StartsWith("\"csv:",StringComparison.Ordinal))
                    ExportData(a.TryGetWebMessageAsString().Substring(4));
                if (a.Source == url && a.WebMessageAsJson == "\"backup-folder\"") {
                    using (var picker = new FolderBrowserDialog()) {
                        picker.Description = "选择自动备份副本目录";
                        if (picker.ShowDialog(this) == DialogResult.OK) {
                            try {
                                File.WriteAllText(Path.Combine(Path.GetDirectoryName(profile),"backup-folder.txt"),picker.SelectedPath);
                                core.PostWebMessageAsString("backup-folder");
                            } catch (Exception) { core.PostWebMessageAsString("failed:无法使用该备份目录，请重新选择"); }
                        }
                    }
                }
            };
            core.Navigate(url);
        } catch (Exception ex) {
            if (!IsDisposed) {
                MessageBox.Show(this, "请安装或修复 Microsoft Edge WebView2 运行时。\n" + ex.Message, Text);
                Close();
            }
        }
    }
    protected override void OnFormClosed(FormClosedEventArgs e) {
        timer.Dispose();
        browser.Dispose();
        base.OnFormClosed(e);
    }
    [STAThread]
    static void Main(string[] args) {
        if (args.Length != 2) return;
        bool first;
        using (var signal = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\Guiyu.PigeonBook.Activate", out first)) {
            if (!first) { signal.Set(); return; }
            SetProcessDPIAware();
            Application.EnableVisualStyles();
            using (var owner = Process.GetProcessById(int.Parse(args[1])))
            using (var window = new GuiyuWindow(args[0], owner, signal))
                Application.Run(window);
        }
    }
}
