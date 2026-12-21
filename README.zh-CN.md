# DiffSentry

> 完全在浏览器本地运行的 Git Diff 风险分析器：识别值得重点复核的变更，解释原因，并生成可直接用于 PR 的审查清单。

[![CI](https://github.com/KanadeK/diffsentry/actions/workflows/ci.yml/badge.svg)](https://github.com/KanadeK/diffsentry/actions/workflows/ci.yml)
[![Pages](https://github.com/KanadeK/diffsentry/actions/workflows/pages.yml/badge.svg)](https://github.com/KanadeK/diffsentry/actions/workflows/pages.yml)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

[English](README.md) · [在线演示](https://kanadek.github.io/diffsentry/) · [代码仓库](https://github.com/KanadeK/diffsentry)

![DiffSentry 正在分析合成的风险 diff](docs/screenshot.png)

DiffSentry 解析粘贴或导入的 unified diff，以确定性、可解释的规则检查凭证形状的字符串、危险命令、过宽的 CI 权限、数据库破坏性语句、认证权限变化、依赖变动、测试缺失等风险信号，并基于本次实际发现生成 Markdown 审查报告。

它不使用 AI，不把风险分数包装成漏洞概率，也不能替代专业安全审计。

## 30 秒快速使用

1. 粘贴 unified diff、拖入 `.diff` / `.patch` 文件，或加载内置合成示例。
2. 点击“分析 Diff”，也可按 <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd>。
3. 按严重级别、文件和类别筛选发现项，查看脱敏证据与建议，然后复制或下载审查清单。

默认文件上限为 5 MiB。风险示例中的凭证形状数据全部由全零值刻意构造，URL 使用保留的 `.invalid` 域名，不包含可用密钥或真实泄露数据。

## 核心特性

- **规则可解释：** 每项 finding 都包含 ruleId、严重级别、文件与行号、脱敏证据、说明、修复建议和分数贡献。
- **报告可落地：** Markdown 报告包含风险分数、文件统计、发现项和仅与当前 diff 相关的动态检查清单。
- **隐私优先：** 无后端、无上传、无账号、无统计分析，不保存 diff、分析结果或报告。
- **面向审查：** 支持筛选、搜索、排序、展开证据、文件级统计和返回修改后重新分析。
- **中英文与无障碍：** 完整 English / 简体中文界面、键盘操作、清晰焦点、屏幕阅读器状态、响应式布局和减少动画支持。

## 隐私边界

**代码只在当前浏览器中分析，不会上传。**

文件通过浏览器文件 API 读入内存。应用没有后端，不会用网络请求发送导入内容，也不使用分析统计、Cookie、远程字体或外部脚本。diff、finding 和报告不会写入 `localStorage`，刷新页面后内容消失；仅语言与主题偏好可以保存在 `localStorage`。

可选的仓库链接通过构建变量 `VITE_REPOSITORY_URL` 配置，只有用户主动点击时才会离开应用。

## 检测范围

规则只分析真实新增/删除行，并辅以有限的文件路径和变更集启发式；上下文行不会被当成代码变更。

| 类别                | 典型复核信号                                                                    |
| ------------------- | ------------------------------------------------------------------------------- |
| 凭证                | 私钥头、token 形状字面量、带用户名密码的数据库 URL、提交 `.env` 文件            |
| 危险命令            | 下载后管道执行 shell、`eval`、递归删除、`chmod 777`、关闭 TLS 校验              |
| CI / GitHub Actions | `write-all`、`pull_request_target`、扩大权限、未固定第三方 Action、输出 secrets |
| 基础设施            | 特权容器、Docker socket、root 容器、全网端口、生产配置变化                      |
| 数据库              | `DROP`、`TRUNCATE`、无明显 `WHERE` 的 `DELETE`、破坏性迁移、回滚复核            |
| 认证与权限          | auth、login、session、role、permission、CORS、CSRF、cookie、JWT 相关变更        |
| 依赖与发布          | manifest/lockfile、新增或删除依赖、构建、发布和版本变化                         |
| 测试                | 删除测试、`.skip` / `.only`、敏感或大量源码变化但没有对应测试                   |
| 可维护性            | 新增 TODO、调试日志、大型 diff、二进制或生成文件                                |

路径和关键词发现只代表“建议人工重点复核”，不代表已经存在漏洞。完整 ruleId、误报说明和处理建议见 [docs/rules.md](docs/rules.md)。

## 风险评分

基础权重为 Critical 35、High 20、Medium 10、Low 4、Info 0。相同规则在同一文件重复触发时存在贡献上限，避免单一模式刷满分；总分最大 100。

- 0–19：Low
- 20–39：Moderate
- 40–69：High
- 70–100：Critical attention

> Risk score is a review aid, not a security verdict. 风险分数是审查辅助，不是安全结论。

## 本地开发

要求 Node.js 24.18.0 和 npm 11.6.x：

```bash
npm ci
npm run dev
```

项目默认不需要环境变量。如需在界面显示仓库链接，新建不提交的 `.env.local`：

```dotenv
VITE_REPOSITORY_URL=https://github.com/KanadeK/diffsentry
```

常用验证命令：

```bash
npm run verify
npx playwright install chromium
npm run test:e2e
```

`npm run verify` 会依次执行 lint、Prettier 格式检查、TypeScript 检查、带覆盖率的单元测试和生产构建。全部脚本说明见英文 [README](README.md#commands)。

## 架构

输入内容只在内存中流经以下模块：

```text
粘贴 / FileReader / 内置示例
              ↓
       unified diff 解析器
              ↓
        确定性规则注册表
          ↙         ↘
     封顶评分       动态清单/报告
          ↘         ↙
            React 界面
```

详细的数据流、解析约定、评分、隐私边界和新增规则方法见 [docs/architecture.md](docs/architecture.md)。

## 当前限制

- 只分析提交的 patch，不了解完整仓库、运行环境或业务语义。
- 规则可能漏报，也可能要求复核实际无害的变更。
- 不验证凭证是否真实有效；格式匹配不代表密钥可用。
- 二进制变更只能提示，不能检查内容。
- 不执行语义分析、依赖漏洞查询、策略强制或在线 CI 检查。

## Roadmap

- 可版本化的规则配置与项目级 profile
- 更精确的多生态依赖摘要
- 保持纯本地前提下的 SARIF / 机器可读报告
- 更多少见 rename 与 binary patch 解析用例

## 参与贡献与安全报告

提交规则或解析器变更前，请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。不要在公开 Issue 中粘贴真实密钥或私有代码；安全问题请按 [SECURITY.md](SECURITY.md) 中的私密流程报告。

项目采用 [MITNC-1.0](LICENSE)。
