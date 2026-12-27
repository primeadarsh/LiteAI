//! Explicit, session-only cloud routing. Credentials never enter workspace storage.
use super::*;
use keyring::Entry;
use std::sync::atomic::{AtomicBool, Ordering};
static OFFLINE: AtomicBool = AtomicBool::new(true);
#[tauri::command]
pub fn privacy(offline: bool) {
    OFFLINE.store(offline, Ordering::Release)
}
pub fn external() -> Result<()> {
    if OFFLINE.load(Ordering::Acquire) {
        Err("Offline mode is enabled.".into())
    } else {
        Ok(())
    }
}
fn endpoint(provider: &str) -> Result<&'static str> {
    match provider {
        "OpenAI" => Ok("https://api.openai.com/v1"),
        "Gemini" => Ok("https://generativelanguage.googleapis.com/v1beta/openai"),
        "OpenRouter" => Ok("https://openrouter.ai/api/v1"),
        _ => Err("Choose a supported provider.".into()),
    }
}
fn vault(provider: &str) -> Result<Entry> {
    endpoint(provider)?;
    Entry::new("com.primeadarsh.liteai", provider)
        .map_err(|_| "Windows Credential Manager unavailable.".into())
}
fn key(provider: &str) -> Result<String> {
    vault(provider)?
        .get_password()
        .map_err(|_| "No accessible key. Reconnect the provider in Settings.".into())
}
fn remote() -> Result<Client> {
    external()?;
    Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .build()
        .map_err(|_| "Secure connection unavailable.".into())
}
async fn request(req: reqwest::RequestBuilder) -> Result<Response> {
    external()?;
    let r = req.send().await.map_err(|e| {
        if e.is_timeout() {
            "Provider timed out. Retry."
        } else {
            "Provider unreachable. Check your network."
        }
    })?;
    match r.status().as_u16() {
        200..=299 => Ok(r),
        401 | 403 => Err("Access denied. Check your API key and model permissions.".into()),
        402 => Err("Check provider credits or billing.".into()),
        429 => Err("Rate limit or quota reached. Check usage before retrying.".into()),
        _ => Err(format!(
            "Provider returned HTTP {}. Select another chat model or retry.",
            r.status().as_u16()
        )),
    }
}
#[tauri::command]
pub async fn account(
    provider: String,
    action: String,
    secret: Option<String>,
) -> Result<Vec<String>> {
    let entry = vault(&provider)?;
    if action == "remove" {
        entry
            .delete_credential()
            .map_err(|_| "Could not remove the key. Check Windows Credential Manager.")?;
        return Ok(vec![]);
    }
    let token = match action.as_str() {
        "save" | "test" => secret
            .filter(|s| !s.trim().is_empty() && s.len() < 2000)
            .ok_or("Enter an API key.")?,
        "list" => key(&provider)?,
        _ => return Err("Unknown credential operation.".into()),
    };
    if provider == "OpenRouter" {
        request(
            remote()?
                .get("https://openrouter.ai/api/v1/key")
                .bearer_auth(token.trim())
                .timeout(Duration::from_secs(15)),
        )
        .await?;
    }
    let url = format!("{}/models", endpoint(&provider)?);
    let data = request(
        remote()?
            .get(url)
            .bearer_auth(token.trim())
            .timeout(Duration::from_secs(20)),
    )
    .await
    .map_err(|e| {
        if e.contains("HTTP 400") {
            "The provider rejected the key. Check the key and account.".to_string()
        } else {
            e
        }
    })?
    .json::<Value>()
    .await
    .map_err(|_| "Unexpected model list.")?;
    let mut ids = data["data"]
        .as_array()
        .ok_or("Provider sent no model list.")?
        .iter()
        .filter_map(|v| v["id"].as_str().map(str::to_string))
        .collect::<Vec<_>>();
    ids.sort();
    if action == "save" {
        entry.set_password(token.trim()).map_err(|_| {
            "Key verified, but Windows could not store it. Nothing was saved locally by LiteAI."
        })?;
    }
    Ok(ids)
}
fn delta(line: &[u8]) -> Result<Option<Value>> {
    let Some(data) = line.strip_prefix(b"data:") else {
        return Ok(None);
    };
    let text = std::str::from_utf8(data)
        .map_err(|_| "Invalid response encoding.")?
        .trim();
    if text == "[DONE]" {
        return Ok(Some(json!({"done":true})));
    }
    let v: Value = serde_json::from_str(text).map_err(|_| "Invalid streaming response.")?;
    if v.get("error").is_some() {
        return Err("Provider stopped the response. Check model availability and quota.".into());
    }
    Ok(Some(
        json!({"message":{"content":v["choices"][0]["delta"]["content"]},"usage":v["usage"]}),
    ))
}
pub async fn chat(j: &Job, provider: &str, emit: impl Fn(Value) -> Result<()>) -> Result<Value> {
    let url = format!("{}/chat/completions", endpoint(provider)?);
    if j.messages.is_empty()
        || j.messages.iter().any(|m| {
            m.content.len() > 500000 || !matches!(m.role.as_str(), "system" | "assistant" | "user")
        })
        || j.model.len() > 300
    {
        return Err("Invalid cloud request.".into());
    }
    let mut res = request(
        remote()?
            .post(url)
            .bearer_auth(key(provider)?)
            .timeout(Duration::from_secs(
                j.timeout.unwrap_or(300).clamp(10, 3600),
            ))
            .json(&json!({"model":j.model,"messages":j.messages,"stream":true})),
    )
    .await?;
    let mut buffer: Vec<u8> = Vec::new();
    let mut full = String::new();
    let mut usage = Value::Null;
    while let Some(chunk) = res
        .chunk()
        .await
        .map_err(|_| "Cloud connection interrupted.")?
    {
        external()?;
        for part in chunk.split_inclusive(|b| *b == 10) {
            buffer.extend_from_slice(part);
            if buffer.len() > 2000000 {
                return Err("Provider record too large.".into());
            }
            if buffer.last() != Some(&10) {
                continue;
            }
            if let Some(frame) = delta(&buffer)? {
                if frame["done"] == true {
                    return Ok(json!({"full_text":full,"usage":usage,"done":true}));
                }
                if !frame["usage"].is_null() {
                    usage = frame["usage"].clone()
                }
                if let Some(text) = frame["message"]["content"].as_str() {
                    full.push_str(text);
                    emit(frame)?
                }
            }
            buffer.clear()
        }
    }
    Err("Cloud stream interrupted. Retry when connected.".into())
}
#[test]
fn cloud_frames() {
    assert!(endpoint("http://other").is_err());
    assert!(vault("Unknown").is_err());
    assert!(delta(b"data: invalid").is_err());
    assert_eq!(
        delta(br#"data: {"choices":[{"delta":{"content":"ok"}}]}"#)
            .unwrap()
            .unwrap()["message"]["content"],
        "ok"
    );
    assert_eq!(delta(b"data: [DONE]").unwrap().unwrap()["done"], true)
}
#[cfg(windows)]
#[test]
#[ignore = "requires interactive Windows Credential Manager"]
fn credential_roundtrip() {
    let token = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos()
        .to_string();
    let entry = Entry::new("com.primeadarsh.liteai.test", &token).unwrap();
    assert!(matches!(entry.get_password(), Err(keyring::Error::NoEntry)));
    entry.set_password("liteai-test-only").unwrap();
    let first = entry.get_password();
    entry.set_password("liteai-replaced").unwrap();
    let second = entry.get_password();
    entry.delete_credential().unwrap();
    assert!(first.unwrap() == "liteai-test-only");
    assert!(second.unwrap() == "liteai-replaced");
    assert!(matches!(entry.get_password(), Err(keyring::Error::NoEntry)));
}
#[tokio::test]
#[ignore = "connects to provider model-list endpoints with an intentionally invalid key"]
async fn reject_bad_token() {
    privacy(false);
    for provider in ["OpenAI", "Gemini", "OpenRouter"] {
        let response = account(
            provider.to_string(),
            "test".to_string(),
            Some("liteai-invalid-test-token".into()),
        )
        .await;
        println!("{}: {:?}", provider, response.as_ref().map(Vec::len));
        assert!(response.is_err());
    }
    privacy(true);
    assert!(remote().is_err())
}
