use crate::domain::{DayState, DaySummary, Punch, Snapshot};
use chrono::{Datelike, Days, LocalResult, NaiveDate, TimeDelta, TimeZone};
use chrono_tz::Tz;

pub(crate) fn local_date(zone: Tz, utc_ms: i64) -> NaiveDate {
    zone.timestamp_millis_opt(utc_ms)
        .single()
        .expect("valid UTC timestamp")
        .date_naive()
}

pub(crate) fn monday(today: NaiveDate) -> NaiveDate {
    today - Days::new(u64::from(today.weekday().num_days_from_monday()))
}

pub(crate) fn business_index(week: NaiveDate, date: NaiveDate) -> Option<u8> {
    let offset = (date - week).num_days();
    (0..5).contains(&offset).then_some(offset as u8)
}

pub(crate) fn start_of_day(zone: Tz, date: NaiveDate) -> i64 {
    let midnight = date.and_hms_opt(0, 0, 0).expect("valid midnight");
    for seconds in 0..=172_800 {
        let local = midnight + TimeDelta::seconds(seconds);
        match zone.from_local_datetime(&local) {
            LocalResult::Single(instant) => return instant.timestamp_millis(),
            LocalResult::Ambiguous(first, second) => {
                return first.timestamp_millis().min(second.timestamp_millis());
            }
            LocalResult::None => {}
        }
    }
    unreachable!("IANA timezone gaps cannot span more than two days")
}

fn duration(start: i64, end: i64, left: i64, right: i64) -> f64 {
    (end.min(right) - start.max(left)).max(0) as f64 / 1000.0
}

pub fn summarize(punches: &[Punch], zone: Tz, now_ms: i64, skin: &str) -> Snapshot {
    let today = local_date(zone, now_ms);
    let active = punches.iter().find(|punch| punch.end_ms.is_none());
    let day = |date: NaiveDate| {
        let start = start_of_day(zone, date);
        let end = start_of_day(zone, date + Days::new(1));
        let completed_seconds = punches
            .iter()
            .filter_map(|punch| {
                punch
                    .end_ms
                    .map(|finished| duration(punch.start_ms, finished, start, end))
            })
            .sum();
        let in_progress = active.filter(|punch| {
            date == today || (date < today && punch.start_ms < end && now_ms > start)
        });
        let running_seconds = if date == today {
            in_progress.map_or(0.0, |punch| duration(punch.start_ms, now_ms, start, end))
        } else {
            0.0
        };
        let state = if date > today {
            DayState::Future
        } else if in_progress.is_some() {
            DayState::Active
        } else if completed_seconds > 0.0 {
            DayState::Complete
        } else {
            DayState::Missing
        };
        DaySummary {
            state,
            completed_seconds,
            running_seconds,
        }
    };
    let week_start = monday(today);
    let week: [DaySummary; 5] =
        std::array::from_fn(|index| day(week_start + Days::new(index as u64)));
    let (total, days) = week
        .iter()
        .filter(|day| day.state == DayState::Complete)
        .fold((0.0, 0), |(total, count), day| {
            (total + day.completed_seconds, count + 1)
        });
    Snapshot {
        timezone: zone.name().into(),
        week_key: week_start.to_string(),
        next_week_start_ms: start_of_day(zone, week_start + Days::new(7)),
        today_weekday: today.weekday().num_days_from_monday() as u8,
        skin: skin.into(),
        today: day(today),
        week,
        average_seconds: (days > 0).then(|| total / f64::from(days)),
        active_punch: active.cloned(),
        active_weekday: active
            .and_then(|punch| business_index(week_start, local_date(zone, punch.start_ms))),
        stale_open: active.is_some_and(|punch| local_date(zone, punch.start_ms) < today),
    }
}
