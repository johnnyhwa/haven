use crate::{
    domain::{ClockError, DeletePunch, HistoryWeek, Punch, Snapshot, WeekRecord},
    stats::{business_index, local_date, monday, start_of_day, summarize},
};
use chrono::{Days, NaiveDate, NaiveTime, TimeZone, Timelike};
use chrono_tz::Tz;
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior, params};
use std::{path::Path, time::Duration};

type Result<T> = std::result::Result<T, ClockError>;

pub struct Store {
    connection: Connection,
    zone: Tz,
}

impl Store {
    pub fn open(path: &Path, initial_timezone: &str) -> Result<Self> {
        let mut connection = Connection::open(path)?;
        connection.busy_timeout(Duration::from_secs(3))?;
        let initial_zone = initial_timezone.parse::<Tz>().unwrap_or(chrono_tz::UTC);
        let migration = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version: i32 = migration.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if version == 0 {
            migration.execute_batch(include_str!("../migrations/001_init.sql"))?;
        }
        migration.execute(
            "INSERT OR IGNORE INTO settings(key, value) VALUES ('timezone', ?1), ('skin', 'boat')",
            [initial_zone.name()],
        )?;
        let zone = setting(&migration, "timezone")?
            .parse()
            .unwrap_or(initial_zone);
        migration.commit()?;
        Ok(Self { connection, zone })
    }

    pub fn snapshot(&self, now: i64) -> Result<Snapshot> {
        read_snapshot(&self.connection, self.zone, now)
    }

    pub fn update_timezone(&mut self, timezone: &str) {
        if let Ok(zone) = timezone.parse() {
            self.zone = zone;
        }
    }

    pub fn check_week(&self, timezone: &str, week_key: &str, now: i64) -> Result<()> {
        if timezone != self.zone.name()
            || week_key != monday(local_date(self.zone, now)).to_string()
        {
            return Err(ClockError::ChangedWeek);
        }
        Ok(())
    }

    pub fn start(&mut self, now: i64) -> Result<Snapshot> {
        self.write(now, |transaction| {
            if open_punch(transaction)?.is_some() {
                return Ok(());
            }
            if transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM punches WHERE end_ms > ?1)",
                [now],
                |row| row.get::<_, bool>(0),
            )? {
                return Err(ClockError::Overlap);
            }
            transaction.execute("INSERT INTO punches(start_ms) VALUES (?1)", [now])?;
            Ok(())
        })
    }

    pub fn stop(&mut self, now: i64) -> Result<Snapshot> {
        self.write(now, |transaction| {
            if let Some(punch) = open_punch(transaction)? {
                if now <= punch.start_ms {
                    return Err(ClockError::InvalidInterval);
                }
                transaction.execute(
                    "UPDATE punches SET end_ms = ?1 WHERE id = ?2",
                    params![now, punch.id],
                )?;
            }
            Ok(())
        })
    }

    pub fn save(&mut self, id: Option<i64>, start: i64, end: i64, now: i64) -> Result<Snapshot> {
        if start >= end || end > now {
            return Err(ClockError::InvalidInterval);
        }
        self.write(now, |transaction| {
            let overlaps = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM punches
                 WHERE start_ms < ?1 AND (end_ms IS NULL OR end_ms > ?2)
                 AND (?3 IS NULL OR id != ?3))",
                params![end, start, id],
                |row| row.get::<_, bool>(0),
            )?;
            if overlaps {
                return Err(ClockError::Overlap);
            }
            if let Some(id) = id {
                let updated = transaction.execute(
                    "UPDATE punches SET start_ms = ?1, end_ms = ?2 WHERE id = ?3",
                    params![start, end, id],
                )?;
                if updated == 0 {
                    return Err(ClockError::MissingPunch);
                }
            } else {
                transaction.execute(
                    "INSERT INTO punches(start_ms, end_ms) VALUES (?1, ?2)",
                    params![start, end],
                )?;
            }
            Ok(())
        })
    }

    pub fn weekday_records(&self, weekday: u8, now: i64) -> Result<Vec<WeekRecord>> {
        let (week, date) = self.weekday_date(weekday, now)?;
        let records = records_between(
            &self.connection,
            start_of_day(self.zone, date),
            start_of_day(self.zone, date + Days::new(1)),
        )?;
        Ok(records
            .into_iter()
            .map(|punch| {
                let start = business_index(week, local_date(self.zone, punch.start_ms));
                let end = punch
                    .end_ms
                    .and_then(|end| business_index(week, local_date(self.zone, end)));
                let edit_weekday = if punch.end_ms.is_none() || end.is_some() {
                    start
                } else {
                    None
                };
                WeekRecord {
                    punch,
                    edit_weekday,
                    end_weekday: end,
                }
            })
            .collect())
    }

    pub fn recent_weeks(&self, now: i64) -> Result<Vec<HistoryWeek>> {
        let mut boundary = start_of_day(self.zone, monday(local_date(self.zone, now)));
        let mut weeks = Vec::new();
        let mut latest = self.connection.prepare(
            "SELECT MAX(min(coalesce(end_ms, ?1), ?1)) FROM punches WHERE start_ms < ?1",
        )?;
        for _ in 0..4 {
            let Some(end) = latest.query_row([boundary], |row| row.get::<_, Option<i64>>(0))?
            else {
                break;
            };
            let week = monday(local_date(self.zone, end - 1));
            let start = start_of_day(self.zone, week);
            let next = start_of_day(self.zone, week + Days::new(7));
            let records = records_between(&self.connection, start, next)?;
            let average_seconds = summarize(&records, self.zone, next - 1, "").average_seconds;
            weeks.push(HistoryWeek {
                week_key: week.to_string(),
                records,
                average_seconds,
            });
            boundary = start;
        }
        Ok(weeks)
    }

    pub fn delete_weekday(&mut self, input: &DeletePunch, now: i64) -> Result<Snapshot> {
        self.check_week(&input.timezone, &input.week_key, now)?;
        let (_, date) = self.weekday_date(input.weekday, now)?;
        let start = start_of_day(self.zone, date);
        let end = start_of_day(self.zone, date + Days::new(1));
        self.write(now, |transaction| {
            let punch = &input.punch;
            let deleted = transaction.execute(
                "DELETE FROM punches WHERE id = ?1 AND start_ms = ?2 AND end_ms IS ?3
                 AND start_ms < ?5 AND (end_ms IS NULL OR end_ms > ?4)",
                params![punch.id, punch.start_ms, punch.end_ms, start, end],
            )?;
            if deleted == 0 {
                return Err(ClockError::MissingPunch);
            }
            Ok(())
        })
    }

    pub fn save_weekday(
        &mut self,
        id: Option<i64>,
        weekday: u8,
        start: &str,
        end: &str,
        now: i64,
    ) -> Result<Snapshot> {
        let (week, date) = self.weekday_date(weekday, now)?;
        let original = match id {
            Some(id) => Some(
                self.connection
                    .query_row(
                        "SELECT id, start_ms, end_ms FROM punches WHERE id = ?1",
                        [id],
                        punch_row,
                    )
                    .optional()?
                    .ok_or(ClockError::MissingPunch)?,
            ),
            None => None,
        };
        if original
            .as_ref()
            .is_some_and(|punch| local_date(self.zone, punch.start_ms) != date)
        {
            return Err(ClockError::InvalidWeekday);
        }
        let original_end = original.as_ref().and_then(|punch| punch.end_ms);
        let end_date = original_end.map_or(date, |time| local_date(self.zone, time));
        if business_index(week, end_date).is_none() {
            return Err(ClockError::InvalidWeekday);
        }
        let start_ms = self.parse_clock(date, start, original.map(|punch| punch.start_ms))?;
        let end_ms = self.parse_clock(end_date, end, original_end)?;
        self.save(id, start_ms, end_ms, now)
    }

    fn weekday_date(&self, weekday: u8, now: i64) -> Result<(NaiveDate, NaiveDate)> {
        let today = local_date(self.zone, now);
        let week = monday(today);
        let date = week + Days::new(u64::from(weekday));
        if weekday > 4 || date > today {
            return Err(ClockError::InvalidWeekday);
        }
        Ok((week, date))
    }

    fn parse_clock(&self, date: NaiveDate, input: &str, original: Option<i64>) -> Result<i64> {
        if input.len() != 8 {
            return Err(ClockError::InvalidTime);
        }
        let time =
            NaiveTime::parse_from_str(input, "%H:%M:%S").map_err(|_| ClockError::InvalidTime)?;
        if time.nanosecond() >= 1_000_000_000 {
            return Err(ClockError::InvalidTime);
        }
        if let Some(original) = original
            && let Some(previous) = self.zone.timestamp_millis_opt(original).single()
            && previous.date_naive() == date
            && previous.time().num_seconds_from_midnight() == time.num_seconds_from_midnight()
        {
            return Ok(original);
        }
        self.zone
            .from_local_datetime(&date.and_time(time))
            .single()
            .map(|value| value.timestamp_millis())
            .ok_or(ClockError::AmbiguousTime)
    }

    pub fn set_skin(&mut self, skin: &str, now: i64) -> Result<Snapshot> {
        if !matches!(
            skin,
            "boat" | "sonar" | "cafe" | "farm" | "inn" | "dota" | "wukong" | "space" | "sunset" | "osaka"
        ) {
            return Err(ClockError::UnknownSkin);
        }
        self.write(now, |transaction| {
            transaction.execute("UPDATE settings SET value = ?1 WHERE key = 'skin'", [skin])?;
            Ok(())
        })
    }

    fn write(
        &mut self,
        now: i64,
        action: impl FnOnce(&Transaction<'_>) -> Result<()>,
    ) -> Result<Snapshot> {
        let transaction = self
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        action(&transaction)?;
        let snapshot = read_snapshot(&transaction, self.zone, now)?;
        transaction.commit()?;
        Ok(snapshot)
    }
}

fn setting(connection: &Connection, key: &str) -> rusqlite::Result<String> {
    connection.query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
        row.get(0)
    })
}

fn punch_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Punch> {
    Ok(Punch {
        id: row.get(0)?,
        start_ms: row.get(1)?,
        end_ms: row.get(2)?,
    })
}

fn open_punch(connection: &Connection) -> rusqlite::Result<Option<Punch>> {
    connection
        .query_row(
            "SELECT id, start_ms, end_ms FROM punches WHERE end_ms IS NULL",
            [],
            punch_row,
        )
        .optional()
}

fn records_between(connection: &Connection, start: i64, end: i64) -> Result<Vec<Punch>> {
    let mut statement = connection.prepare(
        "SELECT id, start_ms, end_ms FROM punches
         WHERE start_ms < ?2 AND (end_ms IS NULL OR end_ms > ?1)
         ORDER BY start_ms, id",
    )?;
    let records = statement
        .query_map(params![start, end], punch_row)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(records)
}

fn read_snapshot(connection: &Connection, zone: Tz, now: i64) -> Result<Snapshot> {
    let today = local_date(zone, now);
    let mut records = records_between(
        connection,
        start_of_day(zone, monday(today)),
        start_of_day(zone, today + Days::new(1)),
    )?;
    if !records.iter().any(|punch| punch.end_ms.is_none()) {
        records.extend(open_punch(connection)?);
    }
    Ok(summarize(
        &records,
        zone,
        now,
        &setting(connection, "skin")?,
    ))
}
