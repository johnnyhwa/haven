use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Punch {
    pub id: i64,
    pub start_ms: i64,
    pub end_ms: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DayState {
    Future,
    Missing,
    Active,
    Complete,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DaySummary {
    pub state: DayState,
    pub completed_seconds: f64,
    pub running_seconds: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub timezone: String,
    pub week_key: String,
    pub next_week_start_ms: i64,
    pub today_weekday: u8,
    pub skin: String,
    pub today: DaySummary,
    pub week: [DaySummary; 5],
    pub average_seconds: Option<f64>,
    pub active_punch: Option<Punch>,
    pub active_weekday: Option<u8>,
    pub stale_open: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavePunch {
    pub id: Option<i64>,
    pub weekday: u8,
    pub timezone: String,
    pub week_key: String,
    pub start_time: String,
    pub end_time: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeletePunch {
    #[serde(flatten)]
    pub punch: Punch,
    pub weekday: u8,
    pub timezone: String,
    pub week_key: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryWeek {
    pub week_key: String,
    pub records: Vec<Punch>,
    pub average_seconds: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeekRecord {
    #[serde(flatten)]
    pub punch: Punch,
    pub edit_weekday: Option<u8>,
    pub end_weekday: Option<u8>,
}

#[derive(Debug, thiserror::Error)]
pub enum ClockError {
    #[error("结束时间必须晚于开始时间，且不能在未来。")]
    InvalidInterval,
    #[error("这段时间和已有记录重叠。")]
    Overlap,
    #[error("未找到这条记录，请重新打开明细。")]
    MissingPunch,
    #[error("请填写有效的时、分、秒。")]
    InvalidTime,
    #[error("只能补记或修改本周已到的工作日。")]
    InvalidWeekday,
    #[error("系统时区或所在周已变化，请重新打开这条记录。")]
    ChangedWeek,
    #[error("该时区的这个时间不存在或有歧义，请改选一个明确的时间。")]
    AmbiguousTime,
    #[error("未找到这个皮肤。")]
    UnknownSkin,
    #[error("本地记录暂时无法读写，请稍后重试。")]
    Database(#[from] rusqlite::Error),
}
