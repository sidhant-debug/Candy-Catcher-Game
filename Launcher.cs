using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;

class Launcher {
    [STAThread]
    static void Main() {
        try {
            Assembly assembly = Assembly.GetExecutingAssembly();
            
            // Find the resource matching main.py
            string resourceName = null;
            foreach (string name in assembly.GetManifestResourceNames()) {
                if (name.EndsWith("main.py")) {
                    resourceName = name;
                    break;
                }
            }

            if (resourceName == null) {
                System.Windows.Forms.MessageBox.Show(
                    "Error: Could not locate the embedded game resource (main.py).\n" +
                    "Make sure it was compiled with the /resource:main.py flag.", 
                    "Candy Catcher Launcher Error", 
                    System.Windows.Forms.MessageBoxButtons.OK, 
                    System.Windows.Forms.MessageBoxIcon.Error
                );
                return;
            }

            // Create a unique temporary directory
            string tempDir = Path.Combine(Path.GetTempPath(), "CandyCatcher_" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(tempDir);
            string scriptPath = Path.Combine(tempDir, "main.py");

            // Extract main.py
            using (Stream stream = assembly.GetManifestResourceStream(resourceName))
            using (FileStream fileStream = new FileStream(scriptPath, FileMode.Create)) {
                stream.CopyTo(fileStream);
            }

            // Prepare process start info
            ProcessStartInfo startInfo = new ProcessStartInfo();
            // Use pythonw.exe to run python scripts without a console window
            startInfo.FileName = "pythonw.exe";
            startInfo.Arguments = "\"" + scriptPath + "\"";
            startInfo.WorkingDirectory = tempDir;
            startInfo.UseShellExecute = false;
            startInfo.CreateNoWindow = true;

            Process process = null;
            try {
                process = Process.Start(startInfo);
            } catch {
                // If pythonw.exe is not directly in PATH, try standard python.exe
                startInfo.FileName = "python.exe";
                try {
                    process = Process.Start(startInfo);
                } catch (Exception ex) {
                    System.Windows.Forms.MessageBox.Show(
                        "Could not launch the Python script.\n" +
                        "Please verify that Python is installed and added to your system PATH.\n\n" +
                        "Details: " + ex.Message, 
                        "Launch Failed", 
                        System.Windows.Forms.MessageBoxButtons.OK, 
                        System.Windows.Forms.MessageBoxIcon.Warning
                    );
                    // Cleanup temp files immediately
                    try { Directory.Delete(tempDir, true); } catch {}
                    return;
                }
            }

            // Start an asynchronous cleanup thread to clean up temp files once the game closes
            if (process != null) {
                Thread cleanupThread = new Thread(() => {
                    try {
                        process.WaitForExit();
                        // Give it a brief moment to release locks, then delete directory
                        Thread.Sleep(500);
                        if (Directory.Exists(tempDir)) {
                            Directory.Delete(tempDir, true);
                        }
                    } catch {}
                });
                cleanupThread.IsBackground = true;
                cleanupThread.Start();
            }

        } catch (Exception ex) {
            System.Windows.Forms.MessageBox.Show(
                "A critical exception occurred inside the launcher:\n" + ex.Message, 
                "Critical Error", 
                System.Windows.Forms.MessageBoxButtons.OK, 
                System.Windows.Forms.MessageBoxIcon.Error
            );
        }
    }
}
