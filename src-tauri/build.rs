fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "create_sample_document",
            "get_workspace_projection",
            "move_construction_point",
            "open_project",
            "save_project",
        ]),
    ))
    .expect("failed to run tauri-build");
}
