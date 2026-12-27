use reqwest::{Client, Response};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{sync::Mutex, time::Duration};
use tokio::sync::oneshot;

pub type Result<T> = std::result::Result<T, String>;
pub mod cloud;
const BASE: &str = "http://127.0.0.1:11434/api";
pub struct Engine {
    client: Client,
    active: Mutex<Option<(String, oneshot::Sender<()>)>>,
}
impl Default for Engine {
    fn default() -> Self {
        Self {
            client: Client::builder()
                .no_proxy()
                .redirect(reqwest::redirect::Policy::none())
                .connect_timeout(Duration::from_secs(3))
                .build()
                .unwrap(),
            active: Mutex::default(),
        }
    }
}
fn network(e: reqwest::Error) -> String {
    if e.is_timeout() {
        "Request timed out. Try a smaller model or increase the timeout."
    } else {
        "Ollama unavailable. Start Ollama and check the connection."
    }
    .into()
}
async fn checked(res: reqwest::RequestBuilder) -> Result<Response> {
    let r = res.send().await.map_err(network)?;
    if !r.status().is_success() {
        return Err(r
            .json::<Value>()
            .await
            .ok()
            .and_then(|v| v["error"].as_str().map(String::from))
            .unwrap_or("Ollama rejected this request. Refresh models and try again.".into()));
    }
    Ok(r)
}
async fn get(c: &Client, path: &str) -> Result<Value> {
    checked(
        c.get(format!("{BASE}/{path}"))
            .timeout(Duration::from_secs(5)),
    )
    .await?
    .json()
    .await
    .map_err(network)
}
fn local(v: &Value) -> bool {
    v.get("remote_host").is_none()
        && v.get("remote_model").is_none()
        && v["name"]
            .as_str()
            .is_some_and(|s| !s.to_lowercase().contains("cloud"))
}
#[tauri::command]
pub async fn status(engine: tauri::State<'_, Engine>) -> Result<Value> {
    let c = &engine.client;
    let (tags, version, ps) = tokio::join!(get(c, "tags"), get(c, "version"), get(c, "ps"));
    let mut tags = tags?;
    tags["models"]
        .as_array_mut()
        .ok_or("Invalid Ollama model list. Update Ollama.")?
        .retain(local);
    Ok(
        json!({"models":tags["models"],"version":version.unwrap_or_default()["version"],"running":ps.unwrap_or_default()["models"]}),
    )
}
#[derive(Deserialize, Serialize)]
pub struct Message {
    role: String,
    content: String,
}
#[derive(Deserialize)]
pub struct Job {
    provider: Option<String>,
    id: String,
    action: String,
    model: String,
    #[serde(default)]
    messages: Vec<Message>,
    options: Option<Value>,
    timeout: Option<u64>,
    keep: Option<u64>,
}
#[tauri::command]
pub fn cancel(engine: tauri::State<'_, Engine>, id: String) {
    let mut active = engine.active.lock().unwrap();
    if active.as_ref().is_some_and(|a| a.0 == id) {
        if let Some((_, s)) = active.take() {
            let _ = s.send(());
        }
    }
}
fn decode(b: &[u8]) -> Result<Value> {
    let v: Value = serde_json::from_slice(b)
        .map_err(|_| "Invalid Ollama stream. Update the engine and retry.")?;
    if let Some(e) = v["error"].as_str() {
        return Err(e.into());
    }
    Ok(v)
}
async fn stream(mut res: Response, emit: impl Fn(Value) -> Result<()>) -> Result<Value> {
    let mut buf = Vec::new();
    let mut full_text = String::new();
    loop {
        let chunk = res.chunk().await.map_err(network)?;
        let data = chunk.as_deref().unwrap_or(b"\n");
        for part in data.split_inclusive(|b| *b == 10) {
            buf.extend(part.iter().copied());
            if buf.len() > 4_000_000 {
                return Err("Stream record too large".into());
            }
            if buf.last() != Some(&10) {
                continue;
            }
            if buf.iter().all(u8::is_ascii_whitespace) {
                buf.clear();
                continue;
            }
            let mut v = decode(&buf)?;
            if let Some(t) = v["message"]["content"].as_str() {
                full_text.push_str(t);
            }
            buf.clear();
            let done = v["done"] == true || v["status"] == "success";
            emit(v.clone())?;
            if done {
                v["full_text"] = json!(full_text);
                return Ok(v);
            }
        }
        if chunk.is_none() {
            return Err("Stream interrupted. Check Ollama and retry.".into());
        }
    }
}
async fn run(c: &Client, j: Job, emit: impl Fn(Value) -> Result<()>) -> Result<Value> {
    if let Some(provider) = &j.provider {
        if j.action != "chat" {
            return Err("Cloud provider only supports chat.".into());
        }
        return cloud::chat(&j, provider, emit).await;
    }
    if j.action == "pull" {
        cloud::external()?
    }
    let model = j.model;
    if model.is_empty()
        || model.len() > 256
        || model.contains("..")
        || model.to_lowercase().contains("cloud")
        || !model
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._:-/".contains(&b))
    {
        return Err("Choose a valid local model".into());
    }
    let mut body = json!({"model":model});
    let mut seconds = 30;
    if j.action == "chat" {
        if j.messages.is_empty()
            || j.messages.iter().any(|m| {
                !matches!(m.role.as_str(), "assistant" | "system" | "user")
                    || m.content.len() > 500000
            })
        {
            return Err("Check message length and retry.".into());
        }
        let show = checked(
            c.post(format!("{BASE}/show"))
                .json(&body)
                .timeout(Duration::from_secs(12)),
        )
        .await?
        .json::<Value>()
        .await
        .map_err(network)?;
        if show.get("remote_host").is_some() || show.get("remote_model").is_some() {
            return Err("Remote models are disabled.".into());
        }
        let opts = j.options.unwrap_or(json!({}));
        for (key, val) in opts.as_object().ok_or("Invalid settings")? {
            let max = match key.as_str() {
                "num_ctx" => 32768,
                "num_predict" => 8192,
                "temperature" | "repeat_penalty" => 2,
                "top_p" => 1,
                "top_k" => 200,
                "seed" => 2147483647,
                "num_thread" => 128,
                _ => return Err("Unsupported setting".into()),
            };
            if !val.as_f64().is_some_and(|n| n >= 0. && n <= max as f64) {
                return Err(format!("Check {key} in Settings"));
            }
        }
        seconds = j.timeout.unwrap_or(300).clamp(10, 3600);
        body = json!({"model":model,"stream":true,"messages":j.messages,"options":opts,"keep_alive":format!("{}s",j.keep.unwrap_or(30).min(3600))});
    }
    let req = match j.action.as_str() {
        "delete" => c.delete(format!("{BASE}/delete")),
        "unload" => {
            body["keep_alive"] = json!(0);
            body["stream"] = json!(false);
            c.post(format!("{BASE}/generate"))
        }
        "pull" => {
            if !matches!(
                model.as_str(),
                "qwen2.5:0.5b" | "qwen2.5:1.5b" | "qwen2.5:3b"
            ) {
                return Err("Unknown catalog model".into());
            }
            seconds = 14400;
            c.post(format!("{BASE}/pull"))
        }
        "chat" => c.post(format!("{BASE}/chat")),
        _ => return Err("Unknown operation".into()),
    };
    let r = checked(req.json(&body).timeout(Duration::from_secs(seconds))).await?;
    if matches!(j.action.as_str(), "chat" | "pull") {
        stream(r, emit).await
    } else {
        Ok(Value::Null)
    }
}
#[tauri::command]
pub async fn execute(
    engine: tauri::State<'_, Engine>,
    job: Job,
    events: tauri::ipc::Channel<Value>,
) -> Result<Value> {
    let (tx, rx) = oneshot::channel();
    let id = job.id.clone();
    {
        let mut a = engine.active.lock().unwrap();
        if a.is_some() {
            return Err("Finish the active task first.".into());
        }
        *a = Some((id.clone(), tx));
    }
    let result = tokio::select! {_=rx=>Err("Stopped".into()),r=run(&engine.client,job,|v|events.send(v).map_err(|_|"Window closed".into()))=>r};
    let mut a = engine.active.lock().unwrap();
    if a.as_ref().is_some_and(|a| a.0 == id) {
        *a = None
    }
    result
}

#[cfg(test)]
mod tests;
