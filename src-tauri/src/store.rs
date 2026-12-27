use crate::engine::Result;
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use tauri::Manager;
fn init(c: &Connection) -> rusqlite::Result<()> {
    c.busy_timeout(std::time::Duration::from_secs(5))?;
    c.execute_batch("PRAGMA secure_delete=ON;")?;
    match c.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))? {
        2 => return Ok(()),
        0 | 1 => {}
        _ => return Err(rusqlite::Error::InvalidQuery),
    }
    // Only migrations need a write lock. Two first-launch readers may race here.
    c.execute_batch("BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS state(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,size INTEGER,pages INTEGER);
 CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(doc UNINDEXED,page UNINDEXED,body);
 CREATE TABLE IF NOT EXISTS messages(chat TEXT NOT NULL, position INTEGER NOT NULL, data TEXT NOT NULL,body TEXT NOT NULL,UNIQUE(chat,position));
 CREATE VIRTUAL TABLE IF NOT EXISTS message_index USING fts5(body);
 CREATE TRIGGER IF NOT EXISTS add_text AFTER INSERT ON messages BEGIN INSERT INTO message_index(rowid,body) VALUES(new.rowid,new.body);END;
 CREATE TRIGGER IF NOT EXISTS update_text AFTER UPDATE ON messages BEGIN UPDATE message_index SET body=new.body WHERE rowid=new.rowid;END;
 CREATE TRIGGER IF NOT EXISTS remove_text AFTER DELETE ON messages BEGIN DELETE FROM message_index WHERE rowid=old.rowid;END;
 PRAGMA user_version=2;COMMIT;")
}
fn db(app: &tauri::AppHandle) -> Result<Connection> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "App storage unavailable")?;
    std::fs::create_dir_all(&dir).map_err(|_| "Cannot create data folder")?;
    let c = Connection::open(dir.join("liteai.db"))
        .map_err(|_| "Cannot open LiteAI database. Check permissions.")?;
    init(&c).map_err(|_| "Database setup failed. Back up liteai.db before repairing.")?;
    Ok(c)
}
fn index(c: &mut Connection, name: String, size: u64, pages: Vec<String>) -> rusqlite::Result<i64> {
    let tx = c.transaction()?;
    tx.execute(
        "INSERT INTO docs(name,size,pages) VALUES(?,?,?)",
        params![name, size, pages.len()],
    )?;
    let id = tx.last_insert_rowid();
    for (i, page) in pages.iter().enumerate() {
        for chunk in page.chars().collect::<Vec<_>>().chunks(700) {
            let body: String = chunk.iter().collect();
            if !body.trim().is_empty() {
                tx.execute(
                    "INSERT INTO chunks(doc,page,body) VALUES(?,?,?)",
                    params![id, i + 1, body],
                )?;
            }
        }
    }
    tx.commit()?;
    Ok(id)
}
fn query(c: &mut Connection, op: &str, id: i64, data: String) -> rusqlite::Result<Value> {
    match op {
        "load" => crate::history::load(c),
        "save" => crate::history::save(c, &data),
        "messages" => crate::history::messages(c, &data),
        "search" => crate::history::search(c, &data),
        "clear_docs" => {
            let tx = c.transaction()?;
            tx.execute_batch("DELETE FROM docs;DELETE FROM chunks;")?;
            tx.commit()?;
            Ok(Value::Null)
        }
        "remove" => {
            let tx = c.transaction()?;
            tx.execute("DELETE FROM chunks WHERE doc=?", [id])?;
            tx.execute("DELETE FROM docs WHERE id=?", [id])?;
            tx.commit()?;
            Ok(Value::Null)
        }
        "docs" => {
            let mut stmt = c.prepare("SELECT id,name,size,pages FROM docs ORDER BY id DESC")?;
            let rows=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,i64>(0)?,"name":r.get::<_,String>(1)?,"size":r.get::<_,i64>(2)?,"pages":r.get::<_,i64>(3)?})))?.collect::<rusqlite::Result<Vec<_>>>()?;
            Ok(json!(rows))
        }
        "find" => {
            let terms = data
                .split(|ch: char| !ch.is_alphanumeric())
                .filter(|t| t.chars().count() > 2)
                .take(24)
                .map(|t| format!(r#""{t}""#))
                .collect::<Vec<_>>()
                .join(" OR ");
            for search in [true, false] {
                if search && terms.is_empty() {
                    continue;
                }
                let mut stmt=c.prepare(if search{"SELECT page,body FROM chunks WHERE doc=?1 AND chunks MATCH ?2 ORDER BY rank LIMIT 3"}else{"SELECT page,body FROM chunks WHERE doc=?1 AND ?2 IS NOT NULL ORDER BY rowid LIMIT 3"})?;
                let rows = stmt
                    .query_map(params![id, terms], |r| {
                        Ok(json!({"page":r.get::<_,i64>(0)?,"body":r.get::<_,String>(1)?}))
                    })?
                    .collect::<rusqlite::Result<Vec<_>>>()?;
                if !rows.is_empty() {
                    return Ok(json!(rows));
                }
            }
            Ok(json!([]))
        }
        _ => Err(rusqlite::Error::InvalidQuery),
    }
}
#[tauri::command]
pub async fn dropped(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<i64> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected file contents.".into());
    };
    if bytes.is_empty() || bytes.len() > 12000000 {
        return Err("Drop a nonempty document under 12 MB.".into());
    }
    let raw = request
        .headers()
        .get("x-document")
        .and_then(|v| v.to_str().ok())
        .ok_or("Missing file name")?;
    let name = urlencoding::decode(raw)
        .map_err(|_| "Invalid document name")?
        .into_owned();
    if name.contains(['/', '\\']) || name.len() > 1024 {
        return Err("Invalid document name".into());
    }
    let body = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let len = body.len() as u64;
        let pages = match name
            .rsplit('.')
            .next()
            .unwrap_or_default()
            .to_lowercase()
            .as_str()
        {
            "txt" | "md" => vec![String::from_utf8(body).map_err(|_| "Use UTF-8 text")?],
            "pdf" => pdf_extract::extract_text_from_mem_by_pages(&body)
                .map_err(|_| "Try an unlocked PDF with text")?,
            _ => return Err("Choose PDF, TXT or Markdown.".into()),
        };
        if pages.iter().all(|s| s.trim().is_empty())
            || pages.iter().map(String::len).sum::<usize>() > 6000000
        {
            return Err("No usable text or too much content. Try a smaller file.".into());
        }
        index(&mut db(&app)?, name, len, pages).map_err(|_| "Document indexing failed.".into())
    })
    .await
    .map_err(|_| "Could not process the dropped file.")?
}
#[tauri::command]
pub async fn storage(app: tauri::AppHandle, op: String, id: i64, data: String) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut c = db(&app)?;
        if op == "import" {
            let Some(path) = rfd::FileDialog::new()
                .add_filter("Documents", &["txt", "md", "pdf"])
                .pick_file()
            else {
                return Ok(Value::Null);
            };
            let size = path.metadata().map_err(|_| "Cannot access document")?.len();
            if size > 12_000_000 {
                return Err("Choose a file under 12 MB.".into());
            }
            let pages = match path
                .extension()
                .unwrap_or_default()
                .to_string_lossy()
                .to_lowercase()
                .as_str()
            {
                "pdf" => pdf_extract::extract_text_by_pages(&path)
                    .map_err(|_| "Cannot read this PDF. Try an unlocked text PDF.")?,
                "txt" | "md" => vec![std::fs::read_to_string(&path)
                    .map_err(|_| "Save the text as UTF-8 and retry.")?],
                _ => return Err("Choose PDF, TXT or Markdown.".into()),
            };
            if pages.iter().all(|p| p.trim().is_empty()) {
                return Err("No readable text. Scans require OCR.".into());
            }
            if pages.iter().map(String::len).sum::<usize>() > 6000000 {
                return Err("Too much text. Split the document.".into());
            }
            return index(
                &mut c,
                path.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned(),
                size,
                pages,
            )
            .map(Value::from)
            .map_err(|_| "Indexing failed. Check disk space.".into());
        }
        if op == "read_prompts" {
            let Some(path) = rfd::FileDialog::new()
                .add_filter("Prompt list", &["json"])
                .pick_file()
            else {
                return Ok(Value::Null);
            };
            if path
                .metadata()
                .map_err(|_| "Cannot read prompt list")?
                .len()
                > 1000000
            {
                return Err("Choose a JSON file under 1 MB.".into());
            }
            return std::fs::read_to_string(path)
                .map(Value::String)
                .map_err(|_| "Choose UTF-8 JSON.".into());
        }
        if op == "export" || op == "export_prompts" || op == "export_data" {
            if let Some(path) = rfd::FileDialog::new()
                .set_file_name(if op == "export" {
                    "LiteAI.md"
                } else if op == "export_data" {
                    "LiteAI-workspace.json"
                } else {
                    "prompts.json"
                })
                .save_file()
            {
                std::fs::write(path, data).map_err(|_| "Cannot save export")?
            }
            return Ok(Value::Null);
        }
        query(&mut c, &op, id, data)
            .map_err(|_| "Database operation failed. Check storage and retry.".into())
    })
    .await
    .map_err(|_| "Document or storage task failed. Try a smaller file.")?
}
#[test]
fn persistence() {
    let mut c = Connection::open_in_memory().unwrap();
    init(&c).unwrap();
    init(&c).unwrap();
    let old=json!({"c":{"restore":true},"list":[{"id":"a","m":[{"content":"hello"}]},{"id":"b","m":[{"content":"happy"}]}]}).to_string();
    c.execute("INSERT INTO state VALUES('workspace',?)", [&old])
        .unwrap();
    query(&mut c, "save", 0, old).unwrap();
    let raw = crate::history::load(&c).unwrap();
    let state: Value = serde_json::from_str(raw.as_str().unwrap()).unwrap();
    assert_eq!(state["list"][0]["m"][0]["content"], "hello");
    assert_eq!(state["list"][1]["lazy"], true);
    crate::history::save(&mut c, raw.as_str().unwrap()).unwrap();
    assert_eq!(crate::history::search(&c, "happ").unwrap(), json!(["b"]));
    crate::history::save(&mut c, r#"{"list":[]}"#).unwrap();
    assert_eq!(crate::history::search(&c, "hello").unwrap(), json!([]));
    let id = index(
        &mut c,
        "A".into(),
        20,
        vec!["a".repeat(720), "second unique".into()],
    )
    .unwrap();
    assert_eq!(
        query(&mut c, "find", id, "unique".into()).unwrap()[0]["page"],
        2
    );
    query(&mut c, "remove", id, String::new()).unwrap();
    assert_eq!(query(&mut c, "docs", 0, String::new()).unwrap(), json!([]));
}
#[test]
fn concurrent_first_launch() {
    let file = std::env::temp_dir().join(format!(
        "liteai-migration-{}-{}.db",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    let threads: Vec<_> = (0..5)
        .map(|_| {
            let f = file.clone();
            std::thread::spawn(move || {
                let c = Connection::open(f).unwrap();
                for _ in 0..10 {
                    init(&c).unwrap();
                    crate::history::load(&c).unwrap();
                }
            })
        })
        .collect();
    for t in threads {
        t.join().unwrap()
    }
    std::fs::remove_file(file).unwrap()
}
