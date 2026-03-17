import type { ForgeConfig } from "@electron-forge/shared-types";
import { VitePlugin } from "@electron-forge/plugin-vite";

const config: ForgeConfig = {
  packagerConfig: {
    name: "DisplayColorCalibration",
    executableName: "DisplayColorCalibration",
  },
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: "src/main/index.ts",
          config: "vite.main.config.ts",
          target: "main",
        },
        {
          entry: "src/preload.ts",
          config: "vite.preload.config.ts",
          target: "preload",
        },
      ],
      renderer: [
        {
          name: "main_window",
          config: "vite.renderer.config.ts",
        },
        {
          name: "overlay_window",
          config: "vite.renderer.config.ts",
        },
      ],
    }),
  ],
  makers: [
    { name: "@electron-forge/maker-zip" },
    { name: "@electron-forge/maker-dmg" },
    { name: "@electron-forge/maker-squirrel", config: {} },
  ],
};

export default config;
