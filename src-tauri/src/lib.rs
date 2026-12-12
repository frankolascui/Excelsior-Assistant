// Parte nativa (Rust) del asistente.
// Aquí solo hacemos lo que la web no puede: el icono de la bandeja,
// arrancar con Windows, recordar la posición, evitar dos copias abiertas
// y mandar avisos de Windows.

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // 1. Si ya hay un robot abierto y lo abres otra vez, solo muestra el que hay.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            mostrar(app);
        }))
        // 2. Guarda la posición de la ventana al cerrar y la recupera al abrir.
        //    Solo la posición: el tamaño cambia al abrir el panel y no queremos recordarlo.
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(tauri_plugin_window_state::StateFlags::POSITION)
                .build(),
        )
        // 4. Avisos de Windows para los recordatorios.
        .plugin(tauri_plugin_notification::init())
        // 3. Permite registrarse para arrancar con Windows.
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            // Solo en la versión instalada (release): activa el arranque con Windows.
            // En desarrollo no, para no registrar un programa temporal.
            #[cfg(not(debug_assertions))]
            {
                use tauri_plugin_autostart::ManagerExt;
                let _ = app.autolaunch().enable();
            }

            crear_bandeja(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error al arrancar el asistente");
}

// Icono junto al reloj de Windows, con un menú de dos opciones.
fn crear_bandeja(app: &AppHandle) -> tauri::Result<()> {
    let mostrar_ocultar = MenuItem::with_id(app, "alternar", "Mostrar / ocultar", true, None::<&str>)?;
    let salir = MenuItem::with_id(app, "salir", "Salir", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&mostrar_ocultar, &salir])?;

    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("Excelsior Asistente")
        .menu(&menu)
        .show_menu_on_left_click(false) // clic izquierdo = mostrar/ocultar, derecho = menú
        .on_menu_event(|app, evento| match evento.id.as_ref() {
            "alternar" => alternar(app),
            "salir" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|bandeja, evento| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = evento
            {
                alternar(bandeja.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

fn mostrar(app: &AppHandle) {
    if let Some(ventana) = app.get_webview_window("main") {
        let _ = ventana.show();
        let _ = ventana.set_focus();
    }
}

fn alternar(app: &AppHandle) {
    if let Some(ventana) = app.get_webview_window("main") {
        if ventana.is_visible().unwrap_or(false) {
            let _ = ventana.hide();
        } else {
            mostrar(app);
        }
    }
}
