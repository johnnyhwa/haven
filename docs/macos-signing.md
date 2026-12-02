# macOS 发布签名与公证

GitHub 的 `v0.1.2` 最初提供 Universal 包，现在改为 Apple Silicon 试用包。两个包都没有 Apple 公证票据；能否通过 Gatekeeper 与包是否支持双架构无关。通过浏览器下载的文件通常带隔离标记，首次运行时会被 Gatekeeper 评估；本机生成的试用包通常没有这项标记，能直接打开不代表已经签名、公证。

## 准备发布凭据

需要有效的 Apple Developer Program 会员资格、包含私钥的 **Developer ID Application** 证书，以及可提交公证的 App Store Connect 团队 API Key。不要用 `Apple Development`、`Developer ID Installer` 或临时签名替代应用分发证书。

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中配置以下仓库 Secrets：

| Secret | 值 |
| --- | --- |
| `APPLE_CERTIFICATE` | 从「钥匙串访问」导出证书与私钥得到的 `.p12` 的 Base64 内容 |
| `APPLE_CERTIFICATE_PASSWORD` | 导出 `.p12` 时设置的密码 |
| `APPLE_SIGNING_IDENTITY` | 完整证书名称，例如 `Developer ID Application: 发行者名称 (TEAMID)` |
| `APPLE_API_KEY` | 团队 API Key 的 Key ID |
| `APPLE_API_ISSUER` | 团队 API Key 的 Issuer ID |
| `APPLE_API_PRIVATE_KEY` | 从 App Store Connect 下载的 `.p8` 文件完整内容，保留换行 |

如果已登录 GitHub CLI，可在本机直接上传文件内容，不需要把私钥或密码发到聊天里：

```sh
base64 -i "/path/to/Developer-ID.p12" | gh secret set APPLE_CERTIFICATE --repo johnnyhwa/haven
gh secret set APPLE_API_PRIVATE_KEY --repo johnnyhwa/haven < "/path/to/AuthKey_KEYID.p8"
gh secret set APPLE_CERTIFICATE_PASSWORD --repo johnnyhwa/haven
```

其余值可以在 GitHub 网页的 Secrets 设置页添加。`.p12`、`.p8` 和密码都不应进入仓库。证书与 API Key 的申请步骤见 [Tauri macOS 官方签名指南](https://v2.tauri.app/distribute/sign/macos/)。

## 发布和验收

1. 凭据配置完成后，用新版本标签运行 Release，不替换已经发布的 `v0.1.2` 安装包。
2. CI 用正式证书签名，提交 `.app` 和 Universal `.dmg` 公证，并检查公证票据、应用签名、Gatekeeper 与两种架构。缺少凭据或任一项校验失败都不会发布。
3. 发布后再通过浏览器下载新版，拖到「应用程序」并首次启动，验证带下载隔离标记的安装流程。系统可能仍显示正常的“从互联网下载”确认，这不同于“Apple 无法检查是否包含恶意软件”。

开发调试仍可在本机构建临时包；未公证包不作正式分发。参见 [Apple 对相关提示的说明](https://support.apple.com/en-us/102445)。
