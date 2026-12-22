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
