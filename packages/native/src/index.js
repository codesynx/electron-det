// Load the native addon — only works on Windows, gracefully fails elsewhere.
let native = null;

try {
  native = require("../build/Release/det_native.node");
} catch {
  try {
    native = require("../build/Debug/det_native.node");
  } catch {
    // Not on Windows or addon not built — provide stubs
    native = {
      setWindowDisplayAffinity: () => false,
      setProcessTitle: () => false,
    };
  }
}

module.exports = native;
