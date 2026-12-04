//! Her schedule: reminders and appointments asked for in plain words ("remind me to call mom tomorrow at 6",
//! "I have a dentist appointment on Friday at 3pm"). The time is read from the words by the small parser below
//! (small models get date arithmetic wrong); kept in schedule.json and announced when due.

use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, sync::Mutex};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Reminder {
    pub id: u64,
    pub what: String,
    pub due: u64, // unix seconds
    #[serde(default)]
    pub created: u64,
    #[serde(default)]
    pub warned: bool, // the 15-minute heads-up was given
}

pub struct Schedule {
    path: PathBuf,
    items: Mutex<Vec<Reminder>>,
}

impl Schedule {
    pub fn open(path: PathBuf) -> Self {
        let items = fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        Self { path, items: Mutex::new(items) }
    }

    fn save(&self, items: &[Reminder]) -> Result<(), String> {
        fs::write(&self.path, serde_json::to_vec_pretty(items).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
    }

    pub fn add(&self, what: &str, due: u64, now: u64) -> Result<Reminder, String> {
        let mut items = self.items.lock().unwrap();
        let id = items.iter().map(|r| r.id).max().unwrap_or(0) + 1;
        let r = Reminder { id, what: what.trim().to_string(), due, created: now, warned: false };
        items.push(r.clone());
        self.save(&items)?;
        Ok(r)
    }

    /// Everything still to come, soonest first.
    pub fn list(&self) -> Vec<Reminder> {
        let mut v = self.items.lock().unwrap().clone();
        v.sort_by_key(|r| r.due);
        v
    }

    pub fn remove(&self, id: u64) -> Result<(), String> {
        let mut items = self.items.lock().unwrap();
        items.retain(|r| r.id != id);
        self.save(&items)
    }

    /// What to announce now, as (reminder, soon). One made more than 30 minutes ahead gets a heads-up
    /// 15 minutes before; at its time it's announced and dropped (also when the app was closed then).
    pub fn due(&self, now: u64) -> Vec<(Reminder, bool)> {
        let mut items = self.items.lock().unwrap();
        let mut out = vec![];
        for r in items.iter_mut() {
            if r.due <= now {
                out.push((r.clone(), false));
            } else if !r.warned && r.due <= now + 15 * 60 && r.due >= r.created + 30 * 60 {
                r.warned = true;
                out.push((r.clone(), true));
            }
        }
        if out.is_empty() { return out; }
        items.retain(|r| r.due > now);
        self.save(&items).ok();
        out
    }
}

/// Words that mean the user wants something on the schedule.
pub fn wants_reminder(text: &str) -> bool {
    const KEYS: [&str; 10] = ["remind me", "reminder", "appointment", "don't let me forget", "dont let me forget",
        "add to my schedule", "add to my calendar", "put on my schedule", "set an alarm", "schedule a"];
    let t = text.to_lowercase();
    KEYS.iter().any(|k| t.contains(k))
}

/// Questions about the schedule: "what's on my schedule?", "do I have any appointments?"
pub fn asks_schedule(text: &str) -> bool {
    let t = text.to_lowercase();
    ["schedule", "appointment", "reminder", "calendar", "agenda"].iter().any(|k| t.contains(k))
}

/// The user's local clock, from the UI: "YYYY-MM-DD HH:MM" and JavaScript's getTimezoneOffset() (minutes
/// to add to local time to get UTC).
#[derive(Clone, Copy, Debug)]
pub struct Clock {
    pub day: i64,    // local days since 1970-01-01
    pub minute: i64, // local minute of the day
    pub offset: i64,
    pub second: i64, // seconds into the minute, so "in 2 minutes" is exact
}

pub fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

pub fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + if m <= 2 { 1 } else { 0 }, m, d)
}

const WEEKDAYS: [&str; 7] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS: [&str; 12] = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAMES: [&str; 12] = ["january", "february", "march", "april", "may", "june", "july", "august", "september",
    "october", "november", "december"];

impl Clock {
    pub fn parse(local: &str, offset: i64) -> Option<Clock> {
        let (date, time) = local.trim().split_once(' ')?;
        let mut d = date.split('-').map(|p| p.parse::<i64>().ok());
        let (y, m, dd) = (d.next()??, d.next()??, d.next()??);
        let mut t = time.split(':');
        let (h, mi) = (t.next()?.parse::<i64>().ok()?, t.next()?.parse::<i64>().ok()?);
        let second = t.next().and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
        Some(Clock { day: days_from_civil(y, m, dd), minute: h * 60 + mi, offset, second })
    }
    pub fn now(&self) -> u64 { self.unix(self.day, self.minute) + self.second as u64 }
    pub fn unix(&self, day: i64, minute: i64) -> u64 { ((day * 1440 + minute + self.offset) * 60).max(0) as u64 }
    /// 0 = Sunday (1970-01-01 was a Thursday)
    pub fn weekday(day: i64) -> usize { (day + 4).rem_euclid(7) as usize }
    /// "Friday 28 Nov, 15:00" for a unix time, in the user's local time
    pub fn show(&self, t: u64) -> String {
        let local = t as i64 / 60 - self.offset;
        let (day, minute) = (local.div_euclid(1440), local.rem_euclid(1440));
        let (_, m, d) = civil_from_days(day);
        let mut wd = WEEKDAYS[Self::weekday(day)].to_string();
        wd[..1].make_ascii_uppercase();
        let mut mo = MONTHS[(m - 1) as usize].to_string();
        mo[..1].make_ascii_uppercase();
        format!("{wd} {d} {mo}, {:02}:{:02}", minute / 60, minute % 60)
    }
}

fn number(w: &str) -> Option<i64> {
    const WORDS: [&str; 13] = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    match w {
        "a" | "an" => Some(1),
        _ => w.parse().ok().or_else(|| WORDS.iter().position(|x| *x == w).map(|i| i as i64)),
    }
}

/// "3pm", "3:30", "15:30", "3:30pm" -> (hour, minute, Some(pm?)) ; ampm None when not said
fn clock_word(w: &str, next: Option<&str>) -> Option<(i64, i64, Option<bool>)> {
    let (core, mut ampm) = if let Some(c) = w.strip_suffix("pm") { (c, Some(true)) }
        else if let Some(c) = w.strip_suffix("am") { (c, Some(false)) } else { (w, None) };
    if ampm.is_none() {
        ampm = match next { Some("pm" | "p.m." | "p.m") => Some(true), Some("am" | "a.m." | "a.m") => Some(false), _ => None };
    }
    let (h, m) = match core.split_once(':') {
        Some((h, m)) => (h.parse::<i64>().ok()?, m.parse::<i64>().ok()?),
        None => (core.parse::<i64>().ok()?, 0),
    };
    if !(0..=23).contains(&h) || !(0..=59).contains(&m) { return None; }
    if core.contains(':') || ampm.is_some() { Some((h, m, ampm)) } else { None }
}

/// Cuts the time off a reminder's name: "stretch in 2 minutes" -> "stretch", "call mom tomorrow at 6" -> "call mom".
/// (The model often keeps it; the time is shown separately.)
pub fn strip_when(what: &str) -> String {
    let words: Vec<&str> = what.split_whitespace().collect();
    let low: Vec<String> = words.iter().map(|w| w.to_lowercase().trim_matches(|c: char| !(c.is_alphanumeric() || c == ':')).to_string()).collect();
    let day = |w: &str| WEEKDAYS.contains(&w) || MONTH_NAMES.contains(&w);
    let cut = (0..low.len()).find(|&i| {
        let (w, next) = (low[i].as_str(), low.get(i + 1).map(|s| s.as_str()).unwrap_or(""));
        (w == "in" && (number(next).is_some() || next == "half"))
            || (w == "at" && (next.starts_with(|c: char| c.is_ascii_digit()) || next == "noon" || next == "midnight"))
            || (matches!(w, "on" | "next" | "this") && day(next))
            || matches!(w, "tomorrow" | "today" | "tonight" | "noon" | "midnight")
            || day(w)
            || clock_word(w, Some(next)).is_some()
    });
    match cut {
        Some(i) if i > 0 => {
            let mut keep = &words[..i];
            while let Some(last) = keep.last() {
                if matches!(last.to_lowercase().as_str(), "on" | "at" | "in" | "by" | "for" | "and" | ",") { keep = &keep[..keep.len() - 1]; } else { break; }
            }
            keep.join(" ").trim_end_matches(|c: char| c == ',' || c == '.').to_string()
        }
        _ => what.trim().to_string(),
    }
}

/// When the message says the thing should happen, as unix seconds; None when it names no time or day.
pub fn when(text: &str, now: &Clock) -> Option<u64> {
    let lower = text.to_lowercase().replace("o'clock", "").replace("p.m.", "pm").replace("a.m.", "am");
    let words: Vec<String> = lower
        .split(|c: char| !(c.is_alphanumeric() || c == ':'))
        .filter(|w| !w.is_empty())
        .map(|w| w.trim_end_matches(':').to_string())
        .collect();
    let w = |i: usize| words.get(i).map(|s| s.as_str());

    // "in 20 minutes", "in an hour", "in half an hour", "in 2 days"
    for i in 0..words.len() {
        if words[i] != "in" { continue; }
        if w(i + 1) == Some("half") && matches!(w(i + 2), Some("an" | "a")) && w(i + 3).is_some_and(|u| u.starts_with("hour")) {
            return Some(now.now() + 30 * 60);
        }
        let (Some(n), Some(unit)) = (w(i + 1).and_then(number), w(i + 2)) else { continue };
        let mins = if unit.starts_with("min") { n } else if unit.starts_with("hour") || unit == "hr" || unit == "hrs" { n * 60 }
            else if unit.starts_with("day") { n * 1440 } else if unit.starts_with("week") { n * 10080 } else { continue };
        return Some(now.now() + mins as u64 * 60);
    }

    // the day
    let mut day: Option<i64> = None;
    if lower.contains("day after tomorrow") { day = Some(now.day + 2); }
    else if words.iter().any(|x| x == "tomorrow") { day = Some(now.day + 1); }
    else if words.iter().any(|x| x == "today" || x == "tonight") { day = Some(now.day); }
    if day.is_none() {
        if let Some(target) = words.iter().find_map(|x| WEEKDAYS.iter().position(|d| x == d)) {
            let delta = (target as i64 - Clock::weekday(now.day) as i64).rem_euclid(7);
            day = Some(now.day + if delta == 0 { 7 } else { delta });
        }
    }
    if day.is_none() {
        // "December 3", "3 December", "dec 3rd"
        let (year, _, _) = civil_from_days(now.day);
        for i in 0..words.len() {
            let Some(m) = MONTH_NAMES.iter().position(|mo| words[i] == *mo || (words[i].len() >= 3 && words[i] != "may" && mo.starts_with(words[i].as_str()) && MONTHS.contains(&&words[i][..3])))
                else { continue };
            let num = |s: Option<&str>| s.and_then(|s| s.trim_end_matches(|c: char| c.is_alphabetic()).parse::<i64>().ok()).filter(|d| (1..=31).contains(d));
            let Some(d) = num(w(i + 1)).or_else(|| if i > 0 { num(w(i - 1)) } else { None }) else { continue };
            let mut dd = days_from_civil(year, m as i64 + 1, d);
            if dd < now.day { dd = days_from_civil(year + 1, m as i64 + 1, d); }
            day = Some(dd);
            break;
        }
    }

    // the time
    let mut minute: Option<i64> = None;
    let mut ampm_known = true;
    if words.iter().any(|x| x == "noon" || x == "midday") { minute = Some(720); }
    else if words.iter().any(|x| x == "midnight") { minute = Some(1440); }
    for i in 0..words.len() {
        if minute.is_some() { break; }
        if let Some((h, m, ampm)) = clock_word(&words[i], w(i + 1)) {
            let h = match ampm { Some(true) if h < 12 => h + 12, Some(false) if h == 12 => 0, _ => h };
            minute = Some(h * 60 + m);
        } else if words[i] == "at" && w(i + 1).and_then(|x| clock_word(x, w(i + 2))).is_none() {
            if let Some(h) = w(i + 1).and_then(|x| x.parse::<i64>().ok()).filter(|h| (1..=23).contains(h)) {
                minute = Some(h * 60);
                ampm_known = h > 12;
            }
        }
    }
    if minute.is_none() {
        minute = if words.iter().any(|x| x == "morning") { Some(9 * 60) }
            else if words.iter().any(|x| x == "afternoon") { Some(15 * 60) }
            else if words.iter().any(|x| x == "evening" || x == "tonight") { Some(19 * 60) }
            else if words.iter().any(|x| x == "night") { Some(21 * 60) } else { None };
    }

    match (day, minute) {
        (None, None) => None,
        (Some(d), None) => {
            let t = now.unix(d, 9 * 60);
            (t > now.now()).then_some(t)
        }
        (None, Some(m)) => {
            // "at 3": the next 3 o'clock, morning or afternoon, whichever comes first
            let mut options = vec![m];
            if !ampm_known && m < 720 { options.push(m + 720); }
            options.iter().map(|&m| if m > now.minute { now.unix(now.day, m) } else { now.unix(now.day + 1, m) }).min()
        }
        (Some(d), Some(m)) => {
            // "tomorrow at 3" means 3 pm; "at 8" stays 8 am
            let m = if !ampm_known && m < 7 * 60 { m + 720 } else { m };
            let t = now.unix(d, m);
            if t > now.now() { Some(t) } else if !ampm_known && m < 720 && now.unix(d, m + 720) > now.now() { Some(now.unix(d, m + 720)) } else { None }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Friday 27 Nov 2026, 14:05, UTC+0
    fn clock() -> Clock { Clock::parse("2026-11-27 14:05", 0).unwrap() }
    fn at(text: &str) -> Option<String> { let c = clock(); when(text, &c).map(|t| c.show(t)) }

    #[test]
    fn calendar() {
        assert_eq!(civil_from_days(days_from_civil(2026, 11, 27)), (2026, 11, 27));
        assert_eq!(Clock::weekday(days_from_civil(2026, 11, 27)), 5); // a Friday
        assert_eq!(clock().now(), 1_795_788_300);
    }

    #[test]
    fn times() {
        assert_eq!(at("remind me to call mom in 20 minutes").as_deref(), Some("Friday 27 Nov, 14:25"));
        assert_eq!(at("remind me in an hour to stretch").as_deref(), Some("Friday 27 Nov, 15:05"));
        assert_eq!(at("in half an hour, check the oven").as_deref(), Some("Friday 27 Nov, 14:35"));
        assert_eq!(at("remind me tomorrow at 6pm to pay rent").as_deref(), Some("Saturday 28 Nov, 18:00"));
        assert_eq!(at("dentist appointment on Tuesday at 3:30 pm").as_deref(), Some("Tuesday 1 Dec, 15:30"));
        assert_eq!(at("remind me at 3 to call Ana").as_deref(), Some("Friday 27 Nov, 15:00"));
        assert_eq!(at("remind me at 9 to take the bins out").as_deref(), Some("Friday 27 Nov, 21:00"));
        assert_eq!(at("tomorrow at 8 I have a meeting").as_deref(), Some("Saturday 28 Nov, 08:00"));
        assert_eq!(at("meeting on friday at 10am").as_deref(), Some("Friday 4 Dec, 10:00"));
        assert_eq!(at("doctor on December 3 at 11:15").as_deref(), Some("Thursday 3 Dec, 11:15"));
        assert_eq!(at("remind me at 17:45 to leave").as_deref(), Some("Friday 27 Nov, 17:45"));
        assert_eq!(at("remind me tonight to water the plants").as_deref(), Some("Friday 27 Nov, 19:00"));
        assert_eq!(at("remind me at noon tomorrow").as_deref(), Some("Saturday 28 Nov, 12:00"));
        assert_eq!(at("remind me tomorrow to buy milk").as_deref(), Some("Saturday 28 Nov, 09:00"));
        assert_eq!(at("remind me to buy milk"), None);
        assert_eq!(at("I may go out"), None);
    }

    #[test]
    fn names() {
        assert_eq!(strip_when("stretch in 2 minutes"), "stretch");
        assert_eq!(strip_when("call mom tomorrow at 6pm"), "call mom");
        assert_eq!(strip_when("dentist appointment on Tuesday at 3:30 pm"), "dentist appointment");
        assert_eq!(strip_when("pay the rent"), "pay the rent");
        assert_eq!(strip_when("check in with Ana at 5"), "check in with Ana");
        assert_eq!(strip_when("tomorrow"), "tomorrow");
    }

    #[test]
    fn requests() {
        assert!(wants_reminder("Remind me to call mom"));
        assert!(wants_reminder("I have a dentist appointment on Friday"));
        assert!(!wants_reminder("what's the weather"));
        assert_eq!(at("remind me at 9 am to run").as_deref(), Some("Saturday 28 Nov, 09:00"));
        assert_eq!(at("remind me to go to the market at 5pm").as_deref(), Some("Friday 27 Nov, 17:00"));
        assert_eq!(at("remind me on dec 3rd").as_deref(), Some("Thursday 3 Dec, 09:00"));
        assert_eq!(at("may I set one? remind me on May 4 at 10am").as_deref(), Some("Tuesday 4 May, 10:00"));
    }
}
