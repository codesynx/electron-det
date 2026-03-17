// Only build native addon on Windows — skip on other platforms
if (process.platform !== "win32") {
  console.log("[native] Skipping native addon build (not Windows)");
  process.exit(0);
}

const { execSync } = require("child_process");
try {
  execSync("node-gyp rebuild", { stdio: "inherit", cwd: __dirname + "/.." });
} catch (err) {
  console.warn("[native] Build failed — stealth features will be unavailable:", err.message);
  process.exit(0); // Don't fail the install
}
