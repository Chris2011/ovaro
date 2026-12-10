//! The Ovaro desktop app (ADR-010, ADR-011): a window onto an Ovaro server. The first start asks for the server's
//! address; after that the window shows the app as the server delivers it, so it is always up to date. The pages of the
//! server get no access to this computer – only the small page that asks for the address may call `connect`.

use std::{
  fs,
  io::{Read, Write},
  net::{TcpListener, TcpStream},
  process::Command,
  sync::Mutex,
  thread,
  time::{Duration, Instant},
};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use sha2::{Digest, Sha256};
use tauri::{
  AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder,
  menu::{Menu, MenuItem, Submenu},
  webview::NewWindowResponse,
};

/// The address of the server the window shows.
struct Server(Mutex<Option<Url>>);

fn server(app: &AppHandle) -> Option<Url> {
  app.state::<Server>().0.lock().unwrap().clone()
}

/// What people type as an address: `ovaro.example.org` means https, only the server itself counts (no path).
fn parse_address(text: &str) -> Option<Url> {
  let text = text.trim();
  let full = if text.contains("://") { text.to_string() } else { format!("https://{text}") };
  let mut url = Url::parse(&full).ok()?;
  if !matches!(url.scheme(), "https" | "http") || url.host_str().is_none_or(str::is_empty) || !url.username().is_empty() {
    return None;
  }
  url.set_path("/");
  url.set_query(None);
  url.set_fragment(None);
  Some(url)
}

fn address_file(app: &AppHandle) -> tauri::Result<std::path::PathBuf> {
  Ok(app.path().app_config_dir()?.join("server.txt"))
}

/// Opens a web address in the browser of this computer.
fn open_in_browser(url: &Url) {
  if !matches!(url.scheme(), "https" | "http" | "mailto") {
    return;
  }
  // without a shell, so nothing in the address is taken for a command
  let mut command = if cfg!(windows) {
    let mut c = Command::new("rundll32");
    c.arg("url.dll,FileProtocolHandler");
    c
  } else {
    Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" })
  };
  let _ = command.arg(url.as_str()).spawn();
}

/// What the window does when a page wants to go somewhere.
#[derive(Debug, PartialEq)]
enum Going {
  /// Stays in the window.
  Here,
  /// The sign-in with this provider: goes through the browser.
  SignIn(String),
  /// Somewhere else on the web: opens in the browser.
  Browser,
}

fn going(server: Option<&Url>, url: &Url) -> Going {
  if server.is_some_and(|s| s.origin() == url.origin()) {
    return match url.path().strip_prefix("/auth/login/") {
      Some(provider) if !provider.is_empty() && provider.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') => {
        Going::SignIn(provider.to_string())
      }
      _ => Going::Here,
    };
  }
  if matches!(url.scheme(), "https" | "http" | "mailto") { Going::Browser } else { Going::Here }
}

/// The window with the app of the server.
fn open_main(app: &AppHandle, url: Url) -> tauri::Result<()> {
  *app.state::<Server>().0.lock().unwrap() = Some(url.clone());
  if let Some(window) = app.get_webview_window("main") {
    window.navigate(url)?;
    return window.set_focus();
  }
  let (navigating, opening) = (app.clone(), app.clone());
  let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
    .title("Ovaro")
    .inner_size(1280.0, 820.0)
    .min_inner_size(375.0, 560.0)
    .on_navigation(move |to| match going(server(&navigating).as_ref(), to) {
      Going::Here => true,
      Going::SignIn(provider) => {
        sign_in(&navigating, provider);
        false
      }
      Going::Browser => {
        open_in_browser(to);
        false
      }
    })
    // a file of Ovaro opens in a window of its own, everything else in the browser
    .on_new_window(move |to, _| match going(server(&opening).as_ref(), &to) {
      Going::Here => NewWindowResponse::Allow,
      _ => {
        open_in_browser(&to);
        NewWindowResponse::Deny
      }
    });
  // Windows shows its own download list; elsewhere downloads have to be allowed
  #[cfg(not(windows))]
  let builder = builder.on_download(|_, _| true);
  builder.build()?;
  Ok(())
}

/// The small window that asks for the address of the server.
fn open_setup(app: &AppHandle) -> tauri::Result<()> {
  if let Some(window) = app.get_webview_window("setup") {
    return window.set_focus();
  }
  WebviewWindowBuilder::new(app, "setup", WebviewUrl::App("index.html".into()))
    .title("Ovaro")
    .inner_size(480.0, 420.0)
    .min_inner_size(375.0, 380.0)
    .build()?;
  Ok(())
}

/// Remembers the server and shows it. (Async: a window must not be built in a synchronous command on Windows.)
#[tauri::command]
async fn connect(app: AppHandle, address: String) -> Result<(), String> {
  let url = parse_address(&address).ok_or("address")?;
  let file = address_file(&app).map_err(|e| e.to_string())?;
  if let Some(dir) = file.parent() {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
  }
  fs::write(file, url.as_str()).map_err(|e| e.to_string())?;
  open_main(&app, url).map_err(|e| e.to_string())?;
  if let Some(setup) = app.get_webview_window("setup") {
    setup.close().map_err(|e| e.to_string())?;
  }
  Ok(())
}

/// Signs in through the browser – Google allows no sign-in inside an app's own window. The browser comes back to this
/// computer with a code that only works together with the secret (`verifier`) this app kept (like PKCE, server/auth.ts).
fn sign_in(app: &AppHandle, provider: String) {
  let app = app.clone();
  thread::spawn(move || -> Option<()> {
    let server = server(&app)?;
    let listener = TcpListener::bind(("127.0.0.1", 0)).ok()?;
    let port = listener.local_addr().ok()?.port();
    let mut secret = [0u8; 32];
    getrandom::fill(&mut secret).ok()?;
    let verifier = URL_SAFE_NO_PAD.encode(secret);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    open_in_browser(&server.join(&format!("/auth/desktop/{provider}?port={port}&challenge={challenge}")).ok()?);
    let code = wait_for_code(&listener, Duration::from_secs(300))?;
    let window = app.get_webview_window("main")?;
    window.navigate(server.join(&format!("/auth/desktop/finish?code={code}&verifier={verifier}")).ok()?).ok()?;
    let _ = window.unminimize();
    let _ = window.set_focus();
    Some(())
  });
}

fn wait_for_code(listener: &TcpListener, patience: Duration) -> Option<String> {
  listener.set_nonblocking(true).ok()?;
  let end = Instant::now() + patience;
  while Instant::now() < end {
    match listener.accept() {
      Ok((stream, _)) => {
        if let Some(code) = read_code(stream) {
          return Some(code);
        }
      }
      Err(_) => thread::sleep(Duration::from_millis(200)),
    }
  }
  None
}

/// Reads the browser's `GET /?code=…` and tells it that it can go.
fn read_code(mut stream: TcpStream) -> Option<String> {
  stream.set_nonblocking(false).ok()?;
  stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
  let mut buffer = [0u8; 4096];
  let n = stream.read(&mut buffer).ok()?;
  let code = code_in(&String::from_utf8_lossy(&buffer[..n]));
  let (status, text) = match code {
    Some(_) => ("200 OK", "Signed in. You can close this tab and go back to Ovaro. / Angemeldet. Du kannst diesen Tab schlie&szlig;en."),
    None => ("404 Not Found", ""),
  };
  let body = format!("<!doctype html><meta charset=utf-8><title>Ovaro</title><p style=\"font:18px system-ui;padding:3rem\">{text}</p>");
  let _ = write!(
    stream,
    "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
    body.len()
  );
  code
}

fn code_in(request: &str) -> Option<String> {
  let path = request.strip_prefix("GET ")?.split(' ').next()?;
  let code = path.strip_prefix("/?code=")?;
  (!code.is_empty() && code.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')).then(|| code.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(Server(Mutex::new(None)))
    .invoke_handler(tauri::generate_handler![connect])
    .menu(|app| {
      // the usual menus (copy and paste need them on macOS) plus the server
      let german = sys_is_german();
      let change = MenuItem::with_id(
        app,
        "change-server",
        if german { "Server wechseln …" } else { "Change server …" },
        true,
        None::<&str>,
      )?;
      let menu = Menu::default(app)?;
      menu.append(&Submenu::with_items(app, "Server", true, &[&change])?)?;
      Ok(menu)
    })
    .on_menu_event(|app, event| {
      if event.id() == "change-server" {
        let app = app.clone();
        thread::spawn(move || open_setup(&app));
      }
    })
    .setup(|app| {
      let handle = app.handle();
      let saved = fs::read_to_string(address_file(handle)?).ok().and_then(|text| parse_address(&text));
      match saved {
        Some(url) => open_main(handle, url)?,
        None => open_setup(handle)?,
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running Ovaro");
}

/// A guess for the two words of the menu; the app itself knows the language from its settings.
fn sys_is_german() -> bool {
  ["LC_ALL", "LC_MESSAGES", "LANG"].iter().any(|key| std::env::var(key).is_ok_and(|v| v.starts_with("de")))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn an_address_is_the_server_alone() {
    let parsed = |text: &str| parse_address(text).map(|u| u.to_string());
    assert_eq!(parsed(" ovaro.example.org "), Some("https://ovaro.example.org/".into()));
    assert_eq!(parsed("http://localhost:8787/projects/1?x#y"), Some("http://localhost:8787/".into()));
    for bad in ["", "ftp://x.org", "javascript:alert(1)", "https://user@x.org", "file:///c:/x"] {
      assert_eq!(parsed(bad), None, "{bad}");
    }
  }

  #[test]
  fn only_the_server_stays_in_the_window_and_the_sign_in_goes_through_the_browser() {
    let server = parse_address("https://ovaro.example.org").unwrap();
    let go = |url: &str| going(Some(&server), &Url::parse(url).unwrap());
    assert_eq!(go("https://ovaro.example.org/projects/1"), Going::Here);
    assert_eq!(go("https://ovaro.example.org/auth/login/google?return=%2F"), Going::SignIn("google".into()));
    assert_eq!(go("https://ovaro.example.org/auth/login/../../x"), Going::Here);
    assert_eq!(go("https://ovaro.example.org.evil.test/auth/login/google"), Going::Browser);
    assert_eq!(go("https://github.com/acme/app"), Going::Browser);
    assert_eq!(go("blob:https://ovaro.example.org/1"), Going::Here);
  }

  #[test]
  fn the_code_comes_only_from_the_expected_request() {
    assert_eq!(code_in("GET /?code=aB-_9 HTTP/1.1\r\nHost: x"), Some("aB-_9".into()));
    assert_eq!(code_in("GET /favicon.ico HTTP/1.1"), None);
    assert_eq!(code_in("GET /?code=a%26verifier=x HTTP/1.1"), None);
    assert_eq!(code_in("POST /?code=a HTTP/1.1"), None);
  }
}
