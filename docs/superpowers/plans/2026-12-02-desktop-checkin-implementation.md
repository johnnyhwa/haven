# 像素桌面下潜器 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended, only if the user authorizes delegation) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付一个可在 Windows 和 macOS 安装的本地像素下潜小窗，提供五套独立换肤、当天累计、五日周均和手工补改。

**Architecture:** Rust 层保存并验证 UTC 下潜区间，按固定记录时区计算无皮肤依赖的统计快照；Tauri IPC 是界面的唯一数据入口。Vite + 原生 TypeScript 维护单一展示状态，五款原创皮肤共享下潜流程和日志组件；桌面层负责窗口、托盘及安装，不参与统计。

**Tech Stack:** Tauri 2、Rust stable、`rusqlite`（bundled SQLite）、`chrono` / `chrono-tz` / `iana-time-zone`、Vite + TypeScript、Canvas 2D、Vitest、macOS `.dmg` / Windows NSIS `.exe`。

---

依据：[设计规格](../specs/2026-12-02-desktop-checkin-design.md)。在项目根目录执行并保留 `docs/`。下列代码块规定契约、核心实现或验收夹具；执行时先加对应测试再写功能。

## 文件与职责

| 文件 | 职责 |
| --- | --- |
| `package.json`、`vite.config.ts`、`index.html` | 前端入口、构建、测试命令 |
| `src-tauri/src/domain.rs` | `Punch`、配置、校验与序列化类型 |
| `src-tauri/src/stats.rs` | 自然日切片、五日周视图、周均和界面快照 |
| `src-tauri/src/store.rs`、`src-tauri/migrations/001_init.sql` | 单事务 SQLite 写入、查询、初始设置和迁移 |
| `src-tauri/src/commands.rs`、`src-tauri/src/lib.rs` | Tauri IPC、桌面启动及依赖注入 |
| `src-tauri/src/desktop.rs`、`src-tauri/capabilities/default.json` | 单实例、托盘、窗口位置、最小权限 |
| `src/api.ts`、`src/controller.ts` | IPC 类型适配、防重复提交、单一界面状态 |
| `src/main.ts`、`src/window.ts`、`src/style.css` | 桌角主场景、两级面板、尺寸与布局 |
| `src/log.ts`、`src/details.ts` | 共用五日图形日志、时间明细、补改表单 |
| `src/skins/catalog.ts`、`src/skins/pixel.ts`、`src/skins/{boat,sonar,cafe,farm,inn}.ts` | 五套主题的配置、画笔和场景，不存业务数据 |
| `src-tauri/tests/{stats,store}.rs`、`src/{controller,log,details,window}.test.ts` | 独立验证日期、持久化、界面动作、面板尺寸 |
| `src-tauri/tauri.conf.json`、`src-tauri/icons/`、`docs/release-checklist.md` | 跨平台打包参数、原创图标和人工验收 |

## Task 1：搭建最小桌面入口

- [ ] **检查先决条件。** 运行 `node --version && npm --version && cargo --version && rustup show active-toolchain`。Node 需满足脚手架生成的 Vite 版本；当前已检测到 Node `v24.22.1`、npm `11.19.1` 与 macOS Command Line Tools，`cargo` 不在 `PATH`。先查 `~/.cargo/bin/cargo`，仍不可用时由用户按 [Rust 官方安装说明](https://www.rust-lang.org/tools/install) 安装；不把缺少编译器误报为构建失败。Windows 构建机需 MSVC C++ Build Tools、Windows SDK 和 Rust MSVC 工具链。
- [ ] **生成隔离的初始文件后并入项目。** 使用 Tauri 2 的 Vanilla TypeScript 模板。只拷贝未存在的内容、不覆盖资料，不带入模板 Git 元数据。

  ```sh
  stage="$(mktemp -d)"
  npm create tauri-app@latest -- "$stage/desktop-checkin" --template vanilla-ts --manager npm --yes
  rsync -a --ignore-existing --exclude=.git --exclude=README.md "$stage/desktop-checkin/" ./
  npm install
  npm install -D vitest
  npm pkg set 'scripts.test=vitest run'
  ```

- [ ] **接通验证入口。** 将演示页面替换为 `<main id="app" aria-label="像素桌面下潜器"></main>`，从 `src/main.ts` 装载。固定 `tauri.conf.json` 顶层 `identifier` 为 `com.desktopcheckin.pixel`、窗口标签为 `main`；去掉模板默认的外链、示例 `greet` 能力和未使用权限。在 `src-tauri/Cargo.toml` 固定库名 `desktop_checkin_lib`，供集成测试引用。
- [ ] **验证。** `npm run build` 生成 `dist/`，`cargo check --manifest-path src-tauri/Cargo.toml` 通过，`npm run tauri dev` 能打开原生窗口。分别记录前端构建、Rust 检查与原生启动是否通过。

## Task 2：做准日期和统计

**范围：** `domain.rs`、`stats.rs`、`tests/stats.rs`。添加 `chrono`、`chrono-tz`、`serde`。Rust struct 用 `#[serde(rename_all = "camelCase")]`；枚举状态以小写字符串对外。

- [ ] **定义数据与接口。** 时间戳是 UTC Unix 毫秒，内部取交集后转成秒。`epochMs` 在 JS 安全整数范围内；`today` 与五个周列使用同一种 `DaySummary`。Rust 采用以下形状：

  ```rust
  pub struct Punch {
      pub id: i64,
      pub start_ms: i64,
      pub end_ms: Option<i64>,
  }

  pub enum DayState { Future, Missing, Active, Complete }

  pub struct DaySummary {
      pub date: String,
      pub state: DayState,
      pub completed_seconds: f64,
      pub running_seconds: f64,
  }

  pub struct Snapshot {
      pub timezone: String,
      pub skin: String,
      pub today: DaySummary,
      pub week: [DaySummary; 5],
      pub average_seconds: Option<f64>,
      pub active_punch: Option<Punch>,
      pub stale_open: bool,
  }

  pub fn summarize(
      punches: &[Punch],
      zone: chrono_tz::Tz,
      now_ms: i64,
      skin: &str,
  ) -> Snapshot;
  ```

- [ ] **写失败测试。** 测试夹具的 `instant` 将 RFC 3339 转 UTC 毫秒，`closed`、`open` 构造上述 `Punch`。首测固定客户端示例日期与时区：

  ```rust
  #[test]
  fn average_excludes_running_day_until_closed() {
      let now = instant("2026-12-02T17:00:00+08:00");
      let mut records = vec![
          closed(1, "2026-11-30T09:00:00+08:00", "2026-11-30T17:00:00+08:00"),
          closed(2, "2026-12-01T09:00:00+08:00", "2026-12-01T17:30:00+08:00"),
          open(3, "2026-12-02T09:30:00+08:00"),
      ];
      let zone = chrono_tz::Asia::Shanghai;
      let active = summarize(&records, zone, now, "boat");
      assert_eq!(active.average_seconds, Some(29_700.0));
      assert_eq!(active.today.running_seconds, 27_000.0);
      assert_eq!(active.week[3].state, DayState::Future);
      records[2].end_ms = Some(now);
      let stopped = summarize(&records, zone, now, "boat");
      assert_eq!(stopped.average_seconds, Some(28_800.0));
      assert_eq!(stopped.today.completed_seconds, 27_000.0);
  }
  ```

  加入固定夹具：同日 `09:00–12:00` 加 `13:00–17:00` 得 7 小时；周五 `23:00` 至周六 `01:00` 双方各 1 小时且不把周六计入周均；周日 `23:00` 至下周一 `01:00` 只把周一的 1 小时计入新周；周一漏卡、周二没有任何记录时不画平均线；周三存在已结束小段后再次开工时，在新段结束前不计周三；`America/New_York` 在 2026-03-08 `01:30-05:00` 至 `03:30-04:00` 实际为 1 小时；前一日未收工时 `stale_open == true`，不生成结算。
- [ ] **跑红。** `cargo test --manifest-path src-tauri/Cargo.toml --test stats`，期望新断言失败或未实现的入口编译失败，不接受依赖安装错误为预期结果。
- [ ] **实现统计。** 用 `now_ms` 在记录时区求当地日期，从 Monday offset 得本周周一；分别框出今天和五列的起止毫秒。对午夜用 IANA 时区转换；遇到歧义取较早 instant，遇到本地时间不存在则取当日或之后首个有效 instant（被跳过的一天得到零宽边界）。对每段按以下方式裁剪：

  ```rust
  fn slice_seconds(start: i64, end: i64, day_start: i64, day_end: i64) -> f64 {
      let slice_start = start.max(day_start);
      let slice_end = end.min(day_end);
      (slice_end - slice_start).max(0) as f64 / 1000.0
  }
  ```

  完整区间裁剪后累加 `completed_seconds`；仅在今天把活动区间裁剪到 `now_ms` 得 `running_seconds`，不写记录。历史空日、未来日、活动区间覆盖的日期分别返回 `Missing`、`Future` 和 `Active`；有完整重叠且无活动区间才返回 `Complete`。刚开工但尚未经过一个毫秒也返回 `Active`。周均仅对五列中 `Complete` 求算术平均；无完整日返回 `None`。前一天开始且未结束的区间使 `stale_open` 为真；覆盖的过去日期标明「待补」，不绘制推算出来的进行时时长。
- [ ] **跑绿。** 同一条 `cargo test --manifest-path src-tauri/Cargo.toml --test stats` 全部通过。确保统计不调用系统时钟、不读取数据库、不接触主题图形。

## Task 3：持久化、校验和命令

**范围：** `migrations/001_init.sql`、`domain.rs`、`store.rs`、`commands.rs`、`lib.rs`、`tests/store.rs`。添加 `rusqlite` 的 `bundled` feature、`iana-time-zone`、`tempfile` 开发依赖。

- [ ] **写存储失败测试。** `Store::open(path, initial_timezone)` 以调用者提供的首启时区打开数据库。`snapshot`、`start`、`stop`、`save`、`set_skin` 对时间接收明确的 `now_ms`，测试不依赖墙钟。以临时目录验证重启：

  ```rust
  #[test]
  fn restart_preserves_open_interval_and_skin() {
      let directory = tempfile::tempdir().unwrap();
      let path = directory.path().join("clock.sqlite3");
      let start_ms = instant("2026-12-02T09:00:00+08:00");
      {
          let mut store = Store::open(&path, "Asia/Shanghai").unwrap();
          let first = store.start(start_ms).unwrap().active_punch.unwrap();
          let second = store.start(start_ms + 1_000).unwrap().active_punch.unwrap();
          assert_eq!(first.id, second.id);
          store.set_skin("farm", start_ms + 1_000).unwrap();
      }
      let store = Store::open(&path, "Europe/Paris").unwrap();
      let recovered = store.snapshot(start_ms + 2_000).unwrap();
      assert_eq!(recovered.timezone, "Asia/Shanghai");
      assert_eq!(recovered.skin, "farm");
      assert_eq!(recovered.active_punch.unwrap().start_ms, start_ms);
  }
  ```

  另测：同毫秒或时钟回拨导致结束不晚于开始时拒绝写入并保留活动区间；重复 `stop` 不改已保存时间；新补卡拒绝结束早于开始、重叠、未来时间，端点恰好相接允许；修改活动段写入正确结束时间后清除跨日提醒；非法皮肤不写库；用 SQLite `BEFORE UPDATE` + `RAISE(ABORT, 'forced test failure')` 注入写失败，确认实际快照仍活动；补改后当天和周均立即重算。测试把查询过的同一完整记录作为编辑对象，允许原记录与自己重叠。
- [ ] **跑红。** `cargo test --manifest-path src-tauri/Cargo.toml --test store`。
- [ ] **实现持久层。** 应用在系统 app data 目录存 `clock.sqlite3`；`PRAGMA user_version` 驱动迁移。在同一写事务内校验、更新并生成快照，只在提交成功后返回快照；忙锁应报错而不是返回假成功。下潜区间与设置表：

  ```sql
  CREATE TABLE punches (
    id INTEGER PRIMARY KEY,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER,
    CHECK (end_ms IS NULL OR end_ms > start_ms)
  );
  CREATE UNIQUE INDEX one_open_punch ON punches((1)) WHERE end_ms IS NULL;
  CREATE INDEX punches_start_ms ON punches(start_ms);
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  ```

  对补改的交集校验为 `start_ms < new_end AND (end_ms IS NULL OR end_ms > new_start) AND id <> edited_id`；新建时不排除任何 id。`start` 查到已有活动段时原样返回；没有活动段却遇到时钟回拨并与历史覆盖时拒绝。`stop` 查不到活动段时原样返回，没有隐式补卡；有活动段而 `now_ms <= start_ms` 时返回可读错误。首启持久化可解析的 IANA 记录时区；无法读取时默认 `UTC`，明细展示记录时区，不用机器后续的时区覆盖。与当天、当周范围相交的区间以及未结束区间提供给统计；`day_records` 用同一自然日边界查询完整原区间。
- [ ] **接入 IPC。** 在 `lib.rs` setup 建立 `Mutex<Store>`、以 `app.path().app_data_dir()` 解析目录，通过以下命令名注册到 `generate_handler!`。下潜命令在锁内取后端时钟，JS 不传开工或收工瞬间。错误输出 `{ code, message }`，不暴露数据库路径或原始异常。

  | Command | JSON 参数 | 成功返回 |
  | --- | --- | --- |
  | `get_snapshot` | 无 | `Snapshot` |
  | `start_punch` / `end_punch` | 无 | `Snapshot` |
  | `save_punch` | `{ input: { id: number \| null, startLocal: string, endLocal: string } }` | `Snapshot` |
  | `day_records` | `{ date: string }`（`YYYY-MM-DD`） | `Punch[]` |
  | `set_skin` | `{ skin: string }` | `Snapshot` |

  `save_punch` 输入来自 `datetime-local`；仅接受 `YYYY-MM-DDTHH:mm` 或含秒格式，后端用固定记录时区解析。不存在的本地时间提示调整，夏令时导致的二义时间提示选一个不歧义的时间（不能悄悄取其中一个）。新建或补改要求两个结束明确的时间点；可把活动段补成结束段，但不提供通过编辑把完整记录变回活动记录的操作。
- [ ] **跑绿。** `cargo test --manifest-path src-tauri/Cargo.toml --test store && cargo test --manifest-path src-tauri/Cargo.toml --test stats`。通过后再接界面，测试库不得写入真实账号的 app data。

## Task 4：共享界面状态与五款像素皮肤

**范围：** `src/api.ts`、`src/controller.ts`、`src/controller.test.ts`、`src/main.ts`、`src/style.css`、`src/skins/`。

- [ ] **写失败测试。** TypeScript DTO 对应 Task 2 的驼峰字段；`Snapshot.activePunch` 可空。控制器接口为 `snapshot()`、`panel()`、`setPanel(panel)`、`togglePunch()`、`setSkin(skin)`、`savePunch(input)`、`dayRecords(date)` 和 `refresh()`，构造时注入 API 与初始快照。用 `vitest` mock 后端验证：

  ```ts
  it('changes presentation without clearing the punch or panel', async () => {
    const active = makeSnapshot({ skin: 'boat', activePunch: { id: 7, startMs: 1000, endMs: null } });
    const setSkin = vi.fn().mockResolvedValue({ ...active, skin: 'inn' });
    const controller = createController(makeApi({ setSkin }), active);
    controller.setPanel('log');
    await controller.setSkin('inn');
    expect(controller.snapshot().activePunch?.id).toBe(7);
    expect(controller.snapshot().averageSeconds).toBe(active.averageSeconds);
    expect(controller.panel()).toBe('log');
  });
  ```

  `makeSnapshot` 提供 `timezone: 'Asia/Shanghai'`、固定日期的今天和五列夹具、`averageSeconds: null`、`staleOpen: false` 后覆盖入参；`makeApi` 默认所有未提供的方法均抛错。并测：同一未完成动作调用两次仅触发一次 IPC；失败时保留旧 phase 并返回错误；同一按钮随快照决定是 `start_punch` 还是 `end_punch`；刷新时不覆盖更新的写操作结果。
- [ ] **跑红。** `npm test -- src/controller.test.ts`。
- [ ] **实现 IPC 和状态。** `api.ts` 用 `invoke<Snapshot>` 调用 Task 3 命令；控制器一次只允许一项数据写入，返回最新 `Snapshot` 后再更新画面。读刷新在写入期间跳过，在已有更新快照后舍弃过时的读结果。定时只在可见窗口刷新（最多每 30 秒），窗口重新获得焦点或恢复可见时刷新。派生 `phase` 的规则如下：

  ```ts
  export type Phase = 'idle' | 'active' | 'rest';
  export type Panel = 'closed' | 'log' | 'details';
  export function phaseOf(snapshot: Snapshot): Phase {
    if (snapshot.activePunch) return 'active';
    return snapshot.today.completedSeconds > 0 ? 'rest' : 'idle';
  }
  ```

- [ ] **迁移原创场景。** 从已确认的像素预览迁移 `paint` 中的坐标、配色和场景，不迁移示例时长、状态存储或可视化宿主 API。原创场景已收录于 `src/skins/scenes.ts`。初始 `idle` 使用对应休息构图但状态显示「待出发」。用以下形状把素材限制在展示层：

  ```ts
  export type SkinId = 'boat' | 'sonar' | 'cafe' | 'farm' | 'inn';
  export interface Skin {
    id: SkinId;
    title: string;
    action: { start: string; stop: string };
    status: Record<Phase, string>;
    logTitle: string;
    markLabel: string;
    paint(context: CanvasRenderingContext2D, phase: Phase): void;
  }
  ```

  五个 id 按规格顺序接主题文案和日志图形。Canvas 使用已有 `144 × 84` 内部像素网格并关掉平滑；主窗用原生 `select` 和 `button`，状态用 `aria-live="polite"`。下潜成功后允许一次 CSS `scene-flash`（180ms），使用 `prefers-reduced-motion: reduce` 关闭；更换皮肤、开合日志不播放此动画。主窗不渲染工时数字。首次读取失败用可重试错误页；下潜写失败保持旧场景、释放按钮并显示错误。
- [ ] **跑绿。** `npm test -- src/controller.test.ts && npm run build`。在 `npm run tauri dev` 中实点一次开工、等待至少一秒、收工、换肤，确认没有剧情数值写入实际数据库。

## Task 5：五日测量图、明细和补卡

**范围：** `src/log.ts`、`src/details.ts`、`src/log.test.ts`、`src/details.test.ts`、`src/main.ts`、`src/style.css`。安装 `jsdom` 作为 DOM 测试开发依赖，仅相应测试文件声明 `// @vitest-environment jsdom`。

- [ ] **写失败测试。** `logModel(snapshot)` 返回 `{ scaleSeconds, averageRatio, days }`，`days` 含按规格决定的 `state` 和 `ratio`。用一条样本同时测试天与平均；一条无结束样本测试无平均线：

  ```ts
  expect(logModel(snapshot).days.map(day => day.state))
    .toEqual(['complete', 'missing', 'active', 'future', 'future']);
  expect(logModel(snapshot).averageRatio).toBeCloseTo(28_800 / 36_000);
  expect(logModel({ ...snapshot, averageSeconds: null }).averageRatio).toBeNull();
  expect(formatDuration(28_810)).toBe('8 小时 00 分');
  ```

  这里 `snapshot.week[0].completedSeconds = 28800`，`week[2]` 是 28,800 秒已结束加 7,200 秒进行中的同一天，`averageSeconds = 28800`。明细表单测试命令参数 `{id: null, startLocal: '2026-12-02T09:00', endLocal: '2026-12-02T17:00'}`；失败应保留两个输入值和错误提示，取消不调用 `save_punch`。选中天与主题切换不能清空正在编辑的表单。
- [ ] **跑红。** `npm test -- src/log.test.ts src/details.test.ts`。
- [ ] **实现周日志。** 五列位置固定；跨皮肤使用同一分母和可访问状态。`averageRatio` 为 `null` 时不生成虚线。主题仅影响标记形状；普通日志不展示准确数字。

  ```ts
  const totals = snapshot.week.map(day => day.completedSeconds + day.runningSeconds);
  const scaleSeconds = Math.max(1, ...totals, snapshot.averageSeconds ?? 0);
  const averageRatio = snapshot.averageSeconds === null ? null : snapshot.averageSeconds / scaleSeconds;
  const days = snapshot.week.map((day, index) => ({ ...day, ratio: totals[index] / scaleSeconds }));
  ```

  五列用 `aria-label` 加状态文本区分未下潜、等待日期、进行中和已完成，不只用颜色。为今日（含周末）提供独立明细入口，工作日可从其列查相应日期。跨日未收工提示通往活动区间的补结束编辑。
- [ ] **实现明细和补卡。** 读取 `day_records`，默认选今天；清晰显示记录时区。用 `Intl.DateTimeFormat` + `timeZone: snapshot.timezone` + `formatToParts()` 组装 `datetime-local` 初值（不使用 `toISOString().slice()` 或运行环境时区）。`formatDuration` 将秒数一次性按分钟四舍五入：

  ```ts
  export function formatDuration(seconds: number): string {
    const minutes = Math.round(seconds / 60);
    return `${Math.floor(minutes / 60)} 小时 ${String(minutes % 60).padStart(2, '0')} 分`;
  }
  ```

  今天进行中时分别显示已完成与截至现在；过去日期有未结束区间时只显示已完成累计及「待补」。平均不存在显示「暂无完整工作日」。允许补填、修正开始结束时间；通过 `controller.savePunch(input)` 提交，成功后才刷新当前明细和周图。服务端拒绝时在表单内标出错误，不丢输入。补卡入口与图形操作都使用原生按钮；返回日志后把焦点还给触发按钮。
- [ ] **跑绿。** `npm test -- src/log.test.ts src/details.test.ts src/controller.test.ts && npm run build`。手测上午和下午两段、开工中切皮肤、收工后对比平均线、错误补卡不改变原记录。

## Task 6：原生小窗、托盘与重启恢复

**范围：** `src-tauri/src/desktop.rs`、`src-tauri/src/lib.rs`、`src-tauri/capabilities/default.json`、`src/window.ts`、`src/window.test.ts`。启用 Tauri `tray-icon`、`tauri-plugin-single-instance` 和 `tauri-plugin-window-state`（仅保存位置）。

- [ ] **写失败测试。** 纯函数 `windowSize(panel)` 只负责返回逻辑尺寸；用系统滚动保证展开视图在小桌面下仍可操作。

  ```ts
  expect(windowSize('closed')).toEqual({ width: 244, height: 248 });
  expect(windowSize('log')).toEqual({ width: 244, height: 452 });
  expect(windowSize('details')).toEqual({ width: 370, height: 500 });
  ```

- [ ] **跑红。** `npm test -- src/window.test.ts`。
- [ ] **实现桌面行为。** `main` 设置为 `decorations: false`、默认 `244 × 248`，初次出现在主屏桌角；启用 `data-tauri-drag-region` 的仅限上沿空白区，不覆盖按钮和下拉框。`window.ts` 用 `getCurrentWindow().setSize(new LogicalSize(width, height))` 展开或收起；扩大后若超出当前可视屏幕，将窗口移回当前屏幕可见范围。窗口位置保存时先检查现存显示器交集，复原落在已移除显示器上时回退到主屏桌角位置。能力文件仅向 `main` 授权实际使用的窗口操作（拖动、调整尺寸、定位及查询），不给 shell 或通用文件访问权限。
- [ ] **接好关闭和托盘。** 托盘菜单包含「显示小窗」「退出」；单实例第二次启动只唤醒窗口，不创建另一条计时流程。拦截小窗关闭请求并隐藏，托盘显式退出才真正离开进程：

  ```rust
  .on_window_event(|window, event| {
      if window.label() == "main" {
          if let tauri::WindowEvent::CloseRequested { api, .. } = event {
              api.prevent_close();
              let _ = window.hide();
          }
      }
  })
  ```

  托盘显示调用主窗口 `show` 与 `set_focus`，退出通过 `AppHandle::exit(0)`，以上不调用下潜命令。重启从数据库恢复活动段和主题，重新取当天统计；锁屏、休眠、唤醒和隐藏窗口只刷新，不改变任何区间。
- [ ] **跑绿并手测。** `npm test && npm run build && cargo test --manifest-path src-tauri/Cargo.toml`。原生窗口验证拖动、展开和收起、托盘找回、关窗隐藏、退出后重开、休眠/唤醒、重复启动、系统缩放和拔掉副屏。用键盘 Tab、Enter、Escape 完成下潜、换肤和明细返回。

## Task 7：构建、签名与双平台验收

**范围：** `src-tauri/tauri.conf.json`、`src-tauri/icons/`、`docs/release-checklist.md`。构建和真实安装分开登记，未拿到平台机器或签名授权就不声称平台通过。

- [ ] **写验收清单。** 按 Windows 10/11 x64、macOS 13+ 的 Apple Silicon/Intel 列矩阵；记录版本、安装包文件名、安装步骤及 `PASS` 或实际阻塞原因。至少覆盖干净环境安装、无需账号且断网运行、真实多段下潜、本地重启恢复、五皮肤共享数据、托盘或菜单栏、键盘操作。测试记录使用专用 OS 用户或测试机，不污染用户现有数据。
- [ ] **配置包与图标。** 以原创小艇为应用图标，生成平台图标而不使用游戏素材。配上模板生成的稳定的产品标识、版本和 bundle 通用配置；Windows WebView2 缺失时由安装包下载 bootstrapper（已安装可直接用，运行时无需联网）。关键配置：

  ```json
  {
    "bundle": {
      "active": true,
      "targets": ["dmg", "nsis"],
      "windows": {
        "webviewInstallMode": { "type": "downloadBootstrapper" }
      },
      "macOS": { "minimumSystemVersion": "13.0" }
    }
  }
  ```

- [ ] **跑所有自动验证。** `npm test && npm run build && cargo fmt --manifest-path src-tauri/Cargo.toml -- --check && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`。期望全部成功；修复与本任务无关的系统缺失只作记录。
- [ ] **构建并安装 macOS 包。** macOS 构建机安装 Rust `aarch64-apple-darwin` 与 `x86_64-apple-darwin` target，运行 `npm run tauri build -- --target universal-apple-darwin --bundles dmg`；在实际 Apple Silicon 和 Intel 设备分别验证拖入「应用程序」并启动。对外发布前检查 `codesign --verify --deep --strict "$app_path"`、`spctl --assess --type execute "$app_path"` 和 `xcrun stapler validate "$dmg_path"`（变量为本次实际产物路径）。无签名凭据时仅记录内部构建结果，不发未公证包给用户安装。
- [ ] **构建并安装 Windows 包。** 在 Windows x64 构建机运行 `npm ci` 和 `npm run tauri build -- --target x86_64-pc-windows-msvc --bundles nsis`；分别验证有、无 WebView2 的初始环境。对外发布前用 `Get-AuthenticodeSignature` 检查本次安装器和已安装可执行文件均为 `Valid`。配合干净测试机验证卸载不会误报已清除本地数据。
- [ ] **交付验收结果。** 报告单元与构建通过情况、真机安装和功能结果、签名与公证状态、该次实测产物路径。若只有 macOS 构建、没有 Windows 设备或缺发布凭据，逐项标注未验证，不以跨平台代码检查代替安装。

## 规格覆盖检查

| 已确认要求 | 实施及验收 |
| --- | --- |
| 桌角不展示工时数字，五套主题保留同一状态 | Task 4、Task 5、Task 6 |
| 当天多段累计、五日平均、周末/未来/漏卡口径 | Task 2、Task 3、Task 5 |
| 明细可补改、失败不假收工、重启恢复 | Task 3、Task 4、Task 5、Task 6 |
| 像素素材原创、无常驻动画、键盘可用 | Task 4、Task 5、Task 6 |
| 两个平台简单安装、离线运行、发布前签名 | Task 1、Task 3、Task 7 |
