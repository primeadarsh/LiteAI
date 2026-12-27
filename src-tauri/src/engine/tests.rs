use super::*;
use std::io::{Read, Write};
fn fixture(body: String) -> String {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    std::thread::spawn(move || {
        let (mut conn, _) = listener.accept().unwrap();
        let mut req = [0u8; 2048];
        let _ = conn.read(&mut req);
        write!(
            conn,
            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        )
        .unwrap();
        for part in body.as_bytes().chunks(2) {
            if conn.write_all(part).is_err() {
                break;
            }
        }
    });
    url
}
#[tokio::test]
async fn unicode_stream() {
    let c = Engine::default().client;
    let output = std::sync::Mutex::new(String::new());
    let body = json!({"message":{"content":"മലയാളം"}}).to_string() + "\n" + r#"{"done":true}"#;
    let res = checked(c.get(fixture(body))).await.unwrap();
    stream(res, |v| {
        output
            .lock()
            .unwrap()
            .push_str(v["message"]["content"].as_str().unwrap_or_default());
        Ok(())
    })
    .await
    .unwrap();
    assert_eq!(output.into_inner().unwrap(), "മലയാളം");
}
#[tokio::test]
async fn interrupted() {
    let c = Engine::default().client;
    let url = fixture("{}".into());
    let res = checked(c.get(&url)).await.unwrap();
    assert!(stream(res, |_| Ok(())).await.is_err());
    assert!(checked(c.get(url)).await.is_err())
}
#[test]
fn local_only() {
    assert!(local(&json!({"name":"qwen2.5:0.5b"})));
    assert!(!local(&json!({"name":"alias","remote_host":"other"})));
    assert!(!local(&json!({"name":"remote:cloud"})));
    assert!(decode(br#"{"error":"stopped"}"#).is_err())
}
#[tokio::test]
async fn reject_invalid() {
    let job: Job =
        serde_json::from_value(json!({"id":"1","action":"chat","model":"../x"})).unwrap();
    assert!(run(&Engine::default().client, job, |_| Ok(()))
        .await
        .is_err())
}
