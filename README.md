# 归处

> 给开工一个出发，给收工一个回来。

归处是一款放在桌角的像素小窗。开工，可以是从小艇下潜，也可以是拎着水壶出门；收工，就上浮回船、放壶回屋，或用一块炉石回到旅店。**「归处」指的是一天结束后可以回去的地方：工作有个收尾，剩下的时间归自己。**

主画面不显示时长。想知道今天做了多久、这一周的节奏如何，再打开日志。时长只用来回顾，不兑换奖励，也没有连续完成的压力。

<img src="docs/images/desktop.png" width="184" alt="潮汐小艇小窗：已回船，船舱亮着灯">

**[下载归处 → GitHub Releases](https://github.com/johnnyhwa/haven/releases/latest)**

## 如何使用

1. **开工和收工**：点场景底部的主按钮。以潮汐小艇为例，「下潜」开始记录，「上浮回船」结束这一段。午休可以先回船，回来再下潜；同一天的几段会加在一起。
2. **查看今天和本周**：点右下角的日志入口，看今日累计、周一到周五的图形记录和本周平均。
3. **补记和修正**：从日志进入「明细」，选择本周的一个工作日，点「补记」或记录旁的「修改」。开始和结束各有独立的**时、分、秒**输入，不需要填具体日期，也不能补记还没到的工作日。
4. **换个场景或暂时收起来**：左上角可以换肤，换肤不会改变记录。右上角的减号只隐藏小窗，可从 macOS 菜单栏或系统托盘找回。**隐藏或退出都不等于收工。**

### 一周 11 小时，看起来是什么样？

<img src="docs/images/week.png" width="184" alt="田边小屋的农事账本：今日 2.0 小时，周均 2.2 小时">
<img src="docs/images/edit.png" width="304" alt="周五明细：09:05:15 到 11:05:15，可分别修改时、分、秒">

截图使用演示数据：周一到周五分别记录 **2.0、2.5、1.5、3.0、2.0 小时**，一周合计 **11.0 小时**。日志里的「周均 2.2 小时」指的是 **每个已完成工作日的平均时长**，不是全周合计。

进行中的这段也计入今日累计，小窗打开时会定期刷新；收工后当天才纳入周均。未到、未记录和未结束的日子不补零。自然日和周一的边界以当前系统时区为准；原始时间点不会因切换时区而改写。

## 五个可以回去的地方

| 场景 | 开工 → 收工 | 周记录的样子 |
| --- | --- | --- |
| 潮汐小艇 | 下潜 → 上浮回船 | 下潜轨迹 |
| 深海舷窗 | 点亮出发 → 关灯上浮 | 声呐回波 |
| 码头食堂 | 挂上出海牌 → 回港点灯 | 靠港票根 |
| 田边小屋 | 拎壶出门 → 放壶回屋 | 灌溉水渠 |
| 边境旅店 | 领取任务 → 炉石回城 | 任务战旗 |

五款皮肤只改变画面、按钮文案和日志里的图形，共用同一份本地记录。

## 安装与数据

在 [Release 页面](https://github.com/johnnyhwa/haven/releases/latest) 的 **Assets** 部分选择对应文件：

| 平台 | 怎么装 |
| --- | --- |
| macOS 13+ · Apple Silicon / Intel | 下载 Universal `.dmg`，打开后将「归处」拖入「应用程序」。 |
| Windows 10/11 · x64 | 双击 `.exe` 安装器；如果系统没有 WebView2，首次安装需要联网下载。 |
| Linux · x64 | Ubuntu / Debian 系可选 `.deb`；也可以下载 `.AppImage`，赋予执行权限后运行。托盘显示取决于桌面环境。 |

仓库为私有，需要有访问权限的 GitHub 账号才能下载安装包。`v0.1.2` 的 macOS 试用包未公证，Windows 安装器未代码签名；Release 附有 `SHA256SUMS.txt` 供核对。如果 macOS 提示「Apple 无法检查 App 是否包含恶意软件」，参见 [macOS 签名与公证说明](docs/macos-signing.md)。

装好后不用注册、登录或联网。记录和皮肤保存在本机应用数据目录的 `clock.sqlite3`，不会同步到云端。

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

## 构建与发布

推送与 Tauri、npm 版本号对应的 `v*` 标签后，GitHub Actions 分别构建 macOS Universal `.dmg`、Windows x64 `.exe` 和 Linux x64 `.AppImage` / `.deb`。三个任务都成功后才创建 Release，并附上安装包的 `SHA256SUMS.txt`。macOS 发布需要配置 [Developer ID 签名与 Apple 公证凭据](docs/macos-signing.md)；Linux 的托盘与窗口位置取决于桌面环境。

如果发布之前仅修复了流水线，可在 Actions 的 Release 工作流上从默认分支手动运行，输入原标签；构建仍使用该标签的源码，不需要改写标签。
