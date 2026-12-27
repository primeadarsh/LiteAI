use rusqlite::{params, Connection, OptionalExtension, Result};
use serde_json::{json, Value};
fn parse(raw: &str) -> Result<Value> {
    serde_json::from_str(raw).map_err(|_| rusqlite::Error::InvalidQuery)
}
pub fn messages(c: &Connection, id: &str) -> Result<Value> {
    let mut stmt = c.prepare("SELECT data FROM messages WHERE chat=? ORDER BY position")?;
    let rows = stmt
        .query_map([id], |r| parse(&r.get::<_, String>(0)?))?
        .collect::<Result<Vec<_>>>()?;
    Ok(Value::Array(rows))
}
pub fn load(c: &Connection) -> Result<Value> {
    let raw = c
        .query_row("SELECT data FROM state WHERE id='workspace'", [], |r| {
            r.get::<_, String>(0)
        })
        .optional()?;
    let Some(raw) = raw else {
        return Ok(Value::Null);
    };
    let mut state = parse(&raw)?;
    if state["c"]["restore"] != false {
        if let Some(chat) = state["list"].as_array_mut().and_then(|l| l.first_mut()) {
            if chat["lazy"] == true {
                chat["m"] = messages(c, chat["id"].as_str().ok_or(rusqlite::Error::InvalidQuery)?)?;
                chat["lazy"] = json!(false);
            }
        }
    }
    Ok(Value::String(state.to_string()))
}
pub fn save(c: &mut Connection, raw: &str) -> Result<Value> {
    let mut state = parse(raw)?;
    let list = state["list"]
        .as_array_mut()
        .ok_or(rusqlite::Error::InvalidQuery)?;
    let tx = c.transaction()?;
    tx.execute_batch(
        "CREATE TEMP TABLE IF NOT EXISTS kept(id TEXT PRIMARY KEY);DELETE FROM kept;",
    )?;
    for chat in list {
        let id = chat["id"]
            .as_str()
            .ok_or(rusqlite::Error::InvalidQuery)?
            .to_owned();
        tx.execute("INSERT INTO kept VALUES(?)", [&id])?;
        if chat["lazy"] == true {
            continue;
        }
        let rows = chat["m"].as_array().ok_or(rusqlite::Error::InvalidQuery)?;
        tx.execute(
            "DELETE FROM messages WHERE chat=? AND position>=?",
            params![id, rows.len()],
        )?;
        for (i, msg) in rows.iter().enumerate() {
            tx.prepare_cached("INSERT INTO messages(chat,position,data,body) VALUES(?,?,?,?) ON CONFLICT(chat,position) DO UPDATE SET data=excluded.data,body=excluded.body WHERE messages.data<>excluded.data")?.execute(params![id,i,msg.to_string(),msg["content"].as_str().unwrap_or_default()])?;
        }
        chat["lazy"] = json!(!rows.is_empty());
        chat["m"] = json!([]);
    }
    tx.execute(
        "DELETE FROM messages WHERE chat NOT IN(SELECT id FROM kept)",
        [],
    )?;
    tx.execute(
        "INSERT OR REPLACE INTO state VALUES('workspace',?)",
        [state.to_string()],
    )?;
    tx.commit()?;
    Ok(Value::Null)
}
pub fn search(c: &Connection, q: &str) -> Result<Value> {
    let mut s=c.prepare("SELECT DISTINCT m.chat FROM message_index i JOIN messages m ON m.rowid=i.rowid WHERE message_index MATCH ? LIMIT 150")?;
    let terms = q
        .split_whitespace()
        .take(12)
        .map(|w| format!("\"{}\"*", w.replace('"', "\"\"")))
        .collect::<Vec<_>>()
        .join(" AND ");
    if terms.is_empty() {
        return Ok(json!([]));
    }
    let ids = s
        .query_map([terms], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>>>()?;
    Ok(json!(ids))
}
