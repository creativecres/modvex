mod commands;

fn main() {
    tauri::Builder::default()
        .manage(commands::WorkspaceState::default())
        .invoke_handler(tauri::generate_handler![
            commands::create_sample_document,
            commands::create_empty_document,
            commands::get_workspace_projection,
            commands::move_construction_point,
            commands::execute_edit,
            commands::undo_edit,
            commands::redo_edit,
            commands::open_project,
            commands::save_project,
            commands::seam_allowance,
            commands::export_dxf
        ])
        .run(tauri::generate_context!())
        .expect("failed to run MODVEX");
}
