// V2 重构：跨层调用守门规则
// 红线来源：docs/refactor-plan.md §2.1 + 项目结构设计文档(1).md
//
// M0 时全部现有违规会被 .eslint-layer-baseline.json 一次性放过，
// 后续每个里程碑切到新结构后，对应文件应从 baseline 中减少。
// baseline 清空之日，即层级合规之时。

module.exports = {
  root: true,
  env: { node: true, es2022: true },
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: "module"
  },
  ignorePatterns: [
    "node_modules/",
    "data/",
    "openapi/",
    "config/",
    "secrets/",
    "scripts/" // 测试脚本不参与跨层校验
  ],
  rules: {},
  overrides: [
    // ─────────── routes 层 ───────────
    {
      files: ["src/routes/**/*.js"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              { group: ["**/repositories/**", "../repositories/**", "./repositories/**"], message: "routes 不可直接 require repositories（应通过 services）" },
              { group: ["**/bootstrap/**", "../bootstrap/**", "./bootstrap/**"], message: "routes 不可 require bootstrap" }
            ]
          }
        ]
      }
    },

    // ─────────── services 层 ───────────
    {
      files: ["src/services/**/*.js"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              { group: ["**/bootstrap/**", "../bootstrap/**", "./bootstrap/**"], message: "services 不可 require bootstrap" }
            ]
          }
        ],
        // services 不应感知 HTTP 请求/响应
        "no-restricted-syntax": [
          "error",
          { selector: "MemberExpression[object.name='req'][property.name='body']", message: "services 不应直接读取 req.body（参数应由 routes 传入纯数据）" },
          { selector: "MemberExpression[object.name='req'][property.name='query']", message: "services 不应直接读取 req.query" },
          { selector: "CallExpression[callee.object.name='res']", message: "services 不应调用 res.* 方法" }
        ]
      }
    },

    // ─────────── repositories 层 ───────────
    {
      files: ["src/repositories/**/*.js"],
      rules: {
        // 禁止 DDL（CREATE/DROP/ALTER 应在 bootstrap）
        "no-restricted-syntax": [
          "error",
          { selector: "Literal[value=/CREATE\\s+TABLE/i]", message: "repositories 不可出现 CREATE TABLE（属 bootstrap 层）" },
          { selector: "Literal[value=/DROP\\s+TABLE/i]", message: "repositories 不可出现 DROP TABLE" },
          { selector: "Literal[value=/ALTER\\s+TABLE/i]", message: "repositories 不可出现 ALTER TABLE" },
          { selector: "TemplateElement[value.raw=/CREATE\\s+TABLE/i]", message: "repositories 不可出现 CREATE TABLE（template literal）" }
        ]
      }
    },

    // ─────────── utils 层 ───────────
    {
      files: ["src/utils/**/*.js"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              { group: ["**/repositories/**", "../repositories/**", "./repositories/**"], message: "utils 必须是纯函数，不可依赖 repositories" },
              { group: ["**/services/**", "../services/**", "./services/**"], message: "utils 必须是纯函数，不可依赖 services" }
            ]
          }
        ]
      }
    },

    // ─────────── bootstrap 层 ───────────
    // 反向规则：bootstrap 不可被其它层 import（在其它层的 no-restricted-imports 中已经写了）
    // 这里给 bootstrap 自身一个空 override，留扩展位
    {
      files: ["src/bootstrap/**/*.js"],
      rules: {}
    }
  ]
};
