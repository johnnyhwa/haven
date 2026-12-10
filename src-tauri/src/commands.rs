use crate::{
    domain::{ClockError, DeletePunch, HistoryWeek, SavePunch, Snapshot, WeekRecord},
    store::Store,
};
use serde::Serialize;
use std::sync::{Mutex, MutexGuard};
use tauri::State;

#[derive(Serialize)]
pub(crate) struct CommandError {
    message: String,
}

impl From<ClockError> for CommandError {
    fn from(error: ClockError) -> Self {
        Self {
            message: error.to_string(),
        }
    }
}

type Result<T> = std::result::Result<T, CommandError>;

fn locked<'a>(state: &'a State<'_, Mutex<Store>>) -> Result<MutexGuard<'a, Store>> {
    let mut store = state.lock().map_err(|_| CommandError {
        message: "本地记录暂时无法读取，请重启应用后重试。".into(),
    })?;
    if let Ok(timezone) = iana_time_zone::get_timezone() {
        store.update_timezone(&timezone);
    }
    Ok(store)
}

fn now() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

#[tauri::command]
pub(crate) fn get_snapshot(state: State<'_, Mutex<Store>>) -> Result<Snapshot> {
    Ok(locked(&state)?.snapshot(now())?)
}

#[tauri::command]
pub(crate) fn start_punch(state: State<'_, Mutex<Store>>) -> Result<Snapshot> {
    Ok(locked(&state)?.start(now())?)
}

#[tauri::command]
pub(crate) fn end_punch(state: State<'_, Mutex<Store>>) -> Result<Snapshot> {
    Ok(locked(&state)?.stop(now())?)
}

#[tauri::command]
pub(crate) fn save_punch(state: State<'_, Mutex<Store>>, input: SavePunch) -> Result<Snapshot> {
    let mut store = locked(&state)?;
    let moment = now();
    store.check_week(&input.timezone, &input.week_key, moment)?;
    Ok(store.save_weekday(
        input.id,
        input.weekday,
        &input.start_time,
        &input.end_time,
        moment,
    )?)
}

#[tauri::command]
pub(crate) fn day_records(
    state: State<'_, Mutex<Store>>,
    weekday: u8,
    timezone: &str,
    week_key: &str,
) -> Result<Vec<WeekRecord>> {
    let store = locked(&state)?;
    let moment = now();
    store.check_week(timezone, week_key, moment)?;
    Ok(store.weekday_records(weekday, moment)?)
}

#[tauri::command]
pub(crate) fn recent_weeks(
    state: State<'_, Mutex<Store>>,
    timezone: &str,
    week_key: &str,
) -> Result<Vec<HistoryWeek>> {
    let store = locked(&state)?;
    let moment = now();
    store.check_week(timezone, week_key, moment)?;
    Ok(store.recent_weeks(moment)?)
}

#[tauri::command]
pub(crate) fn delete_punch(state: State<'_, Mutex<Store>>, input: DeletePunch) -> Result<Snapshot> {
    Ok(locked(&state)?.delete_weekday(&input, now())?)
}

#[tauri::command]
pub(crate) fn set_skin(state: State<'_, Mutex<Store>>, skin: &str) -> Result<Snapshot> {
    Ok(locked(&state)?.set_skin(skin, now())?)
}
