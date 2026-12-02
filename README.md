# 归处

桌角像素小窗。潮汐小艇、深海舷窗、码头食堂、田边小屋和边境旅店共用同一份本地记录。

## 使用

左上角切换皮肤；场景底部主按钮记录开工或收工。展开日志可直接看今日累计和周均（小时，保留一位小数）；进入「明细」后选择本周的某个工作日，可按时、分、秒补记或修正。不展示具体日期，尚未到来的工作日不能补记。

当日归属、周起点和补记均以当前系统时区为准，UTC 原始记录不变。周平均只使用本周截至今天已经完整记录的工作日；未到、未记录和未结束的日子都不补零。隐藏小窗后可从菜单栏或系统托盘重新打开，隐藏或退出不会自动改变记录。记录和皮肤保存在系统应用数据目录的 `clock.sqlite3`，不需要账号或联网。

## 本地开发

需要 Node.js、Rust stable 和 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)。

```sh
npm ci
npm test
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

测试原生界面时，在启动命令前设置 `PIXEL_CHECKIN_DATA_DIR` 为一个空的临时目录，可避免写入日常记录。`npm run dev` 单独启动 Web 页面不会提供原生打卡存储。

macOS 在本机执行 `npm run tauri build -- --bundles dmg`；Windows 在 x64 构建机执行 `npm run tauri build -- --bundles nsis`。双架构 macOS 发布使用 `--target universal-apple-darwin`，且须有对应 Rust target。公开分发前需完成系统签名、公证和真机验收。

## GitHub Release

推送与 Tauri、npm 版本号对应的 `v*` 标签后，GitHub Actions 分别构建 macOS Universal `.dmg`、Windows x64 `.exe` 和 Linux x64 `.AppImage` / `.deb`。三个任务都成功后才创建 Release，并附上安装包的 `SHA256SUMS.txt`。macOS 与 Windows 的试用包没有发布级签名；Linux 的托盘与窗口位置取决于桌面环境。

如果发布之前仅修复了流水线，可在 Actions 的 Release 工作流上从默认分支手动运行，输入原标签；构建仍使用该标签的源码，不需要改写标签。
