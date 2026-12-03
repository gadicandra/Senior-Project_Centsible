import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Frontend (components) tidak boleh mengimpor kode backend secara langsung.
  // Data masuk lewat props dari page/layout, atau lewat Server Action yang di-pass/diimpor di app/.
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/server/*", "!@/server/actions", "!@/server/actions/*"],
              message: "Komponen hanya boleh memanggil backend lewat @/server/actions.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Hasil `prisma generate`.
    "src/generated/**",
    // Laporan coverage & catatan kerja lokal (tidak di-commit).
    "coverage/**",
    ".agents/**",
    // Proyek video Remotion punya lint & tsconfig sendiri.
    "remotion/**",
  ]),
]);

export default eslintConfig;
