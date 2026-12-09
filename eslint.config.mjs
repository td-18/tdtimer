// 开发期静态检查配置。
// 只做正确性检查，不做格式化；不参与前端构建，也不改变 index.html 直接可跑的约束。
import js from "@eslint/js";
import globals from "globals";

const correctnessRules = {
    ...js.configs.recommended.rules,
    "no-unused-vars": [
        "error",
        {
            args: "after-used",
            argsIgnorePattern: "^_",
            varsIgnorePattern: "^_",
            caughtErrors: "none",
            ignoreRestSiblings: true,
        },
    ],
    "no-empty": ["error", { allowEmptyCatch: true }],
};

export default [
    {
        ignores: [
            "node_modules/**",
            "data/**",
            "licenses/**",
            // Obsidian 私有 vault，含第三方插件压缩产物，不参与前端代码检查。
            "ai-docs/**",
            // vendored 第三方代码（csTimer 四阶三子阶段求解器，见 vendor/cstimer-scramble/README.md）。
            "vendor/**",
        ],
    },
    {
        files: ["src/**/*.js"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: {
                ...globals.browser,
            },
        },
        rules: correctnessRules,
    },
    {
        files: ["formulas.js"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "script",
            globals: {
                ...globals.browser,
            },
        },
        rules: correctnessRules,
    },
    {
        // 根目录的 Node 侧 .mjs（knip-entry.mjs 镜像页面入口）。此前没有配置块
        // 匹配它，eslint . 会静默跳过，等于没检查。
        files: ["*.mjs"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: {
                ...globals.node,
            },
        },
        rules: correctnessRules,
    },
    {
        files: ["tests/**/*.mjs", "tools/**/*.mjs", "eslint.config.mjs"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: {
                ...globals.node,
            },
        },
        rules: correctnessRules,
    },
];
