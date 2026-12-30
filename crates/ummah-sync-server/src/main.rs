use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{HeaderValue, Method},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    env,
    net::SocketAddr,
    sync::Arc,
};
use tokio::sync::{mpsc, RwLock};
use tower_http::cors::{Any, CorsLayer};

type PeerMap = Arc<RwLock<HashMap<String, mpsc::UnboundedSender<Message>>>>;

#[derive(Clone)]
struct AppState {
    peers: PeerMap,
    http: reqwest::Client,
    pak_llm_base_url: String,
    pak_llm_model: String,
}

#[derive(Serialize)]
struct AiStatus {
    provider: &'static str,
    model: String,
    base_url: String,
    sole_model: bool,
    engine: &'static str,
    live_key_configured: bool,
}

#[derive(Deserialize)]
struct ChatRequest {
    messages: Option<Vec<ChatMessage>>,
    prompt: Option<String>,
    incognito: Option<bool>,
}

#[derive(Deserialize, Serialize, Clone)]
struct ChatMessage {
    role: String,
    content: String,
}

#[derive(Deserialize)]
struct SignalPacket {
    action: String,
    from: Option<String>,
    to: Option<String>,
    payload: Option<serde_json::Value>,
}

async fn health(State(state): State<AppState>) -> impl IntoResponse {
    Json(serde_json::json!({
        "status": "ok",
        "service": "ummah-sync-rust-server",
        "domain": "https://ummah-sync.space",
        "model": state.pak_llm_model,
        "operator": "SBF Consultancy (Pvt.) Ltd."
    }))
}

async fn ai_status(State(state): State<AppState>) -> impl IntoResponse {
    Json(AiStatus {
        provider: "Pak-LLM AI",
        model: state.pak_llm_model.clone(),
        base_url: state.pak_llm_base_url.clone(),
        sole_model: true,
        engine: "rust-axum-tokio",
        live_key_configured: env::var("PAK_LLM_API_KEY").is_ok(),
    })
}

async fn ai_chat(
    State(state): State<AppState>,
    Json(req): Json<ChatRequest>,
) -> impl IntoResponse {
    let incognito = req.incognito.unwrap_or(false);
    let mut messages = req.messages.unwrap_or_default();
    if messages.is_empty() {
        messages.push(ChatMessage {
            role: "user".to_string(),
            content: req.prompt.unwrap_or_default(),
        });
    }

    if let Ok(api_key) = env::var("PAK_LLM_API_KEY") {
        let mut builder = state
            .http
            .post(format!("{}/chat/completions", state.pak_llm_base_url))
            .bearer_auth(&api_key)
            .header("x-api-key", &api_key);

        if incognito {
            builder = builder.header("X-Zero-Retention", "true");
        }

        let body = serde_json::json!({
            "model": state.pak_llm_model,
            "messages": messages,
            "stream": false
        });

        if let Ok(resp) = builder.json(&body).send().await {
            if let Ok(json) = resp.json::<serde_json::Value>().await {
                if let Some(content) = json["choices"][0]["message"]["content"].as_str() {
                    return Json(serde_json::json!({
                        "model": state.pak_llm_model,
                        "content": content,
                        "incognito": incognito,
                        "engine": "rust-axum"
                    }));
                }
            }
        }
    }

    let last = messages.last().map(|m| m.content.as_str()).unwrap_or("");
    Json(serde_json::json!({
        "model": state.pak_llm_model,
        "content": format!("As-salamu alaykum! Pak-LLM AI ({}) via Rust/Axum received: {}", state.pak_llm_model, last),
        "incognito": incognito,
        "engine": "rust-axum",
        "fallback": true
    }))
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state.peers))
}

async fn handle_socket(socket: WebSocket, peers: PeerMap) {
    let (mut sender, mut receiver) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
    let mut registered_user: Option<String> = None;

    let send_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if sender.send(msg).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(Message::Text(text))) = receiver.next().await {
        if let Ok(pkt) = serde_json::from_str::<SignalPacket>(&text) {
            if pkt.action == "join" {
                if let Some(uid) = pkt.from {
                    peers.write().await.insert(uid.clone(), tx.clone());
                    registered_user = Some(uid);
                }
            } else if let Some(target) = pkt.to {
                let guard = peers.read().await;
                if let Some(target_tx) = guard.get(&target) {
                    let _ = target_tx.send(Message::Text(text));
                }
            }
        }
    }

    if let Some(uid) = registered_user {
        peers.write().await.remove(&uid);
    }
    send_task.abort();
}

#[tokio::main]
async fn main() {
    let state = AppState {
        peers: Arc::new(RwLock::new(HashMap::new())),
        http: reqwest::Client::new(),
        pak_llm_base_url: env::var("PAK_LLM_BASE_URL")
            .unwrap_or_else(|_| "https://pak-llm.com/api/v1".to_string()),
        pak_llm_model: env::var("PAK_LLM_MODEL")
            .unwrap_or_else(|_| "pak-llm-v3-ummah".to_string()),
    };

    let cors = CorsLayer::new()
        .allow_origin([
            HeaderValue::from_static("https://ummah-sync.space"),
            HeaderValue::from_static("https://www.ummah-sync.space"),
            HeaderValue::from_static("http://localhost:5173"),
            HeaderValue::from_static("http://127.0.0.1:5173"),
        ])
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers(Any);

    let app = Router::new()
        .route("/", get(health))
        .route("/api/ai/status", get(ai_status))
        .route("/api/ai/chat", post(ai_chat))
        .route("/ws", get(ws_handler))
        .layer(cors)
        .with_state(state);

    let port: u16 = env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(3002);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    println!("Ummah Sync Rust/Axum Server listening on http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_signal_packet_deserialization() {
        let raw = r#"{"action":"call-user","from":"alice","to":"bob","payload":{"type":"video"}}"#;
        let pkt: SignalPacket = serde_json::from_str(raw).unwrap();
        assert_eq!(pkt.action, "call-user");
        assert_eq!(pkt.to.as_deref(), Some("bob"));
    }
}
