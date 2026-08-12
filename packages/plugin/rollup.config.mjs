import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import typescript from "@rollup/plugin-typescript";

export default {
  input: "src/plugin.ts",
  output: {
    file: `com.freerun.streamdeck-ai.sdPlugin/bin/plugin.js`,
    format: "esm",
    sourcemap: true,
  },
  external: ["ws"],
  plugins: [
    typescript({
      tsconfig: "./tsconfig.json",
      compilerOptions: {
        module: "ESNext",
        moduleResolution: "bundler",
        outDir: "com.freerun.streamdeck-ai.sdPlugin/bin",
        declaration: false,
        declarationMap: false,
      },
    }),
    nodeResolve({
      exportConditions: ["node", "import", "default"],
      preferBuiltins: true,
    }),
    commonjs(),
  ],
  onwarn(warning, warn) {
    if (warning.code === "CIRCULAR_DEPENDENCY") return;
    warn(warning);
  },
};
