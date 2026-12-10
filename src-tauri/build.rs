fn main() {
  // listing the app's commands makes Tauri check who calls them: only the windows a capability names
  tauri_build::try_build(
    tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&["connect"])),
  )
  .expect("failed to run the Tauri build script");
}
