use desktop_checkin_lib::{domain::Punch, stats::summarize, store::Store};

fn at(value: &str) -> i64 {
    chrono::DateTime::parse_from_rfc3339(value)
        .unwrap()
        .timestamp_millis()
}

fn segment(id: i64, start: &str, end: Option<&str>) -> Punch {
    Punch {
        id,
        start_ms: at(start),
        end_ms: end.map(at),
    }
}

#[test]
fn weekly_mean_only_uses_completed_workdays() {
    let now = at("2026-12-02T17:00:00+08:00");
    let mut records = vec![
        segment(
            1,
            "2026-11-30T09:00:00+08:00",
            Some("2026-11-30T17:00:00+08:00"),
        ),
        segment(
            2,
            "2026-12-01T09:00:00+08:00",
            Some("2026-12-01T17:30:00+08:00"),
        ),
        segment(3, "2026-12-02T09:30:00+08:00", None),
    ];
    let zone = chrono_tz::Asia::Shanghai;
    let running = summarize(&records, zone, now, "boat");
    assert_eq!(running.average_seconds, Some(29_700.0));
    assert_eq!(running.today.running_seconds, 27_000.0);
    records[2].end_ms = Some(now);
    assert_eq!(
        summarize(&records, zone, now, "boat").average_seconds,
        Some(28_800.0)
    );
}

#[test]
fn midnight_and_weekends_are_split_before_aggregation() {
    let records = [segment(
        1,
        "2026-12-04T23:00:00+08:00",
        Some("2026-12-05T01:00:00+08:00"),
    )];
    let result = summarize(
        &records,
        chrono_tz::Asia::Shanghai,
        at("2026-12-05T09:00:00+08:00"),
        "boat",
    );
    assert_eq!(result.today.completed_seconds, 3600.0);
    assert_eq!(result.week[4].completed_seconds, 3600.0);
    assert_eq!(result.average_seconds, Some(3600.0));
}

#[test]
fn dst_transition_uses_elapsed_time() {
    let records = [segment(
        1,
        "2026-03-08T01:30:00-05:00",
        Some("2026-03-08T03:30:00-04:00"),
    )];
    let result = summarize(
        &records,
        chrono_tz::America::New_York,
        at("2026-03-08T09:00:00-04:00"),
        "boat",
    );
    assert_eq!(result.today.completed_seconds, 3600.0);
}

#[test]
fn restart_preserves_open_punch_skin_and_time_zone() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("clock.sqlite3");
    let start = at("2026-12-02T09:00:00+08:00");
    {
        let mut store = Store::open(&path, "Asia/Shanghai").unwrap();
        let original = store.start(start).unwrap().active_punch.unwrap();
        assert_eq!(
            store.start(start + 1).unwrap().active_punch.unwrap().id,
            original.id
        );
        store.set_skin("farm", start + 1).unwrap();
    }
    let mut store = Store::open(&path, "Europe/Paris").unwrap();
    let recovered = store.snapshot(start + 1000).unwrap();
    assert_eq!(recovered.timezone, "Asia/Shanghai");
    assert_eq!(recovered.skin, "farm");
    assert_eq!(recovered.active_punch.unwrap().start_ms, start);
    assert!(store.stop(start).is_err());
    let stopped = store.stop(start + 3600000).unwrap();
    assert_eq!(stopped.today.completed_seconds, 3600.0);
    assert!(stopped.active_punch.is_none());
    assert_eq!(
        store.stop(start + 7200000).unwrap().today.completed_seconds,
        3600.0
    );
}

#[test]
fn manual_intervals_reject_overlap_and_allow_adjacent_times() {
    let mut store = Store::open(std::path::Path::new(":memory:"), "Asia/Shanghai").unwrap();
    let start = at("2026-12-02T09:00:00+08:00");
    let midday = at("2026-12-02T12:00:00+08:00");
    let end = at("2026-12-02T17:00:00+08:00");
    let now = end + 1000;
    store.save(None, start, midday, now).unwrap();
    assert!(store.save(None, start, end, now).is_err());
    assert!(store.save(None, midday, now + 1, now).is_err());
    let saved = store.save(None, midday, end, now).unwrap();
    assert_eq!(saved.today.completed_seconds, 8.0 * 3600.0);
    let records = store.weekday_records(2, now).unwrap();
    assert_eq!(records.len(), 2);
    assert!(
        store
            .save(Some(records[0].punch.id), start, midday, now)
            .is_ok()
    );
}

#[test]
fn previous_day_left_open_is_not_settled_at_midnight() {
    let records = [segment(1, "2026-12-01T22:00:00+08:00", None)];
    let result = summarize(
        &records,
        chrono_tz::Asia::Shanghai,
        at("2026-12-02T07:00:00+08:00"),
        "boat",
    );
    assert!(result.stale_open);
    assert_eq!(result.week[1].running_seconds, 0.0);
    assert_eq!(result.today.running_seconds, 25_200.0);
    assert_eq!(result.average_seconds, None);
}

#[test]
fn a_failed_stop_does_not_settle_the_record() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("clock.sqlite3");
    let mut store = Store::open(&path, "Asia/Shanghai").unwrap();
    let start = at("2026-12-02T09:00:00+08:00");
    store.start(start).unwrap();
    let database = rusqlite::Connection::open(&path).unwrap();
    database
        .execute_batch(
            "CREATE TRIGGER stop_failure BEFORE UPDATE ON punches
         BEGIN SELECT RAISE(ABORT, 'forced test failure'); END;",
        )
        .unwrap();
    let now = start + 3_600_000;
    assert!(store.stop(now).is_err());
    let unchanged = store.snapshot(now).unwrap();
    assert!(unchanged.active_punch.is_some());
    assert_eq!(unchanged.today.completed_seconds, 0.0);
    assert_eq!(unchanged.average_seconds, None);
}

#[test]
fn editing_rejects_a_stale_week_or_zone_before_writing() {
    let mut store = Store::open(std::path::Path::new(":memory:"), "Asia/Shanghai").unwrap();
    let now = at("2026-12-02T01:00:00Z");
    assert!(store.check_week("Asia/Shanghai", "2026-11-30", now).is_ok());
    assert!(
        store
            .check_week("Asia/Shanghai", "2026-11-23", now)
            .is_err()
    );
    store.update_timezone("America/Los_Angeles");
    assert!(
        store
            .check_week("Asia/Shanghai", "2026-11-30", now)
            .is_err()
    );
}

#[test]
fn weekday_corrections_use_the_current_zone_and_reject_future_or_weekend_days() {
    let mut store = Store::open(std::path::Path::new(":memory:"), "Asia/Shanghai").unwrap();
    let now = at("2026-12-02T16:00:00Z");
    assert!(
        store
            .save_weekday(None, 3, "09:10:11", "10:11:12", now)
            .is_err()
    );
    store.update_timezone("America/Los_Angeles");
    let saved = store
        .save_weekday(None, 2, "06:10:11", "07:11:12", now)
        .unwrap();
    assert_eq!(saved.timezone, "America/Los_Angeles");
    assert_eq!(saved.today_weekday, 2);
    assert_eq!(saved.today.completed_seconds, 3661.0);
    let entry = &store.weekday_records(2, now).unwrap()[0];
    assert_eq!(entry.punch.start_ms, at("2026-12-02T06:10:11-08:00"));
    assert_eq!(entry.edit_weekday, Some(2));
    assert!(store.weekday_records(3, now).is_err());
    assert!(
        store
            .save_weekday(None, 5, "06:00:00", "07:00:00", now)
            .is_err()
    );
}

#[test]
fn editing_a_cross_midnight_record_keeps_the_original_end_weekday() {
    let mut store = Store::open(std::path::Path::new(":memory:"), "Asia/Shanghai").unwrap();
    let now = at("2026-12-02T12:00:00+08:00");
    let start = at("2026-12-01T23:30:00.321+08:00");
    let end = at("2026-12-02T01:30:00+08:00");
    store.save(None, start, end, now).unwrap();
    let entry = &store.weekday_records(2, now).unwrap()[0];
    assert_eq!(entry.edit_weekday, Some(1));
    assert_eq!(entry.end_weekday, Some(2));
    store
        .save_weekday(Some(entry.punch.id), 1, "23:30:00", "02:00:15", now)
        .unwrap();
    let saved = &store.weekday_records(1, now).unwrap()[0].punch;
    assert_eq!(saved.start_ms, start);
    assert_eq!(saved.end_ms, Some(at("2026-12-02T02:00:15+08:00")));
}
