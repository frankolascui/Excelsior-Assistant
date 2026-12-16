// Parte nativa (Rust) del asistente.
// Aquí solo hacemos lo que la web no puede: el icono de la bandeja,
// arrancar con Windows, recordar la posición, evitar dos copias abiertas
// y mandar avisos de Windows.

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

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

            // Atajo global Ctrl+Alt+C: funciona aunque Chip esté escondido o estés en otra aplicación.
            // Muestra a Chip y le avisa a la web ("invocar") para que empiece a escuchar.
            app.handle().plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(|app, _atajo, evento| {
                        if evento.state() == ShortcutState::Pressed {
                            mostrar(app);
                            let _ = app.emit("invocar", ());
                        }
                    })
                    .build(),
            )?;
            // Si otro programa ya usa ese atajo, no pasa nada: Chip arranca igual (queda la bandeja).
            let _ = app.global_shortcut().register("ctrl+alt+c");

            crear_bandeja(app.handle())?;
            meter_en_pantalla(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error al arrancar el asistente");
}

// Icono junto al reloj de Windows, con un menú de dos opciones.
fn crear_bandeja(app: &AppHandle) -> tauri::Result<()> {
    let mostrar_ocultar = MenuItem::with_id(app, "alternar", "Mostrar / ocultar", true, None::<&str>)?;
    let item_recolocar = MenuItem::with_id(app, "recolocar", "Recolocar a Chip", true, None::<&str>)?;
    let salir = MenuItem::with_id(app, "salir", "Salir", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&mostrar_ocultar, &item_recolocar, &salir])?;

    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("Excelsior Asistente")
        .menu(&menu)
        .show_menu_on_left_click(false) // clic izquierdo = mostrar/ocultar, derecho = menú
        .on_menu_event(|app, evento| match evento.id.as_ref() {
            "alternar" => alternar(app),
            "recolocar" => recolocar(app),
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
        let _ = app.emit("mostrado", ()); // la web reinicia su cuenta atrás de «esconderse»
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

// Si la ventana se ha quedado (aunque sea en parte) fuera de la pantalla, la mete dentro.
// Pasa, por ejemplo, si la pantalla cambia o si la ventana creció y estaba pegada abajo.
fn meter_en_pantalla(app: &AppHandle) {
    let Some(ventana) = app.get_webview_window("main") else { return };
    let (Ok(pos), Ok(tam)) = (ventana.outer_position(), ventana.outer_size()) else { return };
    // Pantalla donde está la ventana; si no está en ninguna, la principal.
    let monitor = match ventana.current_monitor() {
        Ok(Some(m)) => m,
        _ => {
            recolocar(app);
            return;
        }
    };
    let zona = monitor.work_area(); // la pantalla sin la barra de tareas
    let (ancho, alto) = (tam.width as i32, tam.height as i32);
    let min_x = zona.position.x;
    let min_y = zona.position.y;
    let max_x = zona.position.x + zona.size.width as i32 - ancho;
    let max_y = zona.position.y + zona.size.height as i32 - alto;
    let x = pos.x.clamp(min_x, max_x.max(min_x));
    let y = pos.y.clamp(min_y, max_y.max(min_y));
    if (x, y) != (pos.x, pos.y) {
        let _ = ventana.set_position(PhysicalPosition::new(x, y));
    }
}

// Pone a Chip abajo a la derecha de la pantalla principal (por si lo pierdes).
fn recolocar(app: &AppHandle) {
    let Some(ventana) = app.get_webview_window("main") else { return };
    let (Ok(Some(monitor)), Ok(tam)) = (ventana.primary_monitor(), ventana.outer_size()) else { return };
    let zona = monitor.work_area();
    let x = zona.position.x + zona.size.width as i32 - tam.width as i32 - 16;
    let y = zona.position.y + zona.size.height as i32 - tam.height as i32;
    let _ = ventana.set_position(PhysicalPosition::new(x, y));
    let _ = ventana.show();
}
